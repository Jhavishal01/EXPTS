const mongoose = require('mongoose');
const { SUPPORTED_CURRENCIES } = require('../utils/money');

const notificationPrefsSchema = new mongoose.Schema(
  {
    budgetAlerts: { type: Boolean, default: true },
    billReminders: { type: Boolean, default: true },
    goalMilestones: { type: Boolean, default: true },
    securityAlerts: { type: Boolean, default: true },
    emailEnabled: { type: Boolean, default: true },
    budgetThresholdPercent: { type: Number, default: 80, min: 10, max: 100 },
    billReminderDaysBefore: { type: Number, default: 3, min: 0, max: 30 }
  },
  { _id: false }
);

const budgetGuideSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: true },
    needsPercent: { type: Number, default: 50, min: 0, max: 100 },
    wantsPercent: { type: Number, default: 30, min: 0, max: 100 },
    savingsPercent: { type: Number, default: 20, min: 0, max: 100 }
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [80, 'Name cannot exceed 80 characters']
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address']
    },
    passwordHash: {
      type: String,
      select: false,
      default: null
    },
    authProvider: {
      type: String,
      enum: ['local', 'google'],
      default: 'local'
    },
    googleId: {
      type: String,
      default: null,
      sparse: true,
      index: true
    },
    currency: {
      type: String,
      enum: SUPPORTED_CURRENCIES,
      default: 'INR'
    },
    timezone: {
      type: String,
      default: 'Asia/Kolkata',
      trim: true,
      maxlength: 64
    },
    theme: {
      type: String,
      enum: ['dark', 'light'],
      default: 'dark'
    },
    notificationPreferences: {
      type: notificationPrefsSchema,
      default: () => ({})
    },
    budgetGuide: {
      type: budgetGuideSchema,
      default: () => ({})
    },
    tokenVersion: {
      type: Number,
      default: 0
    },
    lastLoginAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      }
    }
  }
);

module.exports = mongoose.model('User', userSchema);
