const mongoose = require('mongoose');
const { SUPPORTED_CURRENCIES } = require('../utils/money');

const goalContributionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    goalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SavingsGoal',
      required: true,
      index: true
    },
    sourceAccountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Account',
      required: true
    },
    destinationAccountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Account',
      required: true
    },
    // 'transfer' moves funds between accounts via a Transfer Transaction.
    // 'earmark' reserves funds already inside the linked account without creating a duplicate transaction.
    mode: {
      type: String,
      enum: ['transfer', 'earmark'],
      required: true
    },
    transferTransactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
      default: null
    },
    amountMinor: {
      type: Number,
      required: true,
      min: [1, 'Contribution must be greater than zero'],
      validate: {
        validator: Number.isSafeInteger,
        message: 'Amount must be an integer minor unit'
      }
    },
    currency: {
      type: String,
      enum: SUPPORTED_CURRENCIES,
      default: 'INR'
    },
    contributedAt: {
      type: Date,
      required: true,
      default: Date.now
    },
    note: {
      type: String,
      trim: true,
      maxlength: 240,
      default: ''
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

goalContributionSchema.index({ userId: 1, goalId: 1, contributedAt: -1 });

module.exports = mongoose.model('GoalContribution', goalContributionSchema);
