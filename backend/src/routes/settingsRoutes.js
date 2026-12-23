const express = require('express');
const ctrl = require('../controllers/settingsController');
const { requireAuth } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validate');
const { updateSettingsValidator, deleteAccountValidator } = require('../validators/settingsValidators');

const router = express.Router();
router.use(requireAuth);

router.get('/', ctrl.getSettings);
router.patch('/', updateSettingsValidator, handleValidation, ctrl.updateSettings);
router.get('/export-data', ctrl.exportPersonalData);
router.delete('/account', deleteAccountValidator, handleValidation, ctrl.deleteUserAccount);

module.exports = router;
