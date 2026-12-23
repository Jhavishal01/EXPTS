const express = require('express');
const ctrl = require('../controllers/categoryController');
const { requireAuth } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validate');
const { categoryIdParam, createCategoryValidator, updateCategoryValidator } = require('../validators/categoryValidators');

const router = express.Router();
router.use(requireAuth);

router.get('/', ctrl.listCategories);
router.post('/', createCategoryValidator, handleValidation, ctrl.createCategory);
router.patch('/:id', updateCategoryValidator, handleValidation, ctrl.updateCategory);
router.delete('/:id', categoryIdParam, handleValidation, ctrl.deleteCategory);

module.exports = router;
