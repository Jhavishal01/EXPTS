const mongoose = require('mongoose');
const { SUPPORTED_CURRENCIES } = require('../utils/money');

const budgetSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: [true, 'Category is required']
    },
    month: {
      type: Number,
      required: true,
      min: 1,
      max: 12
    },
    year: {
      type: Number,
      required: true,
      min: 2000,
      max: 2100
    },
    limitMinor: {
      type: Number,
      required: [true, 'Budget limit is required'],
      min: [1, 'Budget limit must be greater than zero'],
      validate: {
        validator: Number.isSafeInteger,
        message: 'Budget limit must be an integer minor unit'
      }
    },
    currency: {
      type: String,
      enum: SUPPORTED_CURRENCIES,
      default: 'INR'
    },
    alertThresholdPercent: {
      type: Number,
      default: 80,
      min: 10,
      max: 100
    },
    notes: {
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

budgetSchema.index({ userId: 1, categoryId: 1, year: 1, month: 1, currency: 1 }, { unique: true });

module.exports = mongoose.model('Budget', budgetSchema);
