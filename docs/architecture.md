# System Architecture Overview

## Layered Architecture

The **Expense Tracker System** follows a modular, layered Express architecture served alongside a multi-page Vanilla JS frontend:

1. **Presentation Layer (`public/`)**: Static HTML5 pages styled with CSS custom properties (`styles.css`, `landing.css`, `auth.css`) and ES6+ Vanilla JS modules (`api.js`, `layout.js`, page controllers). Chart.js renders interactive visualizations and Lucide provides crisp icons.
2. **Security & Transport Middleware (`backend/src/middleware/`)**:
   - `helmet` sets strict CSP and security headers.
   - `cookie-parser` parses HTTP-only JWT (`ets_token`) and double-submit CSRF (`ets_csrf`) cookies.
   - `sanitize.js` strips MongoDB operators (`$`, `.`) and prototype pollution keys.
   - `rateLimiter.js` throttles API, authentication, password reset, and file upload routes.
   - `csrf.js` enforces constant-time CSRF header matching on all mutating `/api/*` requests.
   - `auth.js` verifies JWT signature, expiration, and `tokenVersion` revocation.
3. **Routing & Validation (`routes/`, `validators/`)**: Explicit Express routers backed by `express-validator` schemas reject malformed requests before business logic runs.
4. **Controller & Service Layer (`controllers/`, `services/`)**:
   - Controllers orchestrate HTTP I/O using consistent `{ success, message, data, meta }` envelopes.
   - `ledgerService.js` enforces integer minor-unit accounting and credit card liability polarity.
   - `analyticsService.js` runs MongoDB aggregation pipelines scoped to `userId`.
   - `csvService.js` validates CSV imports, prevents duplicates via SHA-256 `importHash`, and neutralizes formula injection on export.
   - `pdfService.js` builds downloadable PDFKit financial statements.
   - `notificationService.js` and `billService.js` create deduplicated alerts and optional Nodemailer emails.
5. **Persistence Layer (`models/`, `config/db.js`)**: Eleven Mongoose schemas with strict validation, ObjectId references, compound indexes, TTL expiration for reset tokens, and replica-set ACID transactions via `runInTransaction`.
6. **Scheduled Jobs (`jobs/reminderJob.js`)**: `node-cron` runs a daily bill reminder scan in the configured timezone (`Asia/Kolkata` by default).

## Key Financial Consistency Decisions

- **Minor Units**: `₹1,250.50` is stored as integer `125050` paise using string parsing (`toMinorUnits`) to prevent IEEE-754 float drift (`0.1 + 0.2 !== 0.3`).
- **Transfers**: Internal transfers deduct from source and credit destination without affecting income or expense totals.
- **Credit Card Liabilities**: Card expenses *increase* liability; repayments via transfer from a bank account *decrease* both bank cash and card liability without double-counting expenses.
- **Savings Goal Contributions**: Cross-account contributions create a linked internal transfer transaction; same-account contributions are recorded as earmarks.
- **Bill Payment Idempotency**: `BillPayment` enforces a unique compound index `{ billId, dueDateKey }` and optional `{ userId, idempotencyKey }` so repeated requests return `409 Conflict` instead of duplicate charges.
