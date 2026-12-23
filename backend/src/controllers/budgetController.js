const Budget = require('../models/Budget');
const Category = require('../models/Category');
const User = require('../models/User');
const { toMinorUnits, SUPPORTED_CURRENCIES } = require('../utils/money');
const { getMonthBounds } = require('../services/dateService');
const { getMonthlyBudgetPerformance, getBucketBreakdown503020 } = require('../services/analyticsService');
const { BadRequestError, NotFoundError } = require('../utils/errors');
const { sendSuccess, asyncHandler } = require('../utils/response');

const listBudgets = asyncHandler(async (req, res) => {
  const now = new Date();
  const year = parseInt(req.query.year, 10) || now.getUTCFullYear();
  const month = parseInt(req.query.month, 10) || now.getUTCMonth() + 1;
  const currency = SUPPORTED_CURRENCIES.includes(req.query.currency) ? req.query.currency : req.user.currency || 'INR';

  if (month < 1 || month > 12) throw new BadRequestError('Month must be between 1 and 12');

  const { start, end } = getMonthBounds(year, month);
  const [performance, guideBreakdown] = await Promise.all([
    getMonthlyBudgetPerformance(req.userId, year, month, currency),
    getBucketBreakdown503020(req.userId, start, end, currency, req.user.budgetGuide)
  ]);

  return sendSuccess(res, {
    ...performance,
    guide503020: guideBreakdown
  });
});

const createBudget = asyncHandler(async (req, res) => {
  const { categoryId, month, year, limit, currency, alertThresholdPercent, notes = '' } = req.body;
  const resolvedCurrency = currency || req.user.currency || 'INR';

  const category = await Category.findOne({ _id: categoryId, userId: req.userId });
  if (!category) throw new NotFoundError('Category not found');
  if (category.type !== 'expense') {
    throw new BadRequestError('Budgets can only be created for expense categories');
  }

  let limitMinor;
  try {
    limitMinor = toMinorUnits(limit, resolvedCurrency);
  } catch (err) {
    throw new BadRequestError(err.message);
  }

  const budget = await Budget.create({
    userId: req.userId,
    categoryId: category._id,
    month: Number(month),
    year: Number(year),
    limitMinor,
    currency: resolvedCurrency,
    alertThresholdPercent: alertThresholdPercent ? Number(alertThresholdPercent) : (req.user.notificationPreferences?.budgetThresholdPercent || 80),
    notes: String(notes || '').trim()
  });

  return sendSuccess(res, { budget }, 'Budget created successfully', 201);
});

const updateBudget = asyncHandler(async (req, res) => {
  const budget = await Budget.findOne({ _id: req.params.id, userId: req.userId });
  if (!budget) throw new NotFoundError('Budget not found');

  if (req.body.limit !== undefined && req.body.limit !== '') {
    try {
      budget.limitMinor = toMinorUnits(req.body.limit, budget.currency);
    } catch (err) {
      throw new BadRequestError(err.message);
    }
  }
  if (req.body.alertThresholdPercent !== undefined) {
    budget.alertThresholdPercent = Number(req.body.alertThresholdPercent);
  }
  if (req.body.notes !== undefined) {
    budget.notes = String(req.body.notes || '').trim();
  }

  await budget.save();
  return sendSuccess(res, { budget }, 'Budget updated successfully');
});

const deleteBudget = asyncHandler(async (req, res) => {
  const budget = await Budget.findOne({ _id: req.params.id, userId: req.userId });
  if (!budget) throw new NotFoundError('Budget not found');
  await budget.deleteOne();
  return sendSuccess(res, null, 'Budget deleted successfully');
});

const updateBudgetGuide = asyncHandler(async (req, res) => {
  const needs = Number(req.body.needsPercent);
  const wants = Number(req.body.wantsPercent);
  const savings = Number(req.body.savingsPercent);
  const enabled = req.body.enabled !== false;

  if ([needs, wants, savings].some((n) => Number.isNaN(n) || n < 0 || n > 100)) {
    throw new BadRequestError('Percentages must be between 0 and 100');
  }
  if (Math.abs(needs + wants + savings - 100) > 0.01) {
    throw new BadRequestError('Needs, Wants, and Savings percentages must add up to 100%');
  }

  const user = await User.findByIdAndUpdate(
    req.userId,
    {
      budgetGuide: {
        enabled,
        needsPercent: needs,
        wantsPercent: wants,
        savingsPercent: savings
      }
    },
    { new: true }
  );

  return sendSuccess(res, { budgetGuide: user.budgetGuide }, '50/30/20 guide updated');
});

module.exports = {
  listBudgets,
  createBudget,
  updateBudget,
  deleteBudget,
  updateBudgetGuide
};
