const Category = require('../models/Category');

const DEFAULT_EXPENSE_CATEGORIES = [
  { name: 'Food', color: '#f97316', icon: 'utensils', bucket: 'needs' },
  { name: 'Shopping', color: '#ec4899', icon: 'shopping-bag', bucket: 'wants' },
  { name: 'Transportation', color: '#3b82f6', icon: 'car', bucket: 'needs' },
  { name: 'Education', color: '#8b5cf6', icon: 'graduation-cap', bucket: 'needs' },
  { name: 'Healthcare', color: '#ef4444', icon: 'heart-pulse', bucket: 'needs' },
  { name: 'Entertainment', color: '#a855f7', icon: 'film', bucket: 'wants' },
  { name: 'Utilities', color: '#06b6d4', icon: 'zap', bucket: 'needs' },
  { name: 'Rent', color: '#6366f1', icon: 'home', bucket: 'needs' },
  { name: 'Travel', color: '#14b8a6', icon: 'plane', bucket: 'wants' },
  { name: 'Other', color: '#64748b', icon: 'tag', bucket: 'wants' }
];

const DEFAULT_INCOME_CATEGORIES = [
  { name: 'Salary', color: '#10b981', icon: 'briefcase', bucket: 'savings' },
  { name: 'Freelance', color: '#22c55e', icon: 'laptop', bucket: 'savings' },
  { name: 'Business', color: '#059669', icon: 'building-2', bucket: 'savings' },
  { name: 'Scholarship', color: '#34d399', icon: 'award', bucket: 'savings' },
  { name: 'Gifts', color: '#84cc16', icon: 'gift', bucket: 'savings' },
  { name: 'Other', color: '#64748b', icon: 'plus-circle', bucket: 'savings' }
];

async function seedDefaultCategories(userId, session = null) {
  const docs = [
    ...DEFAULT_EXPENSE_CATEGORIES.map((c) => ({ ...c, type: 'expense', userId, isDefault: true })),
    ...DEFAULT_INCOME_CATEGORIES.map((c) => ({ ...c, type: 'income', userId, isDefault: true }))
  ];

  const ops = docs.map((doc) => ({
    updateOne: {
      filter: { userId: doc.userId, type: doc.type, name: doc.name },
      update: { $setOnInsert: doc },
      upsert: true
    }
  }));

  await Category.bulkWrite(ops, session ? { session } : {});
}

module.exports = {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  seedDefaultCategories
};
