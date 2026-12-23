const express = require('express');
const ctrl = require('../controllers/budgetController');
const { requireAuth } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validate');
const { budgetIdParam, createBudgetValidator, updateBudgetValidator } = require('../validators/budgetValidators');

const router = express.Router();
router.use(requireAuth);

router.get('/', ctrl.listBudgets);
router.patch('/guide', ctrl.updateBudgetGuide);
router.post('/', createBudgetValidator, handleValidation, ctrl.createBudget);
router.patch('/:id', updateBudgetValidator, handleValidation, ctrl.updateBudget);
router.delete('/:id', budgetIdParam, handleValidation, ctrl.deleteBudget);

module.exports = router;
