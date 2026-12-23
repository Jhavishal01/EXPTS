const Account = require('../models/Account');
const Transaction = require('../models/Transaction');
const Bill = require('../models/Bill');
const SavingsGoal = require('../models/SavingsGoal');
const { toMinorUnits } = require('../utils/money');
const { runInTransaction } = require('../config/db');
const { parseDateStrict } = require('../services/dateService');
const { applyTransactionToAccounts, recalculateAccountBalance } = require('../services/ledgerService');
const { BadRequestError, ConflictError, NotFoundError } = require('../utils/errors');
const { sendSuccess, asyncHandler } = require('../utils/response');

const DEFAULT_ACCOUNT_META = {
  cash: { icon: 'banknote', color: '#10b981' },
  bank: { icon: 'landmark', color: '#6366f1' },
  savings: { icon: 'piggy-bank', color: '#14b8a6' },
  digital_wallet: { icon: 'smartphone', color: '#8b5cf6' },
  credit_card: { icon: 'credit-card', color: '#ef4444' }
};

const listAccounts = asyncHandler(async (req, res) => {
  const includeArchived = req.query.includeArchived === 'true';
  const filter = { userId: req.userId };
  if (!includeArchived) filter.isArchived = false;

  const accounts = await Account.find(filter).sort({ isArchived: 1, createdAt: 1 }).lean();

  const txnCounts = await Transaction.aggregate([
    {
      $match: {
        userId: req.userId
      }
    },
    {
      $project: {
        refs: ['$accountId', '$destinationAccountId']
      }
    },
    { $unwind: '$refs' },
    { $match: { refs: { $ne: null } } },
    { $group: { _id: '$refs', count: { $sum: 1 } } }
  ]);
  const countMap = new Map(txnCounts.map((r) => [String(r._id), r.count]));

  // Group balances by currency so mixed currencies are never summed blindly
  const balancesByCurrency = {};
  for (const acc of accounts) {
    if (acc.isArchived) continue;
    const c = acc.currency;
    if (!balancesByCurrency[c]) {
      balancesByCurrency[c] = { assetsMinor: 0, liabilitiesMinor: 0, netWorthMinor: 0 };
    }
    if (acc.type === 'credit_card') {
      balancesByCurrency[c].liabilitiesMinor += acc.currentBalanceMinor;
      balancesByCurrency[c].netWorthMinor -= acc.currentBalanceMinor;
    } else {
      balancesByCurrency[c].assetsMinor += acc.currentBalanceMinor;
      balancesByCurrency[c].netWorthMinor += acc.currentBalanceMinor;
    }
  }

  const enriched = accounts.map((a) => ({
    ...a,
    isLiability: a.type === 'credit_card',
    netWorthContributionMinor: a.type === 'credit_card' ? -a.currentBalanceMinor : a.currentBalanceMinor,
    transactionCount: countMap.get(String(a._id)) || 0
  }));

  return sendSuccess(res, {
    accounts: enriched,
    balancesByCurrency,
    mixedCurrencies: Object.keys(balancesByCurrency).length > 1
  });
});

const getAccount = asyncHandler(async (req, res) => {
  const account = await Account.findOne({ _id: req.params.id, userId: req.userId }).lean();
  if (!account) throw new NotFoundError('Account not found');

  const transactionCount = await Transaction.countDocuments({
    userId: req.userId,
    $or: [{ accountId: account._id }, { destinationAccountId: account._id }]
  });

  return sendSuccess(res, {
    account: {
      ...account,
      isLiability: account.type === 'credit_card',
      netWorthContributionMinor: account.type === 'credit_card' ? -account.currentBalanceMinor : account.currentBalanceMinor,
      transactionCount
    }
  });
});

const createAccount = asyncHandler(async (req, res) => {
  const { name, type, openingBalance = 0, currency, description = '', icon, color } = req.body;
  const resolvedCurrency = currency || req.user.currency || 'INR';

  let openingBalanceMinor = 0;
  if (openingBalance !== '' && openingBalance !== null && openingBalance !== undefined) {
    try {
      openingBalanceMinor = toMinorUnits(openingBalance, resolvedCurrency, { allowNegative: true, allowZero: true });
    } catch (err) {
      throw new BadRequestError(err.message);
    }
  }

  const defaults = DEFAULT_ACCOUNT_META[type] || DEFAULT_ACCOUNT_META.bank;
  const account = await Account.create({
    userId: req.userId,
    name: name.trim(),
    type,
    openingBalanceMinor,
    currentBalanceMinor: openingBalanceMinor,
    currency: resolvedCurrency,
    description: description.trim(),
    icon: icon || defaults.icon,
    color: color || defaults.color
  });

  return sendSuccess(res, { account }, 'Account created successfully', 201);
});

