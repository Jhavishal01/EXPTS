const mongoose = require('mongoose');
const Transaction = require('../models/Transaction');
const Account = require('../models/Account');
const Category = require('../models/Category');
const { toMinorUnits } = require('../utils/money');
const { escapeRegex } = require('../utils/escape');
const { parseDateStrict, startOfDayUTC, endOfDayUTC, getDateRange } = require('../services/dateService');
const { runInTransaction } = require('../config/db');
const { applyTransactionToAccounts } = require('../services/ledgerService');
const { checkBudgetAlertsForTransaction } = require('../services/notificationService');
const { exportTransactionsToCsv } = require('../services/csvService');
const { BadRequestError, NotFoundError } = require('../utils/errors');
const { sendSuccess, asyncHandler } = require('../utils/response');

function parseTags(tags) {
  if (!tags) return [];
  if (Array.isArray(tags)) {
    return [...new Set(tags.map((t) => String(t).trim()).filter(Boolean))].slice(0, 10).map((t) => t.slice(0, 32));
  }
  return [...new Set(String(tags).split(',').map((t) => t.trim()).filter(Boolean))].slice(0, 10).map((t) => t.slice(0, 32));
}

function buildTransactionFilter(userId, query) {
  const filter = { userId };

  if (query.type && ['income', 'expense', 'transfer'].includes(query.type)) {
    filter.type = query.type;
  }

  if (query.categoryId && mongoose.isValidObjectId(query.categoryId)) {
    filter.categoryId = new mongoose.Types.ObjectId(query.categoryId);
  }

  if (query.accountId && mongoose.isValidObjectId(query.accountId)) {
    const accId = new mongoose.Types.ObjectId(query.accountId);
    filter.$or = [{ accountId: accId }, { destinationAccountId: accId }];
  }

  if (query.range) {
    const dateRange = getDateRange(query.range, query.startDate, query.endDate);
    filter.transactionDate = { $gte: dateRange.start, $lte: dateRange.end };
  } else if (query.startDate || query.endDate) {
    filter.transactionDate = {};
    if (query.startDate) filter.transactionDate.$gte = startOfDayUTC(parseDateStrict(query.startDate, 'Start date'));
    if (query.endDate) filter.transactionDate.$lte = endOfDayUTC(parseDateStrict(query.endDate, 'End date'));
    if (filter.transactionDate.$gte && filter.transactionDate.$lte && filter.transactionDate.$gte > filter.transactionDate.$lte) {
      throw new BadRequestError('Start date cannot be after end date');
    }
  }

  if (query.search && String(query.search).trim()) {
    const rx = new RegExp(escapeRegex(String(query.search).trim()), 'i');
    const searchClause = [{ title: rx }, { description: rx }, { tags: rx }];
    if (filter.$or) {
      filter.$and = [{ $or: filter.$or }, { $or: searchClause }];
      delete filter.$or;
    } else {
      filter.$or = searchClause;
    }
  }

  return filter;
}

const listTransactions = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const sortBy = req.query.sortBy === 'amount' ? 'amountMinor' : 'transactionDate';
  const sortOrder = req.query.sortOrder === 'asc' ? 1 : -1;
  const sort = { [sortBy]: sortOrder, createdAt: -1 };

  const filter = buildTransactionFilter(req.userId, req.query);

  const [items, total] = await Promise.all([
    Transaction.find(filter)
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .populate('categoryId', 'name color icon type')
      .populate('accountId', 'name type color currency')
      .populate('destinationAccountId', 'name type color currency')
      .lean(),
    Transaction.countDocuments(filter)
  ]);

  return sendSuccess(
    res,
    { transactions: items },
    'Transactions retrieved',
    200,
    {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  );
});

