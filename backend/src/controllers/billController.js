const Bill = require('../models/Bill');
const BillPayment = require('../models/BillPayment');
const Account = require('../models/Account');
const Category = require('../models/Category');
const Transaction = require('../models/Transaction');
const { toMinorUnits } = require('../utils/money');
const { parseDateStrict, formatDateKey, advanceDueDate } = require('../services/dateService');
const { runInTransaction } = require('../config/db');
const { applyTransactionToAccounts } = require('../services/ledgerService');
const { checkBudgetAlertsForTransaction } = require('../services/notificationService');
const { computeBillStatus } = require('../services/billService');
const { BadRequestError, ConflictError, NotFoundError } = require('../utils/errors');
const { sendSuccess, asyncHandler } = require('../utils/response');

const listBills = asyncHandler(async (req, res) => {
  const bills = await Bill.find({ userId: req.userId })
    .sort({ isActive: -1, dueDate: 1 })
    .populate('accountId', 'name type color currency')
    .populate('categoryId', 'name color icon')
    .lean();

  const now = new Date();
  const enriched = bills.map((b) => ({
    ...b,
    ...computeBillStatus(b, now),
    dueDateKey: formatDateKey(b.dueDate)
  }));

  return sendSuccess(res, { bills: enriched });
});

const getBillHistory = asyncHandler(async (req, res) => {
  const bill = await Bill.findOne({ _id: req.params.id, userId: req.userId }).lean();
  if (!bill) throw new NotFoundError('Bill not found');

  const payments = await BillPayment.find({ userId: req.userId, billId: bill._id })
    .sort({ paidAt: -1 })
    .populate('accountId', 'name type')
    .populate('transactionId', 'title transactionDate')
    .lean();

  return sendSuccess(res, { bill, payments });
});

const createBill = asyncHandler(async (req, res) => {
  const { name, kind = 'bill', amount, frequency, dueDate, accountId, categoryId, reminderDaysBefore = 3, notes = '' } = req.body;

  const [account, category] = await Promise.all([
    Account.findOne({ _id: accountId, userId: req.userId, isArchived: false }),
    Category.findOne({ _id: categoryId, userId: req.userId })
  ]);
  if (!account) throw new NotFoundError('Payment account not found or archived');
  if (!category) throw new NotFoundError('Category not found');
  if (category.type !== 'expense') throw new BadRequestError('Bills must use an expense category');

  let amountMinor;
  try {
    amountMinor = toMinorUnits(amount, account.currency);
  } catch (err) {
    throw new BadRequestError(err.message);
  }

  const parsedDueDate = parseDateStrict(dueDate, 'Due date');

  const bill = await Bill.create({
    userId: req.userId,
    name: name.trim(),
    kind,
    amountMinor,
    currency: account.currency,
    frequency,
    dueDate: parsedDueDate,
    accountId: account._id,
    categoryId: category._id,
    reminderDaysBefore: Number(reminderDaysBefore),
    notes: String(notes || '').trim()
  });

  return sendSuccess(
    res,
    { bill: { ...bill.toObject(), ...computeBillStatus(bill), dueDateKey: formatDateKey(bill.dueDate) } },
    'Recurring bill created successfully',
    201
  );
});

const updateBill = asyncHandler(async (req, res) => {
  const bill = await Bill.findOne({ _id: req.params.id, userId: req.userId });
  if (!bill) throw new NotFoundError('Bill not found');

  if (req.body.accountId) {
    const acc = await Account.findOne({ _id: req.body.accountId, userId: req.userId, isArchived: false });
    if (!acc) throw new NotFoundError('Payment account not found');
    bill.accountId = acc._id;
    bill.currency = acc.currency;
  }
  if (req.body.categoryId) {
    const cat = await Category.findOne({ _id: req.body.categoryId, userId: req.userId });
    if (!cat || cat.type !== 'expense') throw new BadRequestError('Please select a valid expense category');
    bill.categoryId = cat._id;
  }
  if (req.body.name !== undefined) bill.name = req.body.name.trim();
  if (req.body.kind !== undefined) bill.kind = req.body.kind;
  if (req.body.frequency !== undefined) bill.frequency = req.body.frequency;
  if (req.body.dueDate) bill.dueDate = parseDateStrict(req.body.dueDate, 'Due date');
  if (req.body.reminderDaysBefore !== undefined) bill.reminderDaysBefore = Number(req.body.reminderDaysBefore);
  if (req.body.notes !== undefined) bill.notes = String(req.body.notes || '').trim();
  if (typeof req.body.isActive === 'boolean') bill.isActive = req.body.isActive;
  if (req.body.amount !== undefined && req.body.amount !== '') {
    try {
      bill.amountMinor = toMinorUnits(req.body.amount, bill.currency);
    } catch (err) {
      throw new BadRequestError(err.message);
    }
  }

  await bill.save();
  return sendSuccess(
    res,
    { bill: { ...bill.toObject(), ...computeBillStatus(bill), dueDateKey: formatDateKey(bill.dueDate) } },
    'Bill updated successfully'
  );
});

