const multer = require('multer');
const path = require('path');
const { BadRequestError } = require('../utils/errors');

const MAX_CSV_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_MIME_TYPES = new Set([
  'text/csv',
  'text/plain',
  'application/csv',
  'application/vnd.ms-excel'
]);

const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_CSV_SIZE_BYTES,
    files: 1
  },
  fileFilter(_req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ext !== '.csv' && !ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(new BadRequestError('Only CSV (.csv) files are allowed'));
    }
    return cb(null, true);
  }
});

module.exports = {
  csvUpload,
  MAX_CSV_SIZE_BYTES
};
