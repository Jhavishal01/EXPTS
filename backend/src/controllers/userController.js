const User = require('../models/User');
const { sanitizeUser } = require('./authController');
const { sendSuccess, asyncHandler } = require('../utils/response');

const getProfile = asyncHandler(async (req, res) => {
  return sendSuccess(res, { user: sanitizeUser(req.user) });
});

const updateProfile = asyncHandler(async (req, res) => {
  const { name, timezone } = req.body;
  const updates = {};
  if (typeof name === 'string' && name.trim().length >= 2) {
    updates.name = name.trim().slice(0, 80);
  }
  if (typeof timezone === 'string' && timezone.trim()) {
    updates.timezone = timezone.trim().slice(0, 64);
  }

  const user = await User.findByIdAndUpdate(req.userId, updates, { new: true, runValidators: true });
  return sendSuccess(res, { user: sanitizeUser(user) }, 'Profile updated successfully');
});

module.exports = {
  getProfile,
  updateProfile
};
