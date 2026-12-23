const express = require('express');
const ctrl = require('../controllers/analyticsController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/', ctrl.getAnalytics);

module.exports = router;
