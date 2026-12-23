# Capstone-II Viva Preparation Notes

## Likely Technical Questions & Answers

### 1. Why store money as integer minor units instead of floating-point numbers?
IEEE-754 binary floats cannot represent decimals like `0.1` or `0.2` exactly (`0.1 + 0.2 === 0.30000000000000004`). Storing paise as safe integers (`10`, `20`, `125050`) guarantees exact arithmetic across ledgers, transfers, budgets, and reports. `utils/money.js` parses input strings before converting to minor units.

### 2. How do you prevent transfers and credit card repayments from distorting income/expenses?
Transactions have three types: `income`, `expense`, and `transfer`. Aggregations for income, expenses, budgets, and savings rate filter strictly on `{ type: { $in: ['income', 'expense'] } }`. When paying a credit card from a bank account, a `transfer` reduces bank cash and reduces the card's liability balance (`currentBalanceMinor` represents amount owed for `credit_card` accounts).

### 3. How does authentication work securely without `localStorage`?
Upon login or registration, the backend signs a JWT containing `sub` (user ID) and `tv` (`tokenVersion`) and sets it in an `HttpOnly`, `SameSite=Lax`, `Secure` (in production) cookie named `ets_token`. Client JavaScript cannot read the JWT, neutralizing token theft via XSS. State-changing requests are additionally guarded by a double-submit CSRF cookie (`ets_csrf`) verified with `crypto.timingSafeEqual` against the `X-CSRF-Token` header.

### 4. How do you revoke sessions on password change or reset?
Each `User` has a `tokenVersion` integer. Changing or resetting a password increments `tokenVersion`, instantly invalidating all previously issued JWT cookies when `requireAuth` checks `decoded.tv !== user.tokenVersion`.

### 5. How do you guarantee duplicate bill payments cannot occur?
`BillPayment` defines a unique compound index `{ billId: 1, dueDateKey: 1 }` and a partial unique index `{ userId: 1, idempotencyKey: 1 }`. Inside a MongoDB ACID transaction, the payment record is created first before logging the expense transaction or updating balances, so concurrent or retried requests fail with `409 Conflict`.

### 6. How are CSV exports protected from spreadsheet formula injection?
`utils/csvSafe.js` checks every cell value: any string starting with `=`, `+`, `-`, `@`, tab, or carriage return is prefixed with a single quote (`'`) before RFC 4180 quoting so Excel/Sheets treat it strictly as text.

### 7. Why is multi-currency aggregation avoided?
Adding INR directly to USD without a verified live exchange rate produces meaningless totals. Therefore `analyticsService` and `accountController` group balances and compute metrics per currency and clearly notify the user when accounts span multiple currencies.

### 8. How are automated tests isolated from production?
`tests/setup.js` launches an ephemeral `MongoMemoryReplSet` (single-node replica set with WiredTiger) so real MongoDB ACID transactions execute during Jest + Supertest tests without touching MongoDB Atlas.
