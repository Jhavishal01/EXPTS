const express = require('express');
const ctrl = require('../controllers/transactionController');
const { requireAuth } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validate');
const {
  transactionIdParam,
  createTransactionValidator,
  updateTransactionValidator
} = require('../validators/transactionValidators');

const router = express.Router();
router.use(requireAuth);

router.get('/', ctrl.listTransactions);
router.get('/export', ctrl.exportTransactions);
router.get('/:id', transactionIdParam, handleValidation, ctrl.getTransaction);
router.post('/', createTransactionValidator, handleValidation, ctrl.createTransaction);
router.patch('/:id', updateTransactionValidator, handleValidation, ctrl.updateTransaction);
router.delete('/:id', transactionIdParam, handleValidation, ctrl.deleteTransaction);

module.exports = router;
