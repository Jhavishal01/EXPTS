const SavingsGoal = require('../models/SavingsGoal');
const GoalContribution = require('../models/GoalContribution');
const Account = require('../models/Account');
const Transaction = require('../models/Transaction');
const { toMinorUnits } = require('../utils/money');
const { parseDateStrict, monthsBetweenInclusive } = require('../services/dateService');
const { runInTransaction } = require('../config/db');
const { applyTransactionToAccounts } = require('../services/ledgerService');
const { createNotification } = require('../services/notificationService');
const { BadRequestError, NotFoundError } = require('../utils/errors');
const { sendSuccess, asyncHandler } = require('../utils/response');

function enrichGoal(goal) {
  const remainingMinor = Math.max(0, goal.targetAmountMinor - goal.currentAmountMinor);
  const completionPercent = goal.targetAmountMinor > 0
    ? Number(Math.min(100, (goal.currentAmountMinor / goal.targetAmountMinor) * 100).toFixed(1))
    : 0;
  const now = new Date();
  const monthsRemaining = monthsBetweenInclusive(now, goal.targetDate);
  const requiredMonthlySavingsMinor = remainingMinor > 0 ? Math.ceil(remainingMinor / monthsRemaining) : 0;

  return {
    ...goal,
    remainingMinor,
    completionPercent,
    monthsRemaining,
    requiredMonthlySavingsMinor
  };
}

const listGoals = asyncHandler(async (req, res) => {
  const goals = await SavingsGoal.find({ userId: req.userId })
    .sort({ status: 1, targetDate: 1 })
    .populate('linkedAccountId', 'name type currency currentBalanceMinor color')
    .lean();

  const items = goals.map(enrichGoal);
  return sendSuccess(res, { goals: items });
});

const getGoal = asyncHandler(async (req, res) => {
  const goal = await SavingsGoal.findOne({ _id: req.params.id, userId: req.userId })
    .populate('linkedAccountId', 'name type currency currentBalanceMinor color')
    .lean();
  if (!goal) throw new NotFoundError('Savings goal not found');

  const contributions = await GoalContribution.find({ userId: req.userId, goalId: goal._id })
    .sort({ contributedAt: -1 })
    .populate('sourceAccountId', 'name type')
    .populate('destinationAccountId', 'name type')
    .lean();

  return sendSuccess(res, { goal: enrichGoal(goal), contributions });
});

const createGoal = asyncHandler(async (req, res) => {
  const { name, targetAmount, targetDate, linkedAccountId, description = '', color = '#10b981' } = req.body;
  const account = await Account.findOne({ _id: linkedAccountId, userId: req.userId, isArchived: false });
  if (!account) throw new NotFoundError('Linked account not found or archived');
  if (account.type === 'credit_card') {
    throw new BadRequestError('A credit card liability account cannot be linked to a savings goal');
  }

  let targetAmountMinor;
  try {
    targetAmountMinor = toMinorUnits(targetAmount, account.currency);
  } catch (err) {
    throw new BadRequestError(err.message);
  }

  const parsedTargetDate = parseDateStrict(targetDate, 'Target date');

  const goal = await SavingsGoal.create({
    userId: req.userId,
    name: name.trim(),
    targetAmountMinor,
    currentAmountMinor: 0,
    currency: account.currency,
    targetDate: parsedTargetDate,
    linkedAccountId: account._id,
    description: String(description || '').trim(),
    color
  });

  return sendSuccess(res, { goal: enrichGoal(goal.toObject()) }, 'Savings goal created successfully', 201);
});

