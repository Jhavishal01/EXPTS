const bcrypt = require('bcryptjs');

const SALT_ROUNDS = 12;

async function hashPassword(plainPassword) {
  return bcrypt.hash(plainPassword, SALT_ROUNDS);
}

async function comparePassword(plainPassword, hash) {
  if (!plainPassword || !hash) return false;
  return bcrypt.compare(plainPassword, hash);
}

function checkPasswordStrength(password) {
  const value = String(password || '');
  const checks = {
    minLength: value.length >= 8,
    uppercase: /[A-Z]/.test(value),
    lowercase: /[a-z]/.test(value),
    number: /\d/.test(value),
    special: /[^A-Za-z0-9]/.test(value)
  };
  const score = Object.values(checks).filter(Boolean).length;
  const isStrong = checks.minLength && checks.uppercase && checks.lowercase && checks.number;
  return { checks, score, isStrong };
}

module.exports = {
  hashPassword,
  comparePassword,
  checkPasswordStrength
};
