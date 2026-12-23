const { Readable } = require('stream');
const crypto = require('crypto');
const csvParser = require('csv-parser');
const Account = require('../models/Account');
const Category = require('../models/Category');
const Transaction = require('../models/Transaction');
const { toMinorUnits, toMajorUnits } = require('../utils/money');
const { rowsToCsv } = require('../utils/csvSafe');
const { parseDateStrict, formatDateKey } = require('./dateService');
const { runInTransaction } = require('../config/db');
const { applyTransactionToAccounts } = require('./ledgerService');
const { checkBudgetAlertsForTransaction } = require('./notificationService');

const CSV_TEMPLATE_HEADERS = [
  { key: 'title', label: 'title' },
  { key: 'amount', label: 'amount' },
  { key: 'type', label: 'type' },
  { key: 'category', label: 'category' },
  { key: 'account', label: 'account' },
  { key: 'destinationAccount', label: 'destinationAccount' },
  { key: 'paymentMethod', label: 'paymentMethod' },
  { key: 'date', label: 'date' },
  { key: 'description', label: 'description' },
  { key: 'tags', label: 'tags' }
];

const PAYMENT_METHOD_ALIASES = {
  cash: 'cash',
  upi: 'upi',
  bank_transfer: 'bank_transfer',
  'bank transfer': 'bank_transfer',
  neft: 'bank_transfer',
  imps: 'bank_transfer',
  debit_card: 'debit_card',
  'debit card': 'debit_card',
  credit_card: 'credit_card',
  'credit card': 'credit_card',
  wallet: 'wallet',
  net_banking: 'net_banking',
  'net banking': 'net_banking',
  cheque: 'cheque',
  other: 'other'
};

function getCsvTemplate() {
  return rowsToCsv(CSV_TEMPLATE_HEADERS, [
    {
      title: 'Example Grocery Purchase',
      amount: '450.00',
      type: 'expense',
      category: 'Food',
      account: 'My Bank Account',
      destinationAccount: '',
      paymentMethod: 'upi',
      date: '2026-01-15',
      description: 'Replace with your own transactions before importing',
      tags: 'groceries;monthly'
    }
  ]);
}

function parseCsvBuffer(buffer) {
  return new Promise((resolve, reject) => {
    const rows = [];
    let headers = [];

    Readable.from(buffer)
      .pipe(csvParser({
        mapHeaders: ({ header }) => String(header || '').replace(/^\uFEFF/, '').trim()
      }))
      .on('headers', (h) => {
        headers = h;
      })
      .on('data', (row) => {
        // Ignore completely blank rows
        const hasValue = Object.values(row).some((v) => String(v || '').trim() !== '');
        if (hasValue) rows.push(row);
      })
      .on('end', () => resolve({ headers, rows }))
      .on('error', reject);
  });
}

function buildImportHash(userId, { title, amountMinor, type, accountId, destinationAccountId, dateKey }) {
  const raw = [userId, type, amountMinor, String(accountId), String(destinationAccountId || ''), dateKey, title.toLowerCase().trim()].join('|');
  return crypto.createHash('sha256').update(raw).digest('hex');
}