const updateGoal = asyncHandler(async (req, res) => {
  const goal = await SavingsGoal.findOne({ _id: req.params.id, userId: req.userId });
  if (!goal) throw new NotFoundError('Savings goal not found');

  if (req.body.name !== undefined) goal.name = req.body.name.trim();
  if (req.body.description !== undefined) goal.description = String(req.body.description || '').trim();
  if (req.body.color !== undefined) goal.color = req.body.color;
  if (req.body.targetDate) {
    goal.targetDate = parseDateStrict(req.body.targetDate, 'Target date');
  }
  if (req.body.targetAmount !== undefined && req.body.targetAmount !== '') {
    try {
      goal.targetAmountMinor = toMinorUnits(req.body.targetAmount, goal.currency);
    } catch (err) {
      throw new BadRequestError(err.message);
    }
  }
  if (req.body.linkedAccountId) {
    const acc = await Account.findOne({ _id: req.body.linkedAccountId, userId: req.userId, isArchived: false });
    if (!acc) throw new NotFoundError('Linked account not found');
    if (acc.type === 'credit_card') throw new BadRequestError('Cannot link a savings goal to a credit card');
    if (acc.currency !== goal.currency) throw new BadRequestError('Linked account currency must match goal currency');
    goal.linkedAccountId = acc._id;
  }
  if (req.body.status === 'completed') {
    goal.status = 'completed';
    goal.completedAt = goal.completedAt || new Date();
  } else if (req.body.status === 'active') {
    goal.status = 'active';
    goal.completedAt = null;
  } else if (goal.currentAmountMinor >= goal.targetAmountMinor) {
    goal.status = 'completed';
    goal.completedAt = goal.completedAt || new Date();
  }

  await goal.save();
  return sendSuccess(res, { goal: enrichGoal(goal.toObject()) }, 'Savings goal updated');
});

const addContribution = asyncHandler(async (req, res) => {
  const { amount, sourceAccountId, contributedAt, note = '' } = req.body;
  const txDate = contributedAt ? parseDateStrict(contributedAt, 'Contribution date') : new Date();

  const { goal, contribution, justCompleted } = await runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    const goalDoc = await SavingsGoal.findOne({ _id: req.params.id, userId: req.userId }, null, opts);
    if (!goalDoc) throw new NotFoundError('Savings goal not found');

    const [source, dest] = await Promise.all([
      Account.findOne({ _id: sourceAccountId, userId: req.userId, isArchived: false }, null, opts),
      Account.findOne({ _id: goalDoc.linkedAccountId, userId: req.userId }, null, opts)
    ]);

    if (!source) throw new NotFoundError('Source account not found or archived');
    if (!dest) throw new NotFoundError('Goal linked account not found');
    if (source.type === 'credit_card') {
      throw new BadRequestError('Cannot fund a savings goal from a credit card');
    }
    if (source.currency !== goalDoc.currency || dest.currency !== goalDoc.currency) {
      throw new BadRequestError('Account currency must match the savings goal currency');
    }

    let amountMinor;
    try {
      amountMinor = toMinorUnits(amount, goalDoc.currency);
    } catch (err) {
      throw new BadRequestError(err.message);
    }

    const isSameAccount = String(source._id) === String(dest._id);
    let transferTxId = null;

    if (!isSameAccount) {
      // Record real internal transfer between accounts so it is NOT counted as expense or creating money
      const [tx] = await Transaction.create([{
        userId: req.userId,
        title: `Goal Contribution: ${goalDoc.name}`.slice(0, 120),
        amountMinor,
        currency: goalDoc.currency,
        type: 'transfer',
        categoryId: null,
        accountId: source._id,
        destinationAccountId: dest._id,
        paymentMethod: 'bank_transfer',
        transactionDate: txDate,
        description: note ? String(note).trim() : `Contribution towards savings goal "${goalDoc.name}"`,
        goalId: goalDoc._id
      }], opts);

      await applyTransactionToAccounts({
        userId: req.userId,
        type: 'transfer',
        amountMinor,
        account: source,
        destinationAccount: dest
      }, 1, session);

      transferTxId = tx._id;
    }

    const [contrib] = await GoalContribution.create([{
      userId: req.userId,
      goalId: goalDoc._id,
      sourceAccountId: source._id,
      destinationAccountId: dest._id,
      mode: isSameAccount ? 'earmark' : 'transfer',
      transferTransactionId: transferTxId,
      amountMinor,
      currency: goalDoc.currency,
      contributedAt: txDate,
      note: String(note || '').trim()
    }], opts);

    const wasCompleted = goalDoc.status === 'completed';
    goalDoc.currentAmountMinor += amountMinor;
    let nowCompleted = false;
    if (!wasCompleted && goalDoc.currentAmountMinor >= goalDoc.targetAmountMinor) {
      goalDoc.status = 'completed';
      goalDoc.completedAt = new Date();
      nowCompleted = true;
    }
    await goalDoc.save(opts);

    return { goal: goalDoc, contribution: contrib, justCompleted: nowCompleted };
  });

  if (justCompleted) {
    await createNotification({
      userId: req.userId,
      type: 'goal_completed',
      title: `Savings goal completed: ${goal.name}`,
      message: `Congratulations! You reached your savings target for "${goal.name}".`,
      severity: 'success',
      linkUrl: '/goals.html',
      dedupKey: `goal_completed:${goal._id}`,
      sendEmailIfEnabled: true
    });
  }

  return sendSuccess(
    res,
    { goal: enrichGoal(goal.toObject()), contribution },
    contribution.mode === 'transfer'
      ? 'Contribution recorded as an internal account transfer'
      : 'Contribution earmarked inside the linked account',
    201
  );
});

