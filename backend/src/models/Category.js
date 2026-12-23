const mongoose = require('mongoose');

const CATEGORY_TYPES = ['expense', 'income'];
const BUDGET_BUCKETS = ['needs', 'wants', 'savings'];

const categorySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    name: {
      type: String,
      required: [true, 'Category name is required'],
      trim: true,
      minlength: 1,
      maxlength: 50
    },
    type: {
      type: String,
      enum: CATEGORY_TYPES,
      required: true
    },
    color: {
      type: String,
      trim: true,
      match: [/^#[0-9A-Fa-f]{6}$/, 'Color must be a valid hex code'],
      default: '#6366f1'
    },
    icon: {
      type: String,
      trim: true,
      maxlength: 40,
      default: 'tag'
    },
    bucket: {
      type: String,
      enum: BUDGET_BUCKETS,
      default: 'wants'
    },
    isDefault: {
      type: Boolean,
      default: false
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

categorySchema.index({ userId: 1, type: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('Category', categorySchema);
module.exports.CATEGORY_TYPES = CATEGORY_TYPES;
module.exports.BUDGET_BUCKETS = BUDGET_BUCKETS;
