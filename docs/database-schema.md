# MongoDB Database Schema Design

All collections include `createdAt` and `updatedAt` timestamps and scope user-owned records via `userId` (`ObjectId` referencing `User`). Monetary amounts are stored as safe integers in minor units (e.g., paise for INR).

## Collections

### 1. `users`
- `name` (String, required, 2–80 chars)
- `email` (String, required, unique, lowercase)
- `passwordHash` (String, `select: false`, bcrypt 12 rounds)
- `authProvider` (`local` | `google`)
- `googleId` (String, sparse index)
- `currency` (`INR` | `USD` | `EUR` | `GBP`, default `INR`)
- `timezone` (String, default `Asia/Kolkata`)
- `theme` (`dark` | `light`, default `dark`)
- `notificationPreferences` (Subdocument: toggles + `budgetThresholdPercent`, `billReminderDaysBefore`)
- `budgetGuide` (Subdocument: `enabled`, `needsPercent`, `wantsPercent`, `savingsPercent`)
- `tokenVersion` (Number, incremented on password change/reset to revoke old JWT cookies)
- `lastLoginAt` (Date)

### 2. `accounts`
- `userId` (ObjectId, indexed)
- `name` (String, unique per user among non-archived accounts)
- `type` (`cash` | `bank` | `savings` | `digital_wallet` | `credit_card`)
- `openingBalanceMinor` (Safe Integer)
- `currentBalanceMinor` (Safe Integer — liability owed when `type === 'credit_card'`)
- `currency` (`INR` | `USD` | `EUR` | `GBP`)
- `description`, `icon`, `color`
- `isArchived` (Boolean), `archivedAt` (Date)

### 3. `categories`
- `userId` (ObjectId)
- `name` (String, unique per `{ userId, type, name }`)
- `type` (`expense` | `income`)
- `color`, `icon`
- `bucket` (`needs` | `wants` | `savings` — used by 50/30/20 guide)
- `isDefault` (Boolean)

### 4. `transactions`
- `userId` (ObjectId)
- `title` (String, max 120)
- `amountMinor` (Safe Integer, `>= 1`)
- `currency` (String)
- `type` (`income` | `expense` | `transfer`)
- `categoryId` (ObjectId ref `Category`, null for transfers)
- `accountId` (ObjectId ref `Account`)
- `destinationAccountId` (ObjectId ref `Account`, used for transfers)
- `paymentMethod` (`cash` | `upi` | `bank_transfer` | `debit_card` | `credit_card` | `wallet` | `net_banking` | `cheque` | `other`)
- `transactionDate` (Date, indexed)
- `description` (String, max 500)
- `tags` (`[String]`, max 10)
- `billId`, `billPaymentId`, `goalId` (optional linkages)
- `importHash` (String, sparse index for CSV duplicate detection)
- Compound indexes: `{ userId, transactionDate: -1 }`, `{ userId, type, transactionDate: -1 }`, `{ userId, categoryId, transactionDate: -1 }`, `{ userId, accountId, transactionDate: -1 }`

### 5. `budgets`
- `userId`, `categoryId`, `month` (1–12), `year` (2000–2100), `limitMinor`, `currency`, `alertThresholdPercent` (10–100), `notes`
- Unique index: `{ userId, categoryId, year, month, currency }`

### 6. `savingsgoals`
- `userId`, `name`, `targetAmountMinor`, `currentAmountMinor`, `currency`, `targetDate`, `description`, `linkedAccountId`, `color`, `status` (`active` | `completed`), `completedAt`

### 7. `goalcontributions`
- `userId`, `goalId`, `sourceAccountId`, `destinationAccountId`, `mode` (`transfer` | `earmark`), `transferTransactionId`, `amountMinor`, `currency`, `contributedAt`, `note`

### 8. `bills`
- `userId`, `name`, `kind` (`bill` | `subscription`), `amountMinor`, `currency`, `frequency` (`weekly` | `monthly` | `quarterly` | `yearly`), `dueDate`, `lastPaidDate`, `accountId`, `categoryId`, `reminderDaysBefore`, `notes`, `isActive`

### 9. `billpayments`
- `userId`, `billId`, `transactionId`, `accountId`, `amountMinor`, `currency`, `dueDateKey` (`YYYY-MM-DD`), `paidAt`, `idempotencyKey`
- Unique indexes: `{ billId, dueDateKey }` and partial `{ userId, idempotencyKey }`

### 10. `notifications`
- `userId`, `type` (`budget_warning` | `budget_exceeded` | `bill_upcoming` | `bill_overdue` | `goal_completed` | `security` | `system`), `title`, `message`, `severity`, `isRead`, `readAt`, `linkUrl`, `dedupKey`
- Partial unique index: `{ userId, dedupKey }`

### 11. `passwordresettokens`
- `userId`, `tokenHash` (SHA-256 unique), `expiresAt` (TTL index `{ expires: 0 }`), `used`, `usedAt`
