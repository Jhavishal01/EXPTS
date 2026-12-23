const express = require('express');
const ctrl = require('../controllers/goalController');
const { requireAuth } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validate');
const {
  goalIdParam,
  createGoalValidator,
  updateGoalValidator,
  contributeGoalValidator
} = require('../validators/goalValidators');

const router = express.Router();
router.use(requireAuth);

router.get('/', ctrl.listGoals);
router.get('/:id', goalIdParam, handleValidation, ctrl.getGoal);
router.post('/', createGoalValidator, handleValidation, ctrl.createGoal);
router.patch('/:id', updateGoalValidator, handleValidation, ctrl.updateGoal);
router.post('/:id/contributions', contributeGoalValidator, handleValidation, ctrl.addContribution);
router.delete('/:id/contributions/:contributionId', ctrl.deleteContribution);
router.delete('/:id', goalIdParam, handleValidation, ctrl.deleteGoal);

module.exports = router;