const deleteBill = asyncHandler(async (req, res) => {
  const bill = await Bill.findOne({ _id: req.params.id, userId: req.userId });
  if (!bill) throw new NotFoundError('Bill not found');

  await BillPayment.deleteMany({ userId: req.userId, billId: bill._id });
  await Transaction.updateMany({ userId: req.userId, billId: bill._id }, { $set: { billId: null, billPaymentId: null } });
  await bill.deleteOne();

  return sendSuccess(res, null, 'Bill deleted successfully');
});

const payBill = asyncHandler(async (req, res) => {
  const idempotencyKey = (req.get('Idempotency-Key') || req.body.idempotencyKey || '').trim() || null;
  const paidAt = req.body.paidAt ? parseDateStrict(req.body.paidAt, 'Payment date') : new Date();

  let outcome;
  try {
    outcome = await runInTransaction(async (session) => {
      const opts = session ? { session } : {};
      const bill = await Bill.findOne({ _id: req.params.id, userId: req.userId }, null, opts);
      if (!bill) throw new NotFoundError('Bill not found');
      if (!bill.isActive) throw new BadRequestError('Cannot pay an inactive bill');

      // Check idempotency key first
      if (idempotencyKey) {
        const dup = await BillPayment.findOne({ userId: req.userId, idempotencyKey }, null, opts);
        if (dup) {
          throw new ConflictError('This bill payment has already been processed');
        }
      }

      // Allow caller to specify cycle key; default to the bill's current dueDate
      const cycleDate = req.body.dueDateKey ? parseDateStrict(req.body.dueDateKey, 'Due date') : bill.dueDate;
      const dueDateKey = formatDateKey(cycleDate);

      const account = await Account.findOne({ _id: bill.accountId, userId: req.userId }, null, opts);
      if (!account) throw new NotFoundError('Linked payment account not found');

      // Guard against duplicate payments for the same cycle BEFORE creating any transaction
      const existingPayment = await BillPayment.findOne({ billId: bill._id, dueDateKey }, null, opts);
      if (existingPayment) {
        throw new ConflictError(`This ${bill.kind} has already been marked paid for due date ${dueDateKey}`);
      }

      const [payment] = await BillPayment.create([{
        userId: req.userId,
        billId: bill._id,
        accountId: account._id,
        amountMinor: bill.amountMinor,
        currency: bill.currency,
        dueDateKey,
        paidAt,
        idempotencyKey
      }], opts);

      const [tx] = await Transaction.create([{
        userId: req.userId,
        title: `${bill.kind === 'subscription' ? 'Subscription' : 'Bill'}: ${bill.name}`.slice(0, 120),
        amountMinor: bill.amountMinor,
        currency: bill.currency,
        type: 'expense',
        categoryId: bill.categoryId,
        accountId: account._id,
        paymentMethod: account.type === 'credit_card' ? 'credit_card' : 'bank_transfer',
        transactionDate: paidAt,
        description: `Automatic expense recorded for ${bill.name} (due ${dueDateKey})`,
        billId: bill._id,
        billPaymentId: payment._id
      }], opts);

      payment.transactionId = tx._id;
      await payment.save(opts);

      await applyTransactionToAccounts({
        userId: req.userId,
        type: 'expense',
        amountMinor: bill.amountMinor,
        account
      }, 1, session);

      // Advance bill's due date only if paying current or future cycle
      if (dueDateKey === formatDateKey(bill.dueDate)) {
        bill.dueDate = advanceDueDate(bill.dueDate, bill.frequency);
      }
      bill.lastPaidDate = paidAt;
      await bill.save(opts);

      return { bill, payment, transaction: tx };
    });
  } catch (err) {
    if (err.code === 11000) {
      throw new ConflictError('Duplicate bill payment prevented');
    }
    throw err;
  }

  await checkBudgetAlertsForTransaction(
    req.userId,
    outcome.bill.categoryId,
    outcome.transaction.transactionDate,
    outcome.bill.currency
  );

  return sendSuccess(
    res,
    {
      bill: { ...outcome.bill.toObject(), ...computeBillStatus(outcome.bill), dueDateKey: formatDateKey(outcome.bill.dueDate) },
      payment: outcome.payment,
      transaction: outcome.transaction
    },
    'Bill marked as paid and expense transaction recorded',
    201
  );
});

module.exports = {
  listBills,
  getBillHistory,
  createBill,
  updateBill,
  deleteBill,
  payBill
};