async function validateCsvRows(userId, rows, mapping, defaultAccountId = null) {
  const [accounts, categories] = await Promise.all([
    Account.find({ userId, isArchived: false }).lean(),
    Category.find({ userId }).lean()
  ]);

  const accountById = new Map(accounts.map((a) => [String(a._id), a]));
  const accountByName = new Map(accounts.map((a) => [a.name.toLowerCase().trim(), a]));
  const categoryMap = new Map(categories.map((c) => [`${c.type}:${c.name.toLowerCase().trim()}`, c]));

  const seenHashes = new Set();
  const candidateHashes = [];
  const parsed = [];

  for (let i = 0; i < rows.length; i++) {
    const rowNum = i + 2; // +1 for 0-index, +1 for header row
    const raw = rows[i];
    const getVal = (field) => {
      const col = mapping[field];
      return col && raw[col] !== undefined ? String(raw[col]).trim() : '';
    };

    const errors = [];
    const title = getVal('title');
    if (!title) errors.push('Title is required');
    if (title.length > 120) errors.push('Title exceeds 120 characters');

    const rawType = getVal('type').toLowerCase();
    const type = ['income', 'expense', 'transfer'].includes(rawType) ? rawType : '';
    if (!type) errors.push('Type must be income, expense, or transfer');

    // Account lookup
    const rawAccount = getVal('account');
    let account = rawAccount ? accountByName.get(rawAccount.toLowerCase()) : null;
    if (!account && !rawAccount && defaultAccountId) {
      account = accountById.get(String(defaultAccountId)) || null;
    }
    if (!account) {
      errors.push(rawAccount ? `Account "${rawAccount}" not found` : 'Account is required');
    }

    // Destination account lookup for transfers
    let destinationAccount = null;
    if (type === 'transfer') {
      const rawDest = getVal('destinationAccount');
      destinationAccount = rawDest ? accountByName.get(rawDest.toLowerCase()) : null;
      if (!destinationAccount) {
        errors.push(rawDest ? `Destination account "${rawDest}" not found` : 'Destination account is required for transfers');
      } else if (account && String(destinationAccount._id) === String(account._id)) {
        errors.push('Source and destination accounts must differ');
      } else if (account && destinationAccount.currency !== account.currency) {
        errors.push('Transfer accounts must use the same currency');
      }
    }

    // Amount
    let amountMinor = null;
    const rawAmount = getVal('amount');
    try {
      amountMinor = toMinorUnits(rawAmount, account?.currency || 'INR');
    } catch (err) {
      errors.push(err.message);
    }

    // Date
    let transactionDate = null;
    let dateKey = '';
    const rawDate = getVal('date');
    try {
      transactionDate = parseDateStrict(rawDate, 'Transaction date');
      dateKey = formatDateKey(transactionDate);
    } catch (err) {
      errors.push(err.message);
    }

    // Category
    let category = null;
    if (type === 'income' || type === 'expense') {
      const rawCat = getVal('category');
      if (rawCat) {
        category = categoryMap.get(`${type}:${rawCat.toLowerCase()}`) || null;
        if (!category) {
          errors.push(`Category "${rawCat}" not found for ${type}`);
        }
      } else {
        category = categoryMap.get(`${type}:other`) || categories.find((c) => c.type === type) || null;
        if (!category) errors.push('Category is required');
      }
    }

    const rawMethod = getVal('paymentMethod').toLowerCase();
    const paymentMethod = PAYMENT_METHOD_ALIASES[rawMethod] || 'other';
    const description = getVal('description').slice(0, 500);
    const rawTags = getVal('tags');
    const tags = rawTags
      ? rawTags.split(/[;|,]/).map((t) => t.trim()).filter(Boolean).slice(0, 10)
      : [];

    let importHash = null;
    let isDuplicate = false;

    if (errors.length === 0) {
      importHash = buildImportHash(userId, {
        title,
        amountMinor,
        type,
        accountId: account._id,
        destinationAccountId: destinationAccount?._id || null,
        dateKey
      });
      if (seenHashes.has(importHash)) {
        isDuplicate = true;
        errors.push('Duplicate row within uploaded CSV');
      } else {
        seenHashes.add(importHash);
        candidateHashes.push(importHash);
      }
    }

    parsed.push({
      rowNumber: rowNum,
      valid: errors.length === 0,
      isDuplicate,
      errors,
      data: {
        title,
        amountMinor,
        amountMajor: amountMinor !== null ? toMajorUnits(amountMinor, account?.currency || 'INR') : rawAmount,
        currency: account?.currency || 'INR',
        type,
        categoryId: category?._id || null,
        categoryName: category?.name || (type === 'transfer' ? 'Transfer' : ''),
        accountId: account?._id || null,
        accountName: account?.name || rawAccount,
        destinationAccountId: destinationAccount?._id || null,
        destinationAccountName: destinationAccount?.name || '',
        paymentMethod,
        transactionDate,
        dateKey,
        description,
        tags,
        importHash
      }
    });
  }

  // Check duplicates against existing DB transactions
  if (candidateHashes.length > 0) {
    const existing = await Transaction.find({
      userId,
      importHash: { $in: candidateHashes }
    }).select('importHash').lean();
    const existingSet = new Set(existing.map((e) => e.importHash));

    // Also check exact match by fields for transactions entered manually
    for (const item of parsed) {
      if (!item.valid) continue;
      if (existingSet.has(item.data.importHash)) {
        item.valid = false;
        item.isDuplicate = true;
        item.errors.push('Duplicate transaction already exists');
        continue;
      }
      const matchExisting = await Transaction.exists({
        userId,
        type: item.data.type,
        amountMinor: item.data.amountMinor,
        accountId: item.data.accountId,
        transactionDate: item.data.transactionDate,
        title: item.data.title
      });
      if (matchExisting) {
        item.valid = false;
        item.isDuplicate = true;
        item.errors.push('Matching transaction already exists');
      }
    }
  }

  const validCount = parsed.filter((p) => p.valid).length;
  const duplicateCount = parsed.filter((p) => p.isDuplicate).length;
  const invalidCount = parsed.filter((p) => !p.valid).length;

  return {
    totalRows: parsed.length,
    validCount,
    invalidCount,
    duplicateCount,
    rows: parsed
  };
}

