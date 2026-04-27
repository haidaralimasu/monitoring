# Frontend Error Monitoring System

This project silently captures frontend errors, stores them in PostgreSQL, groups repeated errors, and sends a weekly top-3 summary to Slack.

## Tech Stack

- Frontend: React + Vite
- Backend: Node.js + Express
- Database: PostgreSQL + Prisma ORM
- Scheduler: node-cron
- Report Channel: Slack Incoming Webhook

Slack Incoming Webhooks allow apps to post JSON payloads to a Slack channel using a unique webhook URL. Slack's official docs describe this as posting messages from apps into Slack using a generated webhook URL.

## Features Covered

### Frontend

- Catches global JavaScript crashes using `window.addEventListener('error')`
- Catches unhandled async errors using `window.addEventListener('unhandledrejection')`
- Catches React render crashes using `ErrorBoundary`
- Tracks failed wallet connections using `trackWalletConnection()`
- Tracks failed async operations using `trackAsyncOperation()`
- Detects 404 pages using the `NotFound` route
- Sends logs silently using `navigator.sendBeacon()` or `fetch(..., keepalive: true)`

### Backend

- Accepts frontend error logs at:

```http
POST /api/frontend-errors
```

- Saves these fields:
  - error message
  - stack trace
  - page URL
  - browser
  - device
  - operating system
  - user agent
  - source
  - occurrence count
  - first seen / last seen timestamps

### Weekly Report

- Runs automatically every Monday at 09:00 server time
- Pulls errors from the last 7 days
- Groups repeated errors by fingerprint
- Sends only the top 3 errors to Slack

## Project Structure

```text
frontend-error-monitoring/
  backend/
    src/
      controllers/
      jobs/
      middleware/
      routes/
      services/
      server.js
    prisma/schema.prisma
  frontend/
    src/
      components/ErrorBoundary.jsx
      pages/NotFound.jsx
      utils/errorLogger.js
```

## Setup

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env
```

Update `.env`:

```env
PORT=5000
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/frontend_errors?schema=public"
FRONTEND_ORIGIN=http://localhost:5173
SLACK_WEBHOOK_URL=https://hooks.slack.com/services/XXX/YYY/ZZZ
ENABLE_CRON=true
```

Run migration:

```bash
npx prisma migrate dev --name init
```

Start backend:

```bash
npm run dev
```

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

## Slack Setup

1. Create a Slack app.
2. Enable Incoming Webhooks.
3. Add a webhook to your selected channel.
4. Copy the webhook URL into backend `.env` as `SLACK_WEBHOOK_URL`.

## Test Weekly Report Manually

```bash
cd backend
npm run report
```

## Rate Limiting Explanation

The system prevents error spam in two layers:

### 1. Frontend Client-Side Throttling

In `frontend/src/utils/errorLogger.js`, the same error is allowed only 3 times per second from the same browser tab.

This prevents cases like an infinite render loop or broken script sending thousands of requests immediately.

### 2. Backend API Rate Limiting

In `backend/src/middleware/errorLimiter.js`, the backend allows only 20 error-log requests per second per IP.

If a malicious or broken client sends too many logs, the backend rejects extra requests with HTTP 429.

### 3. Database-Level Grouping

The backend creates a fingerprint from:

```text
message + normalized stack trace + page URL + source
```

If the same error occurs again, the backend does not create a new database row. It increments the `occurrence` count and updates `lastSeenAt`.

So if the same error fires 1,000 times, the database stores one grouped row like:

```text
Payment API failed — 1000 occurrences
```

## Data Privacy Explanation

This project intentionally avoids storing sensitive user data.

Stored data:

- error message
- stack trace
- current page URL
- browser/device information
- user agent

Not stored:

- passwords
- wallet private keys
- seed phrases
- access tokens
- cookies
- full request payloads
- card/payment details

For production, URLs should also be sanitized if they contain tokens or private query parameters. Example:

```text
/reset-password?token=secret
```

should be stored as:

```text
/reset-password
```

## Example Slack Weekly Report

```text
🚨 Frontend Error Weekly Report
Period: 2026-04-17 to 2026-04-24
Total occurrences: 86
Showing: Top 3 errors

#1 — 50 occurrences
Message: Wallet connection rejected by user
Page: https://app.example.com/connect-wallet
Browser: Chrome 147 | Device: desktop
Source: wallet_error

#2 — 25 occurrences
Message: Payment API failed
Page: https://app.example.com/checkout
Browser: Safari 18 | Device: mobile
Source: async_error

#3 — 11 occurrences
Message: 404 Page Not Found
Page: https://app.example.com/old-route
Browser: Firefox 126 | Device: desktop
Source: 404
```

## Screenshot Requirement

After running `npm run report`, take a screenshot of the Slack channel message and place it in:

```text
screenshots/slack-weekly-report.png
```

Then include that screenshot in your GitHub submission.

## GitHub Submission Checklist

- Frontend code added
- Backend code added
- PostgreSQL schema added
- Weekly scheduler added
- Slack report integration added
- README contains rate limiting explanation
- README contains data privacy explanation
- Slack screenshot added
