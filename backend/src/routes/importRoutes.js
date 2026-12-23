const express = require('express');
const ctrl = require('../controllers/importController');
const { requireAuth } = require('../middleware/auth');
const { csvUpload } = require('../middleware/upload');
const { uploadLimiter } = require('../middleware/rateLimiter');

const router = express.Router();
router.use(requireAuth);

router.get('/template', ctrl.downloadTemplate);
router.post('/preview', uploadLimiter, csvUpload.single('file'), ctrl.previewCsv);
router.post('/confirm', uploadLimiter, csvUpload.single('file'), ctrl.confirmCsvImport);

module.exports = router;
