const mongoose = require('mongoose');
const { SUPPORTED_CURRENCIES } = require('../utils/money');

const savingsGoalSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    name: {
      type: String,
      required: [true, 'Goal name is required'],
      trim: true,
      minlength: 1,
      maxlength: 100
    },
    targetAmountMinor: {
      type: Number,
      required: [true, 'Target amount is required'],
      min: [1, 'Target amount must be greater than zero'],
      validate: {
        validator: Number.isSafeInteger,
        message: 'Target amount must be an integer minor unit'
      }
    },
    currentAmountMinor: {
      type: Number,
      default: 0,
      min: [0, 'Current amount cannot be negative'],
      validate: {
        validator: Number.isSafeInteger,
        message: 'Current amount must be an integer minor unit'
      }
    },
    currency: {
      type: String,
      enum: SUPPORTED_CURRENCIES,
      default: 'INR'
    },
    targetDate: {
      type: Date,
      required: [true, 'Target date is required']
    },
    description: {
      type: String,
      trim: true,
      maxlength: 300,
      default: ''
    },
    linkedAccountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Account',
      required: [true, 'Linked account is required']
    },
    color: {
      type: String,
      trim: true,
      match: [/^#[0-9A-Fa-f]{6}$/, 'Color must be a valid hex code'],
      default: '#10b981'
    },
    status: {
      type: String,
      enum: ['active', 'completed'],
      default: 'active'
    },
    completedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      }
    }
  }
);

savingsGoalSchema.index({ userId: 1, status: 1, targetDate: 1 });

module.exports = mongoose.model('SavingsGoal', savingsGoalSchema);
