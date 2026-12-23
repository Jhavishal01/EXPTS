const mongoose = require('mongoose');
const { SUPPORTED_CURRENCIES } = require('../utils/money');

const BILL_FREQUENCIES = ['weekly', 'monthly', 'quarterly', 'yearly'];
const BILL_KINDS = ['bill', 'subscription'];

const billSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    name: {
      type: String,
      required: [true, 'Bill name is required'],
      trim: true,
      minlength: 1,
      maxlength: 100
    },
    kind: {
      type: String,
      enum: BILL_KINDS,
      default: 'bill'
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
    frequency: {
      type: String,
      enum: BILL_FREQUENCIES,
      required: true,
      default: 'monthly'
    },
    dueDate: {
      type: Date,
      required: [true, 'Due date is required'],
      index: true
    },
    lastPaidDate: {
      type: Date,
      default: null
    },
    accountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Account',
      required: [true, 'Linked account is required']
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: [true, 'Category is required']
    },
    reminderDaysBefore: {
      type: Number,
      default: 3,
      min: 0,
      max: 30
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 240,
      default: ''
    },
    isActive: {
      type: Boolean,
      default: true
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

billSchema.index({ userId: 1, isActive: 1, dueDate: 1 });

module.exports = mongoose.model('Bill', billSchema);
module.exports.BILL_FREQUENCIES = BILL_FREQUENCIES;
module.exports.BILL_KINDS = BILL_KINDS;
