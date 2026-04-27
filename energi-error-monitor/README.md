# Frontend Error Monitoring System

A zero-cost frontend error monitoring system that silently catches JavaScript errors on the client, stores them in MongoDB, and sends a clean weekly summary to Slack — built with the MERN stack and TypeScript.

---
## How to Run

### Prerequisites

- Node.js 18+
- MongoDB running locally or a MongoDB Atlas connection string
- A Slack Incoming Webhook URL ([Create one here](https://api.slack.com/messaging/webhooks))

### 1. Backend Setup

```bash
cd backend
npm install
cp .env.example .env
```

Edit `.env` with your values:

```env
PORT=4000
MONGODB_URI=mongodb://localhost:27017/error-monitor
SLACK_WEBHOOK_URL=https://hooks.slack.com/services/T.../B.../xxx
RATE_LIMIT_MAX=100
DEDUP_WINDOW_SECONDS=60
CRON_SCHEDULE=0 9 * * 1
```

Start the backend:

```bash
npm run dev
```

The server starts at `http://localhost:4000`.

### 2. Frontend Setup

```bash
cd frontend
npm install
cp .env.example .env
```

Edit `frontend/.env` with your backend URL:

```env
VITE_API_BASE_URL=http://localhost:4000
```

All API routes (`/api/errors`, `/api/health`, etc.) are automatically constructed from this single base URL inside `src/config.ts`. You only need to change one value when deploying to production.

Start the frontend:

```bash
npm run dev
```

The frontend starts at `http://localhost:3000`.

> **Note:** Vite requires environment variables to be prefixed with `VITE_`. They are embedded at build time via `import.meta.env` and are not secret — never store tokens or passwords here.

### 3. Seed Test Data and Trigger Report

```bash
cd backend
npm run seed                                              # Inserts 150 fake errors
curl -X POST http://localhost:4000/api/report/trigger      # Sends weekly report to Slack
```

---

## Part 1 — Error Catcher (What Errors Are Caught)

| Error Type                        | Detection Method                                    | `type` Field           |
|-----------------------------------|-----------------------------------------------------|------------------------|
| JS crash (e.g., `undefined.map`) | `window.addEventListener('error', ...)`             | `runtime`              |
| Unhandled async/promise failure   | `window.addEventListener('unhandledrejection', ...)` | `unhandled-rejection`  |
| Failed API call (500, 502, etc.)  | Patched `window.fetch` — checks `response.ok`       | `network`              |
| 404 / broken page                | Patched `window.fetch` — checks 404 status           | `404`                  |
| Wallet connection failure         | Manual `reportWalletError(err)` call                 | `wallet`               |
| Any caught async error            | Manual `reportError(err)` call                       | `async`                |
| React render crash                | `ErrorBoundary.componentDidCatch()`                  | `runtime`              |

All errors are sent silently using `navigator.sendBeacon()` (with `fetch` keepalive as fallback). The user never sees any error UI unless you choose to show one via the ErrorBoundary fallback prop.

### Each Saved Error Contains

| Field          | Description                                |
|----------------|--------------------------------------------|
| `message`      | The error message                          |
| `stack`        | Full stack trace                           |
| `url`          | Page URL where the error occurred          |
| `timestamp`    | When the error happened                    |
| `type`         | Error category (runtime, wallet, 404, etc) |
| `fingerprint`  | SHA-256 hash for deduplication             |
| `ip`           | Client IP (for rate limiting)              |
| `metadata.browser`   | Browser name and version (e.g., Chrome 125)  |
| `metadata.os`        | Operating system (e.g., Windows 11)          |
| `metadata.device`    | Device type (desktop, mobile, tablet)        |
| `metadata.screenResolution` | Screen size (e.g., 1920x1080)        |
| `metadata.language`  | Browser language (e.g., en-US)               |

---

## Part 2 — Weekly Report Generator

A `node-cron` job runs automatically every Monday at 9:00 AM (configurable via `CRON_SCHEDULE` in `.env`).

The job performs a MongoDB aggregation pipeline that:

1. Filters errors to the last 7 days
2. Groups by fingerprint — repeated errors are counted, not duplicated
3. Sorts by count descending
4. Collects browser, OS, and device breakdowns for each error
5. Returns the top 3 most frequent errors with full metadata

---

## Part 3 — Slack Weekly Report

The report is posted to Slack using Block Kit formatting and includes:

**Summary Section:**
- Period covered (date range)
- Total error count and unique error count
- Breakdown by error type (e.g., `runtime: 45 | network: 30 | wallet: 12`)

**For Each Top 3 Error:**
- Error message and type
- Occurrence count
- First seen and last seen timestamps
- Top browsers with counts (e.g., `Chrome 125: 40, Firefox 128: 10`)
- Top operating systems with counts
- Device type breakdown
- Affected page URLs
- Sample stack trace
- Error fingerprint

To test the Slack report immediately:

```bash
curl -X POST http://localhost:4000/api/report/trigger
```

---

## Rate Limiting — How 1,000 Errors Become 1 Database Entry

If the same error fires 1,000 times in 1 second, the system does NOT create 1,000 database entries. This is prevented by three independent layers:

### Layer 1 — Client-Side Deduplication (Browser)

**File:** `frontend/src/utils/errorReporter.ts`

Every error is hashed into a fingerprint based on `message + url + type`. The browser keeps an in-memory map of recent fingerprints. If the same error fires again within 5 seconds (configurable), it is silently dropped before ever hitting the network.

A render-loop error that fires 1,000 times/second produces only 1 network request every 5 seconds.

### Layer 2 — IP-Based Rate Limiting (Backend)

**File:** `backend/src/middleware/rateLimiter.ts`

The `POST /api/errors` endpoint uses `express-rate-limit`:

- 100 requests per 15-minute window per IP (configurable via `RATE_LIMIT_MAX`)
- Exceeding the limit returns `429 Too Many Requests`
- Uses standard `RateLimit-*` response headers

This prevents any single client from overwhelming the server, even if client-side dedup is bypassed.

### Layer 3 — Server-Side Fingerprint Deduplication (Backend)

**File:** `backend/src/services/dedup.ts`

Even if a request passes the IP rate limit, the backend checks its own in-memory dedup cache:

- Same fingerprint (SHA-256 of `message + url + type`) is ignored for 60 seconds (configurable via `DEDUP_WINDOW_SECONDS`)
- The response is still `200 OK` so the frontend doesn't retry
- The cache is automatically pruned every 5 minutes to prevent memory leaks

### Result

| Step | What Happens | Errors Remaining |
|------|-------------|-----------------|
| Error fires 1,000 times | Browser catches all 1,000 | 1,000 |
| Layer 1: Client dedup | Drops 999 duplicates within 5s window | 1 |
| Layer 2: IP rate limit | Allows it (within 100/15min budget) | 1 |
| Layer 3: Server dedup | Accepts it (first occurrence of fingerprint) | 1 |
| **Database write** | **1 entry saved** | **1** |

For the next 60 seconds, any repeat of that same fingerprint from any IP is silently discarded at Layer 3.

---

## API Endpoints

| Method | Path                  | Description                              |
|--------|-----------------------|------------------------------------------|
| `POST` | `/api/errors`         | Ingest a frontend error (rate-limited)   |
| `GET`  | `/api/errors`         | List recent errors (`?page=1&limit=20`)  |
| `GET`  | `/api/errors/stats`   | Error counts (24h, 7d, total)            |
| `POST` | `/api/report/trigger` | Manually trigger the weekly Slack report |
| `GET`  | `/api/health`         | Health check                             |

---

## Frontend Integration

### Option A — React (Hook + ErrorBoundary)

```tsx
import { ErrorBoundary } from './components/ErrorBoundary';
import { useErrorMonitor } from './hooks/useErrorMonitor';

// Wrap your app root
<ErrorBoundary config={{ endpoint: '/api/errors' }}>
  <App />
</ErrorBoundary>

// Inside any component
function MyComponent() {
  const { reportError, reportWalletError } = useErrorMonitor({
    endpoint: '/api/errors',
  });

  const connectWallet = async () => {
    try {
      await window.ethereum.request({ method: 'eth_requestAccounts' });
    } catch (err) {
      reportWalletError(err); // Silently reports to backend
    }
  };
}
```

### Option B — Standalone Snippet (Any Website)

```html
<script>
  window.__ERROR_MONITOR_CONFIG__ = {
    endpoint: 'https://your-api.com/api/errors',
  };
</script>
<script src="/path/to/error-monitor.js"></script>
```

Manual reporting from vanilla JS:

```javascript
window.__ERROR_MONITOR__.reportWalletError(error);
window.__ERROR_MONITOR__.reportError('Custom message', 'async');
```

---

## Data Privacy

**What is collected:** Error message, stack trace, page URL, browser/OS/device (parsed from User-Agent), screen resolution, and language. IP address is stored for rate limiting only.

**What is NOT collected:** No cookies, tokens, authentication data, form inputs, localStorage, or personally identifiable information.

**Data retention:** Errors are automatically deleted after 90 days via a MongoDB TTL index.

**All data stays on your infrastructure** — no third-party analytics services are involved.

---

## Screenshot

![Screenshot 1](screenshot/Screenshot-1.png)
![Screenshot 2](screenshot/Screenshot-2.png)
![Screenshot 3](screenshot/Screenshot-3.png)
![Screenshot 4](screenshot/Screenshot-4.png)

---