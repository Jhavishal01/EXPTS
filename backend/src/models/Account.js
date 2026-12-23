const mongoose = require('mongoose');
const { SUPPORTED_CURRENCIES } = require('../utils/money');

const ACCOUNT_TYPES = ['cash', 'bank', 'savings', 'digital_wallet', 'credit_card'];

const accountSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    name: {
      type: String,
      required: [true, 'Account name is required'],
      trim: true,
      minlength: [1, 'Account name is required'],
      maxlength: [80, 'Account name cannot exceed 80 characters']
    },
    type: {
      type: String,
      enum: ACCOUNT_TYPES,
      required: [true, 'Account type is required']
    },
    openingBalanceMinor: {
      type: Number,
      required: true,
      default: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: 'Opening balance must be an integer minor unit'
      }
    },
    // For asset accounts: positive = cash available.
    // For credit_card accounts: positive = liability owed.
    currentBalanceMinor: {
      type: Number,
      required: true,
      default: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: 'Current balance must be an integer minor unit'
      }
    },
    currency: {
      type: String,
      enum: SUPPORTED_CURRENCIES,
      default: 'INR'
    },
    description: {
      type: String,
      trim: true,
      maxlength: [240, 'Description cannot exceed 240 characters'],
      default: ''
    },
    icon: {
      type: String,
      trim: true,
      maxlength: 40,
      default: 'wallet'
    },
    color: {
      type: String,
      trim: true,
      match: [/^#[0-9A-Fa-f]{6}$/, 'Color must be a valid hex code'],
      default: '#6366f1'
    },
    isArchived: {
      type: Boolean,
      default: false
    },
    archivedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      }
    }
  }
);

accountSchema.virtual('isLiability').get(function () {
  return this.type === 'credit_card';
});

accountSchema.virtual('netWorthContributionMinor').get(function () {
  return this.type === 'credit_card' ? -this.currentBalanceMinor : this.currentBalanceMinor;
});

accountSchema.index({ userId: 1, isArchived: 1, name: 1 });
accountSchema.index({ userId: 1, name: 1 }, { unique: true, partialFilterExpression: { isArchived: false } });

module.exports = mongoose.model('Account', accountSchema);
module.exports.ACCOUNT_TYPES = ACCOUNT_TYPES;