async function commitCsvImport(userId, validatedRows) {
  const validRows = validatedRows.filter((r) => r.valid);
  const failedRows = validatedRows.filter((r) => !r.valid).map((r) => ({
    rowNumber: r.rowNumber,
    errors: r.errors
  }));

  const inserted = [];
  const budgetChecks = [];

  if (validRows.length > 0) {
    await runInTransaction(async (session) => {
      const accountIds = new Set();
      validRows.forEach((r) => {
        if (r.data.accountId) accountIds.add(String(r.data.accountId));
        if (r.data.destinationAccountId) accountIds.add(String(r.data.destinationAccountId));
      });
      const accounts = await Account.find({
        _id: { $in: [...accountIds] },
        userId
      }, null, session ? { session } : {});
      const accountMap = new Map(accounts.map((a) => [String(a._id), a]));

      for (const item of validRows) {
        const d = item.data;
        const account = accountMap.get(String(d.accountId));
        const destAccount = d.destinationAccountId ? accountMap.get(String(d.destinationAccountId)) : null;

        const [tx] = await Transaction.create([{
          userId,
          title: d.title,
          amountMinor: d.amountMinor,
          currency: d.currency,
          type: d.type,
          categoryId: d.categoryId || null,
          accountId: d.accountId,
          destinationAccountId: d.destinationAccountId || null,
          paymentMethod: d.paymentMethod,
          transactionDate: d.transactionDate,
          description: d.description,
          tags: d.tags,
          importHash: d.importHash
        }], session ? { session } : {});

        await applyTransactionToAccounts({
          userId,
          type: d.type,
          amountMinor: d.amountMinor,
          account,
          destinationAccount: destAccount
        }, 1, session);

        inserted.push(tx._id);
        if (d.type === 'expense' && d.categoryId) {
          budgetChecks.push({ categoryId: d.categoryId, date: d.transactionDate, currency: d.currency });
        }
      }
    });

    // Run budget notifications outside transaction
    for (const check of budgetChecks) {
      await checkBudgetAlertsForTransaction(userId, check.categoryId, check.date, check.currency);
    }
  }

  return {
    importedCount: inserted.length,
    failedCount: failedRows.length,
    failedRows,
    insertedIds: inserted
  };
}

function exportTransactionsToCsv(transactions) {
  const headers = [
    { key: 'date', label: 'Date' },
    { key: 'title', label: 'Title' },
    { key: 'type', label: 'Type' },
    { key: 'amount', label: 'Amount' },
    { key: 'currency', label: 'Currency' },
    { key: 'category', label: 'Category' },
    { key: 'account', label: 'Account' },
    { key: 'destinationAccount', label: 'Destination Account' },
    { key: 'paymentMethod', label: 'Payment Method' },
    { key: 'tags', label: 'Tags' },
    { key: 'description', label: 'Description' }
  ];

  const rows = transactions.map((t) => ({
    date: formatDateKey(t.transactionDate),
    title: t.title,
    type: t.type,
    amount: toMajorUnits(t.amountMinor, t.currency).toFixed(2),
    currency: t.currency,
    category: t.categoryId?.name || (t.type === 'transfer' ? 'Transfer' : 'Uncategorized'),
    account: t.accountId?.name || '',
    destinationAccount: t.destinationAccountId?.name || '',
    paymentMethod: t.paymentMethod || 'other',
    tags: Array.isArray(t.tags) ? t.tags.join('; ') : '',
    description: t.description || ''
  }));

  return rowsToCsv(headers, rows);
}

module.exports = {
  CSV_TEMPLATE_HEADERS,
  getCsvTemplate,
  parseCsvBuffer,
  validateCsvRows,
  commitCsvImport,
  exportTransactionsToCsv
};
