# Expense Tracker System

A production-ready full-stack personal finance management web application built as an undergraduate **Computer Science Capstone-II project for IIT Patna**.

---

## 1. Problem Statement

Students and individuals frequently manage finances across cash wallets, bank accounts, digital wallets (UPI), savings accounts, and credit cards. Spreadsheets and simple note-taking apps suffer from floating-point rounding drift, accidental double-counting of transfers and credit card repayments, missing budget alerts, and weak security.

## 2. Objectives

- Provide an accurate multi-account financial ledger storing monetary amounts as **integer minor units** (e.g., paise for INR).
- Maintain strict **multi-user data isolation** with HTTP-only JWT authentication, bcrypt hashing, CSRF protection, Helmet headers, rate limiting, and server-side validation.
- Deliver real-time financial summaries, MongoDB aggregation analytics, monthly budgets, savings goals, recurring bills, CSV import/export, and PDFKit financial reports with **zero hardcoded mock records**.

## 3. Core Features

- **Public Landing Page**: Feature overview, system architecture highlights, benefits, workflow steps, and functional navigation.
- **Authentication & Security**: Registration with confirm-password and strength meter, login/logout, HTTP-only JWT cookies, CSRF double-submit verification, forgot/reset password via SHA-256 hashed TTL tokens, change password with session revocation (`tokenVersion`), optional Google Sign-In when configured.
- **Dashboard Overview**: Live KPIs (Total Balance, Income, Expenses, Net Savings, Savings Rate, Monthly Budget Utilization), 5 Chart.js visualizations, recent transactions, budget progress, upcoming bills, savings goals, and date-range filters (`today`, `this_week`, `this_month`, `last_month`, `last_3_months`, `last_6_months`, `this_year`, `custom`).
- **Transaction Management**: Full CRUD for income, expenses, and transfers; default & custom categories; tags; search; category/account/type/date filters; sorting; pagination; formula-safe CSV export.
- **Multi-Account Management**: Cash, Bank, Savings, Digital Wallet, and Credit Card (liability) accounts; internal transfers without income/expense distortion; credit card repayment handling; safe archival instead of destructive deletion when history exists; full ledger balance recalculation.
- **Budget Management**: Category-wise monthly limits, utilization bars, exceeded warnings, threshold notifications, and customizable informational 50/30/20 budgeting guide.
- **Savings Goals**: Target amounts/dates, contributions recorded as internal transfers (different account) or earmarks (same account), reversal support, required monthly savings, completion notifications.
- **Bills & Subscriptions**: Weekly, monthly, quarterly, and yearly frequencies; overdue/upcoming indicators; atomic idempotent bill payment recording; payment history; scheduled `node-cron` reminders.
- **Advanced Analytics**: Daily, weekly, monthly, and yearly MongoDB aggregation pipelines, income vs expense, category/account spending, 12-month comparison, budget vs actual, previous period percentage deltas.
- **CSV Import & Export**: Multer + `csv-parser` upload with file type/size validation, column mapping, live preview, row validation, duplicate detection, downloadable template, and formula-injection-protected export.
- **Financial PDF Reports**: Downloadable PDFKit statements containing user details, reporting period, KPIs, account balances, category breakdown, budget performance, and transaction ledger.
- **Persistent Notifications**: Read/unread tracking, deduplication via unique `dedupKey`, mark all as read, bill reminder refresh, configurable notification & email preferences.
- **Settings**: Profile, default currency (INR with `₹1,25,000` formatting), timezone, dark/light theme, password change, JSON personal data export, and confirmed permanent account deletion.

## 4. Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | HTML5, CSS3, Vanilla JavaScript ES6+, Fetch API, Chart.js, Lucide Icons, Inter |
| **Backend** | Node.js (>= 18), Express.js, RESTful APIs |
| **Database** | MongoDB Atlas (replica set), Mongoose ODM |
| **Security** | JWT (`jsonwebtoken`), `bcryptjs`, HTTP-only cookies, double-submit CSRF, `helmet`, `express-rate-limit`, `express-validator`, custom NoSQL & XSS sanitization |
| **Processing & Jobs** | `multer`, `csv-parser`, `pdfkit`, `nodemailer`, `node-cron`, `dotenv` |
| **Testing** | Jest, Supertest, `mongodb-memory-server` (`MongoMemoryReplSet`) |

## 5. Folder Structure

```text
smart-expense-tracker/
├── public/                 # Static HTML pages, CSS, Vanilla JS, components, SVG assets
│   ├── css/
│   ├── js/
│   ├── components/
│   └── assets/
├── backend/src/
│   ├── config/             # Environment, MongoDB connection & transactions, logger
│   ├── models/             # 11 validated Mongoose schemas
│   ├── controllers/        # 14 REST API controllers
│   ├── routes/             # 15 Express route modules
│   ├── middleware/         # Auth, CSRF, rate limiter, sanitize, validate, upload, errors
│   ├── services/           # Ledger, analytics, CSV, PDF, bills, notifications, email, dates
│   ├── validators/         # express-validator request rules
│   ├── jobs/               # node-cron reminder scheduler
│   └── utils/              # Money math, tokens, password, csvSafe, escape, responses
├── tests/                  # Isolated Jest + Supertest integration suite
├── docs/                   # Diagrams, schema, API spec, viva prep, deployment, test results
├── server.js               # Bootstrap and graceful shutdown
├── Dockerfile
├── render.yaml
├── .env.example
└── package.json
```

## 6. Installation & Local Setup

```bash
git clone <your-repo-url>
cd smart-expense-tracker
npm install
cp .env.example .env
```

Configure the required values inside `.env`:
- `MONGODB_URI`: MongoDB Atlas connection string (replica set required for ACID multi-document transactions).
- `JWT_SECRET`: Generate a strong secret with:
  ```bash
  node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
  ```

Start the server:
```bash
npm start
# or for development auto-reload
npm run dev
```

Visit `http://localhost:5000`.

### Optional Integrations

- **Email (SMTP)**: Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` to enable password reset emails and email alerts. Without these credentials, the app runs normally and clearly reports email integration as disabled.
- **Google Sign-In**: Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. When unset, the Google button stays hidden and local auth continues normally.

## 7. Running Automated Tests

Tests use an isolated in-memory MongoDB replica set (`MongoMemoryReplSet`) and never touch production data:

```bash
npm test
npm run test:coverage
```

## 8. Additional Documentation

- [System Architecture & Diagrams](docs/diagrams.md)
- [MongoDB Database Schema](docs/database-schema.md)
- [REST API Specification](docs/api-spec.md)
- [Deployment Guide (Render / Cloud Run + Atlas)](docs/deployment.md)
- [Test Results](docs/test-results.md)
- [Capstone Viva Preparation](docs/viva-prep.md)
- [Architecture Overview](docs/architecture.md)

## 9. Known Limitations

- **Multi-Currency Conversion**: Accounts in different currencies are intentionally NOT aggregated into a single combined figure without live verified FX rates.
- **Standalone MongoDB**: While a fallback allows basic testing on standalone MongoDB, MongoDB Atlas (or a local replica set) is required for ACID multi-document financial transactions.
- **Serverless Cold Starts / Cron**: On multi-instance Cloud Run or Render free-tier deployments, disable in-process cron (`ENABLE_CRON_JOBS=false`) and trigger reminder checks via an external scheduler if guaranteed 24/7 execution is required.
