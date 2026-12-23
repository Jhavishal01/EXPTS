# REST API Endpoint Specification

All endpoints return JSON following the envelope:
```json
{
  "success": true,
  "message": "Success",
  "data": {}
}
```
State-changing requests (`POST`, `PATCH`, `DELETE`) require the `X-CSRF-Token` header matching the `ets_csrf` cookie issued by `GET /api/auth/csrf` (or any safe `GET` request). Protected endpoints require the HTTP-only `ets_token` JWT cookie.

## Health
- `GET /api/health` — Database connection status & optional integration flags.

## Authentication (`/api/auth`)
- `GET /api/auth/csrf` — Issues/returns CSRF token.
- `GET /api/auth/config` — Returns `{ googleEnabled, googleClientId, emailEnabled }`.
- `POST /api/auth/register` — `{ name, email, password, confirmPassword }` → `201 Created`, sets `ets_token`.
- `POST /api/auth/login` — `{ email, password }` → `200 OK`, sets `ets_token`.
- `POST /api/auth/google` — `{ credential }` → `200 OK` (when Google OAuth configured; otherwise `503`).
- `POST /api/auth/logout` — Clears `ets_token` cookie.
- `GET /api/auth/me` — Returns current authenticated user profile.
- `POST /api/auth/forgot-password` — `{ email }` → creates hashed TTL token & sends email if SMTP configured.
- `POST /api/auth/reset-password` — `{ token, password, confirmPassword }` → updates password & revokes prior sessions.
- `POST /api/auth/change-password` — `{ currentPassword, newPassword, confirmPassword }`.

## Users (`/api/users`)
- `GET /api/users/profile`
- `PATCH /api/users/profile` — `{ name, timezone }`.

## Dashboard (`/api/dashboard`)
- `GET /api/dashboard?range=this_month&startDate=&endDate=&currency=INR`
  - Supported `range`: `today`, `this_week`, `this_month`, `last_month`, `last_3_months`, `last_6_months`, `this_year`, `custom`.

## Accounts (`/api/accounts`)
- `GET /api/accounts?includeArchived=false`
- `GET /api/accounts/:id`
- `POST /api/accounts` — `{ name, type, openingBalance, currency, description, icon, color }`
- `PATCH /api/accounts/:id`
- `POST /api/accounts/transfer` — `{ fromAccountId, toAccountId, amount, transactionDate, title }`
- `POST /api/accounts/:id/recalculate` — Recalculates `currentBalanceMinor` from ledger history.
- `DELETE /api/accounts/:id` — Returns `409 Conflict` if transactions, bills, or goals reference this account.

## Categories (`/api/categories`)
- `GET /api/categories?type=expense|income`
- `POST /api/categories` — `{ name, type, color, icon, bucket }`
- `PATCH /api/categories/:id`
- `DELETE /api/categories/:id`

## Transactions (`/api/transactions`)
- `GET /api/transactions?page=1&limit=20&search=&type=&categoryId=&accountId=&startDate=&endDate=&sortBy=date|amount&sortOrder=asc|desc`
- `GET /api/transactions/export` — Downloads formula-safe CSV matching active filters.
- `GET /api/transactions/:id`
- `POST /api/transactions` — `{ title, amount, type, categoryId, accountId, destinationAccountId, paymentMethod, transactionDate, description, tags }`
- `PATCH /api/transactions/:id`
- `DELETE /api/transactions/:id`

## Budgets (`/api/budgets`)
- `GET /api/budgets?year=2026&month=12&currency=INR`
- `POST /api/budgets` — `{ categoryId, year, month, limit, currency, alertThresholdPercent, notes }`
- `PATCH /api/budgets/guide` — `{ enabled, needsPercent, wantsPercent, savingsPercent }` (must sum to 100)
- `PATCH /api/budgets/:id`
- `DELETE /api/budgets/:id`

## Savings Goals (`/api/goals`)
- `GET /api/goals`
- `GET /api/goals/:id` — Returns goal + contribution history.
- `POST /api/goals` — `{ name, targetAmount, targetDate, linkedAccountId, description, color }`
- `PATCH /api/goals/:id`
- `POST /api/goals/:id/contributions` — `{ amount, sourceAccountId, contributedAt, note }`
- `DELETE /api/goals/:id/contributions/:contributionId`
- `DELETE /api/goals/:id`

## Bills & Subscriptions (`/api/bills`)
- `GET /api/bills`
- `GET /api/bills/:id/history`
- `POST /api/bills` — `{ name, kind, amount, frequency, dueDate, accountId, categoryId, reminderDaysBefore, notes }`
- `PATCH /api/bills/:id`
- `POST /api/bills/:id/pay` — Optional `Idempotency-Key` header & `{ dueDateKey, paidAt }` → `201 Created` or `409 Conflict` if duplicate.
- `DELETE /api/bills/:id`

## Analytics (`/api/analytics`)
- `GET /api/analytics?range=this_month&granularity=day|week|month|year&startDate=&endDate=&currency=INR`

## Reports (`/api/reports`)
- `GET /api/reports/summary?range=...&currency=INR`
- `GET /api/reports/pdf?range=...&currency=INR` — Streams PDFKit financial statement.

## CSV Import (`/api/import`)
- `GET /api/import/template` — Downloads starter CSV template.
- `POST /api/import/preview` — `multipart/form-data` (`file`, optional `mapping`, `defaultAccountId`).
- `POST /api/import/confirm` — `multipart/form-data` (`file`, optional `mapping`, `defaultAccountId`).

## Notifications (`/api/notifications`)
- `GET /api/notifications?unreadOnly=false`
- `POST /api/notifications/mark-all-read`
- `POST /api/notifications/refresh-reminders`
- `PATCH /api/notifications/:id/read`
- `DELETE /api/notifications/:id`

## Settings (`/api/settings`)
- `GET /api/settings`
- `PATCH /api/settings`
- `GET /api/settings/export-data` — Full JSON export.
- `DELETE /api/settings/account` — `{ confirmation: "DELETE" }`.
