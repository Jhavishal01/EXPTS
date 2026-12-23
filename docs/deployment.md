# Deployment Guide

## 1. MongoDB Atlas Setup (Required)
1. Create a free M0 (or higher) cluster on MongoDB Atlas (replica set is enabled automatically, which supports ACID multi-document transactions).
2. Under **Database Access**, create a dedicated database user with read/write privileges for your database.
3. Under **Network Access**, allow your hosting provider's outbound IPs (or restrict appropriately).
4. Copy the connection string (`mongodb+srv://<user>:<password>@<cluster>/<dbname>?retryWrites=true&w=majority`).

## 2. Deploy on Render (Blueprint Included)
1. Push the repository to GitHub (ensure `.env` is NOT committed).
2. In Render, click **New → Blueprint** and select the repo (`render.yaml` is pre-configured).
3. Configure secret environment variables:
   - `MONGODB_URI`
   - `APP_URL` (your deployed `https://...onrender.com` URL)
   - Optional: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
   - Optional: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
4. `NODE_ENV=production` and `COOKIE_SECURE=true` are automatically enabled for HTTPS cookie security.
5. Render monitors `/api/health` for uptime checks.

## 3. Deploy on Google Cloud Run
```bash
gcloud builds submit --tag gcr.io/<PROJECT_ID>/expense-tracker-system
gcloud run deploy expense-tracker-system \
  --image gcr.io/<PROJECT_ID>/expense-tracker-system \
  --platform managed \
  --region asia-south1 \
  --allow-unauthenticated \
  --set-env-vars="NODE_ENV=production,COOKIE_SECURE=true,APP_TIMEZONE=Asia/Kolkata,ENABLE_CRON_JOBS=false" \
  --set-secrets="MONGODB_URI=MONGODB_URI:latest,JWT_SECRET=JWT_SECRET:latest"
```

## 4. Background Job Strategy in Production
- Single always-on container: keep `ENABLE_CRON_JOBS=true`.
- Multi-instance or scale-to-zero platforms (Cloud Run / free-tier sleep): set `ENABLE_CRON_JOBS=false` to avoid duplicate runs, and optionally trigger reminder scans on demand via the authenticated `POST /api/notifications/refresh-reminders` endpoint or a dedicated worker instance.

## 5. HTTPS & Security Checklist
- Always terminate HTTPS in production and keep `COOKIE_SECURE=true`.
- Rotate `JWT_SECRET` (minimum 32 random bytes) if ever exposed.
- Keep `MONGODB_URI`, SMTP credentials, and OAuth secrets inside platform secret managers.
