const Category = require('../models/Category');
const Transaction = require('../models/Transaction');
const Budget = require('../models/Budget');
const Bill = require('../models/Bill');
const { seedDefaultCategories } = require('../services/categorySeedService');
const { ConflictError, NotFoundError } = require('../utils/errors');
const { sendSuccess, asyncHandler } = require('../utils/response');

const listCategories = asyncHandler(async (req, res) => {
  const filter = { userId: req.userId };
  if (req.query.type && ['income', 'expense'].includes(req.query.type)) {
    filter.type = req.query.type;
  }

  let categories = await Category.find(filter).sort({ type: 1, isDefault: -1, name: 1 }).lean();
  if (categories.length === 0 && !req.query.type) {
    await seedDefaultCategories(req.userId);
    categories = await Category.find(filter).sort({ type: 1, isDefault: -1, name: 1 }).lean();
  }

  return sendSuccess(res, { categories });
});

const createCategory = asyncHandler(async (req, res) => {
  const { name, type, color = '#6366f1', icon = 'tag', bucket } = req.body;
  const resolvedBucket = bucket || (type === 'income' ? 'savings' : 'wants');

  const category = await Category.create({
    userId: req.userId,
    name: name.trim(),
    type,
    color,
    icon,
    bucket: resolvedBucket,
    isDefault: false
  });

  return sendSuccess(res, { category }, 'Category created successfully', 201);
});

const updateCategory = asyncHandler(async (req, res) => {
  const category = await Category.findOne({ _id: req.params.id, userId: req.userId });
  if (!category) throw new NotFoundError('Category not found');

  const { name, color, icon, bucket } = req.body;
  if (name !== undefined) category.name = name.trim();
  if (color !== undefined) category.color = color;
  if (icon !== undefined) category.icon = icon;
  if (bucket !== undefined) category.bucket = bucket;

  await category.save();
  return sendSuccess(res, { category }, 'Category updated successfully');
});

const deleteCategory = asyncHandler(async (req, res) => {
  const category = await Category.findOne({ _id: req.params.id, userId: req.userId });
  if (!category) throw new NotFoundError('Category not found');

  const [txnCount, budgetCount, billCount] = await Promise.all([
    Transaction.countDocuments({ userId: req.userId, categoryId: category._id }),
    Budget.countDocuments({ userId: req.userId, categoryId: category._id }),
    Bill.countDocuments({ userId: req.userId, categoryId: category._id })
  ]);

  if (txnCount > 0 || budgetCount > 0 || billCount > 0) {
    throw new ConflictError(
      `Cannot delete category while it is used by ${txnCount} transactions, ${budgetCount} budgets, or ${billCount} bills.`
    );
  }

  await category.deleteOne();
  return sendSuccess(res, null, 'Category deleted successfully');
});

module.exports = {
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory
};
