const express = require('express');
const ctrl = require('../controllers/billController');
const { requireAuth } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validate');
const { billIdParam, createBillValidator, updateBillValidator } = require('../validators/billValidators');

const router = express.Router();
router.use(requireAuth);

router.get('/', ctrl.listBills);
router.get('/:id/history', billIdParam, handleValidation, ctrl.getBillHistory);
router.post('/', createBillValidator, handleValidation, ctrl.createBill);
router.patch('/:id', updateBillValidator, handleValidation, ctrl.updateBill);
router.post('/:id/pay', billIdParam, handleValidation, ctrl.payBill);
router.delete('/:id', billIdParam, handleValidation, ctrl.deleteBill);

module.exports = router;
