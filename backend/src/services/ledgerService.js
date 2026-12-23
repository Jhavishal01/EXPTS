const Account = require('../models/Account');
const Transaction = require('../models/Transaction');
const { BadRequestError } = require('../utils/errors');

/**
 * Compute the signed delta applied to an account's stored currentBalanceMinor.
 *
 * Asset accounts (cash, bank, savings, digital_wallet):
 *   currentBalanceMinor = available funds
 *   - income / incoming transfer: +amount
 *   - expense / outgoing transfer: -amount
 *
 * Liability accounts (credit_card):
 *   currentBalanceMinor = amount owed (liability)
 *   - expense (charge on card): +amount
 *   - income (refund/cashback to card): -amount
 *   - incoming transfer (repayment from bank -> card): -amount
 *   - outgoing transfer (cash advance from card -> bank): +amount
 */
function balanceDeltaForDirection(accountType, direction, amountMinor) {
  const isLiability = accountType === 'credit_card';
  if (direction === 'in') {
    return isLiability ? -amountMinor : amountMinor;
  }
  if (direction === 'out') {
    return isLiability ? amountMinor : -amountMinor;
  }
  throw new Error(`Invalid ledger direction: ${direction}`);
}

async function applyBalanceDelta(accountId, userId, deltaMinor, session = null) {
  if (!deltaMinor) return null;
  const opts = { new: true };
  if (session) opts.session = session;
  return Account.findOneAndUpdate(
    { _id: accountId, userId },
    { $inc: { currentBalanceMinor: deltaMinor } },
    opts
  );
}

/**
 * Apply or reverse a transaction's effect on its account(s).
 * factor = 1 to apply, factor = -1 to reverse.
 */
async function applyTransactionToAccounts({ userId, type, amountMinor, account, destinationAccount = null }, factor = 1, session = null) {
  if (type === 'income') {
    const delta = balanceDeltaForDirection(account.type, 'in', amountMinor) * factor;
    await applyBalanceDelta(account._id, userId, delta, session);
    return;
  }

  if (type === 'expense') {
    const delta = balanceDeltaForDirection(account.type, 'out', amountMinor) * factor;
    await applyBalanceDelta(account._id, userId, delta, session);
    return;
  }

  if (type === 'transfer') {
    if (!destinationAccount) {
      throw new BadRequestError('Destination account is required for transfer transactions');
    }
    const sourceDelta = balanceDeltaForDirection(account.type, 'out', amountMinor) * factor;
    const destDelta = balanceDeltaForDirection(destinationAccount.type, 'in', amountMinor) * factor;
    await applyBalanceDelta(account._id, userId, sourceDelta, session);
    await applyBalanceDelta(destinationAccount._id, userId, destDelta, session);
    return;
  }

  throw new BadRequestError(`Unsupported transaction type: ${type}`);
}

/**
 * Recalculate an account's exact balance from openingBalanceMinor + full transaction ledger.
 * Useful for auditing and consistency verification.
 */
async function recalculateAccountBalance(accountId, userId, session = null) {
  const queryOpts = session ? { session } : {};
  const account = await Account.findOne({ _id: accountId, userId }, null, queryOpts);
  if (!account) return null;

  const txns = await Transaction.find({
    userId,
    $or: [{ accountId: account._id }, { destinationAccountId: account._id }]
  }, 'type amountMinor accountId destinationAccountId', queryOpts).lean();

  let balance = account.openingBalanceMinor;

  for (const tx of txns) {
    const isSource = String(tx.accountId) === String(account._id);
    const isDest = tx.destinationAccountId && String(tx.destinationAccountId) === String(account._id);

    if (tx.type === 'income' && isSource) {
      balance += balanceDeltaForDirection(account.type, 'in', tx.amountMinor);
    } else if (tx.type === 'expense' && isSource) {
      balance += balanceDeltaForDirection(account.type, 'out', tx.amountMinor);
    } else if (tx.type === 'transfer') {
      if (isSource) {
        balance += balanceDeltaForDirection(account.type, 'out', tx.amountMinor);
      }
      if (isDest) {
        balance += balanceDeltaForDirection(account.type, 'in', tx.amountMinor);
      }
    }
  }

  account.currentBalanceMinor = balance;
  await account.save(queryOpts);
  return account;
}

module.exports = {
  balanceDeltaForDirection,
  applyBalanceDelta,
  applyTransactionToAccounts,
  recalculateAccountBalance
};
