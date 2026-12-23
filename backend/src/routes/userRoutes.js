const express = require('express');
const ctrl = require('../controllers/userController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/profile', ctrl.getProfile);
router.patch('/profile', ctrl.updateProfile);

module.exports = router;