const deleteContribution = asyncHandler(async (req, res) => {
  await runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    const contrib = await GoalContribution.findOne({
      _id: req.params.contributionId,
      goalId: req.params.id,
      userId: req.userId
    }, null, opts);
    if (!contrib) throw new NotFoundError('Contribution not found');

    const goal = await SavingsGoal.findOne({ _id: contrib.goalId, userId: req.userId }, null, opts);

    if (contrib.transferTransactionId) {
      const tx = await Transaction.findOne({ _id: contrib.transferTransactionId, userId: req.userId }, null, opts);
      if (tx) {
        const [source, dest] = await Promise.all([
          Account.findOne({ _id: tx.accountId, userId: req.userId }, null, opts),
          Account.findOne({ _id: tx.destinationAccountId, userId: req.userId }, null, opts)
        ]);
        if (source && dest) {
          await applyTransactionToAccounts({
            userId: req.userId,
            type: 'transfer',
            amountMinor: tx.amountMinor,
            account: source,
            destinationAccount: dest
          }, -1, session);
        }
        await tx.deleteOne(opts);
      }
    }

    if (goal) {
      goal.currentAmountMinor = Math.max(0, goal.currentAmountMinor - contrib.amountMinor);
      if (goal.currentAmountMinor < goal.targetAmountMinor && goal.status === 'completed') {
        goal.status = 'active';
        goal.completedAt = null;
      }
      await goal.save(opts);
    }

    await contrib.deleteOne(opts);
  });

  return sendSuccess(res, null, 'Contribution reversed successfully');
});

const deleteGoal = asyncHandler(async (req, res) => {
  await runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    const goal = await SavingsGoal.findOne({ _id: req.params.id, userId: req.userId }, null, opts);
    if (!goal) throw new NotFoundError('Savings goal not found');

    // Keep ledger transfer history intact (just unlink goalId) so account balances remain accurate
    await Transaction.updateMany(
      { userId: req.userId, goalId: goal._id },
      { $set: { goalId: null } },
      opts
    );
    await GoalContribution.deleteMany({ userId: req.userId, goalId: goal._id }, opts);
    await goal.deleteOne(opts);
  });

  return sendSuccess(res, null, 'Savings goal deleted successfully');
});

module.exports = {
  listGoals,
  getGoal,
  createGoal,
  updateGoal,
  addContribution,
  deleteContribution,
  deleteGoal
};
