const express = require('express');
const ctrl = require('../controllers/accountController');
const { requireAuth } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validate');
const { accountIdParam, createAccountValidator, updateAccountValidator } = require('../validators/accountValidators');

const router = express.Router();
router.use(requireAuth);

router.get('/', ctrl.listAccounts);
router.post('/transfer', ctrl.transferBetweenAccounts);
router.get('/:id', accountIdParam, handleValidation, ctrl.getAccount);
router.post('/', createAccountValidator, handleValidation, ctrl.createAccount);
router.patch('/:id', updateAccountValidator, handleValidation, ctrl.updateAccount);
router.post('/:id/recalculate', accountIdParam, handleValidation, ctrl.recalculateBalance);
router.delete('/:id', accountIdParam, handleValidation, ctrl.deleteAccount);

module.exports = router;
