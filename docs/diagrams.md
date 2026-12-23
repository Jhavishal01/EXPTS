# System Diagrams

## 1. System Architecture Diagram

```mermaid
flowchart LR
  Browser["Browser (HTML5 / CSS3 / Vanilla JS / Chart.js / Lucide)"]
  Express["Express.js Server (Helmet, Rate Limit, CSRF, Sanitize)"]
  Auth["JWT HTTP-only Auth & Validators"]
  Services["Domain Services (Ledger, Analytics, CSV, PDF, Bills, Alerts)"]
  Mongo["MongoDB Atlas (Replica Set, ACID Transactions)"]
  Cron["node-cron Daily Reminder Job"]
  SMTP["Optional SMTP (Nodemailer)"]
  Google["Optional Google OAuth"]

  Browser <-->|"REST API + Cookies + X-CSRF-Token"| Express
  Express --> Auth --> Services --> Mongo
  Cron --> Services
  Services -.-> SMTP
  Auth -.-> Google
```

## 2. Database Relationship Diagram (ER)

```mermaid
erDiagram
  USER ||--o{ ACCOUNT : owns
  USER ||--o{ CATEGORY : owns
  USER ||--o{ TRANSACTION : owns
  USER ||--o{ BUDGET : owns
  USER ||--o{ SAVINGS_GOAL : owns
  USER ||--o{ BILL : owns
  USER ||--o{ NOTIFICATION : receives
  USER ||--o{ PASSWORD_RESET_TOKEN : requests

  ACCOUNT ||--o{ TRANSACTION : "source / destination"
  CATEGORY ||--o{ TRANSACTION : classifies
  CATEGORY ||--o{ BUDGET : limits
  ACCOUNT ||--o{ SAVINGS_GOAL : links
  SAVINGS_GOAL ||--o{ GOAL_CONTRIBUTION : tracks
  TRANSACTION ||--o| GOAL_CONTRIBUTION : funds
  ACCOUNT ||--o{ BILL : pays
  CATEGORY ||--o{ BILL : categorizes
  BILL ||--o{ BILL_PAYMENT : records
  TRANSACTION ||--o| BILL_PAYMENT : settles
```

## 3. Use Case Diagram

```mermaid
flowchart LR
  User((Authenticated User))
  Visitor((Public Visitor))

  Visitor --> UC1["View Landing Page"]
  Visitor --> UC2["Register / Login / Reset Password"]

  User --> UC3["Manage Multi-Currency Accounts & Transfers"]
  User --> UC4["CRUD Income, Expense & Transfer Transactions"]
  User --> UC5["Set Monthly Budgets & 50/30/20 Guide"]
  User --> UC6["Track Savings Goals & Contributions"]
  User --> UC7["Manage Recurring Bills & Mark Paid"]
  User --> UC8["View Dashboard & MongoDB Analytics"]
  User --> UC9["Import / Export Safe CSV & PDFKit Reports"]
  User --> UC10["Manage Notifications & Settings"]
```

## 4. Data Flow Diagram (Transaction & Bill Payment Flow)

```mermaid
flowchart TD
  Req["Client Request (Form / Fetch + CSRF Header)"] --> Sec["Helmet + Rate Limit + Sanitize + CSRF Check"]
  Sec --> Auth["Verify HTTP-only JWT Cookie & tokenVersion"]
  Auth --> Val["express-validator Rules"]
  Val --> Tx["MongoDB Transaction (runInTransaction)"]
  Tx --> DB1["Write Transaction / BillPayment / GoalContribution"]
  Tx --> DB2["Atomically Update Account Balance(s) in Minor Units"]
  DB2 --> Alert["Check Budget Thresholds -> Deduplicated Notification"]
  Alert --> Res["Standard JSON Response { success, message, data }"]
```
