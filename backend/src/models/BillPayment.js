const mongoose = require('mongoose');
const { SUPPORTED_CURRENCIES } = require('../utils/money');

const billPaymentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    billId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bill',
      required: true,
      index: true
    },
    transactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
      default: null
    },
    accountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Account',
      required: true
    },
    amountMinor: {
      type: Number,
      required: true,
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
    // YYYY-MM-DD of the bill cycle being settled (prevents duplicate payments for the same cycle)
    dueDateKey: {
      type: String,
      required: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, 'dueDateKey must be YYYY-MM-DD']
    },
    paidAt: {
      type: Date,
      required: true,
      default: Date.now
    },
    idempotencyKey: {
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

billPaymentSchema.index({ billId: 1, dueDateKey: 1 }, { unique: true });
billPaymentSchema.index(
  { userId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

module.exports = mongoose.model('BillPayment', billPaymentSchema);