const exportTransactions = asyncHandler(async (req, res) => {
  const filter = buildTransactionFilter(req.userId, req.query);
  const items = await Transaction.find(filter)
    .sort({ transactionDate: -1, createdAt: -1 })
    .limit(10000)
    .populate('categoryId', 'name')
    .populate('accountId', 'name')
    .populate('destinationAccountId', 'name')
    .lean();

  const csv = exportTransactionsToCsv(items);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="transactions-export-${new Date().toISOString().slice(0, 10)}.csv"`);
  return res.status(200).send('\uFEFF' + csv);
});

const getTransaction = asyncHandler(async (req, res) => {
  const transaction = await Transaction.findOne({ _id: req.params.id, userId: req.userId })
    .populate('categoryId', 'name color icon type')
    .populate('accountId', 'name type color currency')
    .populate('destinationAccountId', 'name type color currency')
    .lean();

  if (!transaction) throw new NotFoundError('Transaction not found');
  return sendSuccess(res, { transaction });
});

const createTransaction = asyncHandler(async (req, res) => {
  const {
    title,
    amount,
    type,
    categoryId,
    accountId,
    destinationAccountId,
    paymentMethod = 'other',
    transactionDate,
    description = '',
    tags
  } = req.body;

  const parsedDate = parseDateStrict(transactionDate, 'Transaction date');

  const created = await runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    const account = await Account.findOne({ _id: accountId, userId: req.userId, isArchived: false }, null, opts);
    if (!account) throw new NotFoundError('Selected account not found or archived');

    let destinationAccount = null;
    let resolvedCategoryId = null;

    if (type === 'transfer') {
      if (!destinationAccountId) throw new BadRequestError('Destination account is required for transfers');
      if (String(destinationAccountId) === String(accountId)) {
        throw new BadRequestError('Source and destination accounts must be different');
      }
      destinationAccount = await Account.findOne({ _id: destinationAccountId, userId: req.userId, isArchived: false }, null, opts);
      if (!destinationAccount) throw new NotFoundError('Destination account not found or archived');
      if (destinationAccount.currency !== account.currency) {
        throw new BadRequestError('Transfer accounts must use the same currency');
      }
    } else {
      const category = await Category.findOne({ _id: categoryId, userId: req.userId }, null, opts);
      if (!category) throw new NotFoundError('Selected category not found');
      if (category.type !== type) {
        throw new BadRequestError(`Category "${category.name}" is a ${category.type} category, not ${type}`);
      }
      resolvedCategoryId = category._id;
    }

    let amountMinor;
    try {
      amountMinor = toMinorUnits(amount, account.currency);
    } catch (err) {
      throw new BadRequestError(err.message);
    }

    const [tx] = await Transaction.create([{
      userId: req.userId,
      title: title.trim(),
      amountMinor,
      currency: account.currency,
      type,
      categoryId: resolvedCategoryId,
      accountId: account._id,
      destinationAccountId: destinationAccount?._id || null,
      paymentMethod,
      transactionDate: parsedDate,
      description: String(description || '').trim(),
      tags: parseTags(tags)
    }], opts);

    await applyTransactionToAccounts({
      userId: req.userId,
      type,
      amountMinor,
      account,
      destinationAccount
    }, 1, session);

    return tx;
  });

  if (created.type === 'expense' && created.categoryId) {
    await checkBudgetAlertsForTransaction(req.userId, created.categoryId, created.transactionDate, created.currency);
  }

  const populated = await Transaction.findById(created._id)
    .populate('categoryId', 'name color icon type')
    .populate('accountId', 'name type color currency')
    .populate('destinationAccountId', 'name type color currency')
    .lean();

  return sendSuccess(res, { transaction: populated }, 'Transaction added successfully', 201);
});

const updateTransaction = asyncHandler(async (req, res) => {
  const updated = await runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    const existing = await Transaction.findOne({ _id: req.params.id, userId: req.userId }, null, opts);
    if (!existing) throw new NotFoundError('Transaction not found');

    if (existing.goalId) {
      throw new BadRequestError('Goal contribution transfers must be managed from the Savings Goals page');
    }

    // Reverse old ledger effect first
    const [oldAccount, oldDest] = await Promise.all([
      Account.findOne({ _id: existing.accountId, userId: req.userId }, null, opts),
      existing.destinationAccountId
        ? Account.findOne({ _id: existing.destinationAccountId, userId: req.userId }, null, opts)
        : Promise.resolve(null)
    ]);

    if (oldAccount) {
      await applyTransactionToAccounts({
        userId: req.userId,
        type: existing.type,
        amountMinor: existing.amountMinor,
        account: oldAccount,
        destinationAccount: oldDest
      }, -1, session);
    }

    const nextType = req.body.type || existing.type;
    const nextAccountId = req.body.accountId || existing.accountId;
    const nextAccount = await Account.findOne({ _id: nextAccountId, userId: req.userId }, null, opts);
    if (!nextAccount) throw new NotFoundError('Selected account not found');

    let nextDest = null;
    let nextCategoryId = null;

    if (nextType === 'transfer') {
      const destId = req.body.destinationAccountId !== undefined ? req.body.destinationAccountId : existing.destinationAccountId;
      if (!destId) throw new BadRequestError('Destination account is required for transfers');
      if (String(destId) === String(nextAccount._id)) {
        throw new BadRequestError('Source and destination accounts must be different');
      }
      nextDest = await Account.findOne({ _id: destId, userId: req.userId }, null, opts);
      if (!nextDest) throw new NotFoundError('Destination account not found');
      if (nextDest.currency !== nextAccount.currency) {
        throw new BadRequestError('Transfer accounts must use the same currency');
      }
    } else {
      const catId = req.body.categoryId !== undefined ? req.body.categoryId : existing.categoryId;
      if (!catId) throw new BadRequestError('Category is required for income/expense transactions');
      const category = await Category.findOne({ _id: catId, userId: req.userId }, null, opts);
      if (!category) throw new NotFoundError('Selected category not found');
      if (category.type !== nextType) {
        throw new BadRequestError(`Category "${category.name}" is a ${category.type} category, not ${nextType}`);
      }
      nextCategoryId = category._id;
    }

    let nextAmountMinor = existing.amountMinor;
    if (req.body.amount !== undefined && req.body.amount !== '') {
      try {
        nextAmountMinor = toMinorUnits(req.body.amount, nextAccount.currency);
      } catch (err) {
        throw new BadRequestError(err.message);
      }
    }

    existing.title = req.body.title !== undefined ? req.body.title.trim() : existing.title;
    existing.type = nextType;
    existing.amountMinor = nextAmountMinor;
    existing.currency = nextAccount.currency;
    existing.accountId = nextAccount._id;
    existing.destinationAccountId = nextDest?._id || null;
    existing.categoryId = nextCategoryId;
    existing.paymentMethod = req.body.paymentMethod || existing.paymentMethod;
    existing.description = req.body.description !== undefined ? String(req.body.description).trim() : existing.description;
    if (req.body.transactionDate) {
      existing.transactionDate = parseDateStrict(req.body.transactionDate, 'Transaction date');
    }
    if (req.body.tags !== undefined) {
      existing.tags = parseTags(req.body.tags);
    }

    await existing.save(opts);

    // Apply new ledger effect
    await applyTransactionToAccounts({
      userId: req.userId,
      type: existing.type,
      amountMinor: existing.amountMinor,
      account: nextAccount,
      destinationAccount: nextDest
    }, 1, session);

    return existing;
  });

  if (updated.type === 'expense' && updated.categoryId) {
    await checkBudgetAlertsForTransaction(req.userId, updated.categoryId, updated.transactionDate, updated.currency);
  }

  const populated = await Transaction.findById(updated._id)
    .populate('categoryId', 'name color icon type')
    .populate('accountId', 'name type color currency')
    .populate('destinationAccountId', 'name type color currency')
    .lean();

  return sendSuccess(res, { transaction: populated }, 'Transaction updated successfully');
});

const deleteTransaction = asyncHandler(async (req, res) => {
  await runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    const existing = await Transaction.findOne({ _id: req.params.id, userId: req.userId }, null, opts);
    if (!existing) throw new NotFoundError('Transaction not found');

    if (existing.goalId) {
      throw new BadRequestError('Goal contribution transfers must be reversed from the Savings Goals page');
    }

    const [account, dest] = await Promise.all([
      Account.findOne({ _id: existing.accountId, userId: req.userId }, null, opts),
      existing.destinationAccountId
        ? Account.findOne({ _id: existing.destinationAccountId, userId: req.userId }, null, opts)
        : Promise.resolve(null)
    ]);

    if (account) {
      await applyTransactionToAccounts({
        userId: req.userId,
        type: existing.type,
        amountMinor: existing.amountMinor,
        account,
        destinationAccount: dest
      }, -1, session);
    }

    await existing.deleteOne(opts);
  });

  return sendSuccess(res, null, 'Transaction deleted successfully');
});

module.exports = {
  listTransactions,
  exportTransactions,
  getTransaction,
  createTransaction,
  updateTransaction,
  deleteTransaction
};
