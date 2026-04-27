const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';
const localBuckets = new Map();

function getClientFingerprint(payload) {
  return [payload.message, payload.source, payload.pageUrl].join('|');
}

function shouldSend(payload) {
  const key = getClientFingerprint(payload);
  const now = Date.now();
  const bucket = localBuckets.get(key) || { count: 0, resetAt: now + 1000 };

  if (now > bucket.resetAt) {
    localBuckets.set(key, { count: 1, resetAt: now + 1000 });
    return true;
  }

  bucket.count += 1;
  localBuckets.set(key, bucket);
  return bucket.count <= 3; // client-side safety: max 3 same errors/second
}

export function logFrontendError(error, extra = {}) {
  try {
    const payload = {
      message: error?.message || String(error || 'Unknown error'),
      stackTrace: error?.stack || extra.stackTrace || null,
      pageUrl: window.location.href,
      source: extra.source || 'unknown',
      userAgent: navigator.userAgent,
      timestamp: new Date().toISOString(),
    };

    if (!shouldSend(payload)) return;

    const body = JSON.stringify(payload);

    // sendBeacon is silent and does not block the page.
    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: 'application/json' });
      navigator.sendBeacon(`${API_BASE_URL}/frontend-errors`, blob);
      return;
    }

    fetch(`${API_BASE_URL}/frontend-errors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch (_) {
    // Never break user experience because error logging failed.
  }
}

export function setupGlobalErrorHandlers() {
  window.addEventListener('error', (event) => {
    logFrontendError(event.error || new Error(event.message), { source: 'js_error' });
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason instanceof Error ? event.reason : new Error(JSON.stringify(event.reason));
    logFrontendError(reason, { source: 'unhandled_rejection' });
  });
}

export async function trackAsyncOperation(operation, source = 'async_error') {
  try {
    return await operation();
  } catch (error) {
    logFrontendError(error, { source });
    throw error;
  }
}

export async function trackWalletConnection(connectWalletFn) {
  return trackAsyncOperation(connectWalletFn, 'wallet_error');
}