const updateAccount = asyncHandler(async (req, res) => {
  const account = await Account.findOne({ _id: req.params.id, userId: req.userId });
  if (!account) throw new NotFoundError('Account not found');

  const { name, type, description, icon, color, isArchived, openingBalance } = req.body;
  if (name !== undefined) account.name = name.trim();
  if (description !== undefined) account.description = description.trim();
  if (icon !== undefined) account.icon = icon;
  if (color !== undefined) account.color = color;

  let shouldRecalc = false;
  if (type !== undefined && type !== account.type) {
    account.type = type;
    shouldRecalc = true;
  }
  if (openingBalance !== undefined && openingBalance !== '') {
    try {
      account.openingBalanceMinor = toMinorUnits(openingBalance, account.currency, { allowNegative: true, allowZero: true });
      shouldRecalc = true;
    } catch (err) {
      throw new BadRequestError(err.message);
    }
  }
  if (typeof isArchived === 'boolean') {
    account.isArchived = isArchived;
    account.archivedAt = isArchived ? new Date() : null;
  }

  await account.save();
  if (shouldRecalc) {
    await recalculateAccountBalance(account._id, req.userId);
  }

  const refreshed = await Account.findById(account._id);
  return sendSuccess(res, { account: refreshed }, 'Account updated successfully');
});

const deleteAccount = asyncHandler(async (req, res) => {
  const account = await Account.findOne({ _id: req.params.id, userId: req.userId });
  if (!account) throw new NotFoundError('Account not found');

  const [txnCount, billCount, goalCount] = await Promise.all([
    Transaction.countDocuments({
      userId: req.userId,
      $or: [{ accountId: account._id }, { destinationAccountId: account._id }]
    }),
    Bill.countDocuments({ userId: req.userId, accountId: account._id }),
    SavingsGoal.countDocuments({ userId: req.userId, linkedAccountId: account._id })
  ]);

  if (txnCount > 0 || billCount > 0 || goalCount > 0) {
    throw new ConflictError(
      `Cannot delete account with existing records (${txnCount} transactions, ${billCount} bills, ${goalCount} goals). Archive this account instead to preserve ledger integrity.`
    );
  }

  await account.deleteOne();
  return sendSuccess(res, null, 'Account deleted successfully');
});

const transferBetweenAccounts = asyncHandler(async (req, res) => {
  const { fromAccountId, toAccountId, amount, transactionDate, title, description = '' } = req.body;
  if (!fromAccountId || !toAccountId) {
    throw new BadRequestError('Source and destination accounts are required');
  }
  if (String(fromAccountId) === String(toAccountId)) {
    throw new BadRequestError('Source and destination accounts must be different');
  }

  const result = await runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    const [source, dest] = await Promise.all([
      Account.findOne({ _id: fromAccountId, userId: req.userId, isArchived: false }, null, opts),
      Account.findOne({ _id: toAccountId, userId: req.userId, isArchived: false }, null, opts)
    ]);

    if (!source) throw new NotFoundError('Source account not found or archived');
    if (!dest) throw new NotFoundError('Destination account not found or archived');
    if (source.currency !== dest.currency) {
      throw new BadRequestError('Cannot transfer directly between accounts with different currencies');
    }

    let amountMinor;
    try {
      amountMinor = toMinorUnits(amount, source.currency);
    } catch (err) {
      throw new BadRequestError(err.message);
    }

    const txDate = transactionDate ? parseDateStrict(transactionDate, 'Transfer date') : new Date();

    const [tx] = await Transaction.create([{
      userId: req.userId,
      title: (title || `Transfer: ${source.name} to ${dest.name}`).trim().slice(0, 120),
      amountMinor,
      currency: source.currency,
      type: 'transfer',
      categoryId: null,
      accountId: source._id,
      destinationAccountId: dest._id,
      paymentMethod: 'bank_transfer',
      transactionDate: txDate,
      description: String(description || '').trim().slice(0, 500)
    }], opts);

    await applyTransactionToAccounts({
      userId: req.userId,
      type: 'transfer',
      amountMinor,
      account: source,
      destinationAccount: dest
    }, 1, session);

    return tx;
  });

  return sendSuccess(res, { transaction: result }, 'Transfer completed successfully', 201);
});

const recalculateBalance = asyncHandler(async (req, res) => {
  const updated = await recalculateAccountBalance(req.params.id, req.userId);
  if (!updated) throw new NotFoundError('Account not found');
  return sendSuccess(res, { account: updated }, 'Account balance recalculated from ledger');
});

module.exports = {
  listAccounts,
  getAccount,
  createAccount,
  updateAccount,
  deleteAccount,
  transferBetweenAccounts,
  recalculateBalance
};
