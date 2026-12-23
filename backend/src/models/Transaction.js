const mongoose = require('mongoose');
const { SUPPORTED_CURRENCIES } = require('../utils/money');

const TRANSACTION_TYPES = ['income', 'expense', 'transfer'];
const PAYMENT_METHODS = ['cash', 'upi', 'bank_transfer', 'debit_card', 'credit_card', 'wallet', 'net_banking', 'cheque', 'other'];

const transactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    title: {
      type: String,
      required: [true, 'Transaction title is required'],
      trim: true,
      minlength: [1, 'Title is required'],
      maxlength: [120, 'Title cannot exceed 120 characters']
    },
    amountMinor: {
      type: Number,
      required: [true, 'Amount is required'],
      min: [1, 'Amount must be greater than zero'],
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
    type: {
      type: String,
      enum: TRANSACTION_TYPES,
      required: [true, 'Transaction type is required']
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      default: null
    },
    accountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Account',
      required: [true, 'Source account is required'],
      index: true
    },
    destinationAccountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Account',
      default: null,
      index: true
    },
    paymentMethod: {
      type: String,
      enum: PAYMENT_METHODS,
      default: 'other'
    },
    transactionDate: {
      type: Date,
      required: [true, 'Transaction date is required'],
      index: true
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
      default: ''
    },
    tags: {
      type: [String],
      default: [],
      validate: {
        validator: (arr) => arr.length <= 10 && arr.every((t) => typeof t === 'string' && t.length <= 32),
        message: 'Maximum 10 tags, each up to 32 characters'
      }
    },
    // Optional linkage for system-generated records
    billId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bill',
      default: null
    },
    billPaymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BillPayment',
      default: null
    },
    goalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SavingsGoal',
      default: null
    },
    importHash: {
      type: String,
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

transactionSchema.index({ userId: 1, transactionDate: -1 });
transactionSchema.index({ userId: 1, type: 1, transactionDate: -1 });
transactionSchema.index({ userId: 1, categoryId: 1, transactionDate: -1 });
transactionSchema.index({ userId: 1, accountId: 1, transactionDate: -1 });
transactionSchema.index({ userId: 1, importHash: 1 }, { sparse: true });

module.exports = mongoose.model('Transaction', transactionSchema);
module.exports.TRANSACTION_TYPES = TRANSACTION_TYPES;
module.exports.PAYMENT_METHODS = PAYMENT_METHODS;
