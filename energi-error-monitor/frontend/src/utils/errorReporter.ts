import { ErrorPayload, ErrorType, ErrorMonitorConfig } from '../types/error';

/**
 * Core error reporting engine used by both the React hook and the standalone snippet.
 *
 * CLIENT-SIDE DEDUPLICATION:
 * Keeps a small in-memory set of recent error fingerprints (message+url+type).
 * If the same error fires again within `dedupWindowMs`, it is silently dropped.
 * This prevents the browser from hammering the backend when a render-loop error
 * fires thousands of times per second.
 */

const recentFingerprints = new Map<string, number>();

/**
 * Store a reference to the ORIGINAL fetch before we patch it.
 * sendError must use this to avoid triggering the patched fetch,
 * which would cause an infinite loop (error → sendError → fetch → patched fetch → error → ...).
 */
const nativeFetch = window.fetch.bind(window);

function hashFingerprint(message: string, url: string, type: string): string {
  // Simple FNV-1a-like hash for the browser (no crypto needed)
  let hash = 2166136261;
  const str = `${message}::${url}::${type}`;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = (hash * 16777619) >>> 0;
  }
  return hash.toString(16);
}

function isDuplicate(fingerprint: string, windowMs: number): boolean {
  const now = Date.now();
  const lastSeen = recentFingerprints.get(fingerprint);
  if (lastSeen && now - lastSeen < windowMs) {
    return true;
  }
  recentFingerprints.set(fingerprint, now);

  // Prune old entries every 50 inserts
  if (recentFingerprints.size > 200) {
    for (const [key, time] of recentFingerprints) {
      if (now - time > windowMs * 2) {
        recentFingerprints.delete(key);
      }
    }
  }

  return false;
}

/**
 * Send an error payload to the backend.
 * Uses `navigator.sendBeacon` when available (works even during page unload),
 * falls back to `fetch` with keepalive.
 */
export function sendError(
  message: string,
  type: ErrorType,
  config: ErrorMonitorConfig,
  extra?: { stack?: string; url?: string }
): void {
  if (!config.enabled) return;

  const url = extra?.url || window.location.href;
  const fingerprint = hashFingerprint(message, url, type);

  if (isDuplicate(fingerprint, config.dedupWindowMs)) return;

  const payload: ErrorPayload = {
    message,
    stack: extra?.stack,
    url,
    timestamp: new Date().toISOString(),
    type,
    fingerprint,
    sessionId: config.sessionId,
    metadata: {
      screenResolution: `${window.screen.width}x${window.screen.height}`,
      language: navigator.language,
      ...config.metadata,
    },
  };

  const body = JSON.stringify(payload);

  // Use the ORIGINAL (unpatched) fetch so the network-error interceptor
  // doesn't catch error-reporting requests and cause an infinite loop.
  nativeFetch(config.endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: true,
  }).catch(() => {
    // Silently fail — we don't want error reporting to cause more errors
  });
}

/**
 * Install global error listeners on `window`.
 * Returns a cleanup function that removes all listeners.
 */
export function installGlobalListeners(config: ErrorMonitorConfig): () => void {
  const cleanups: (() => void)[] = [];

  // 1. Runtime errors (window.onerror)
  if (config.catchRuntimeErrors) {
    const handler = (event: ErrorEvent) => {
      sendError(
        event.message || 'Unknown runtime error',
        'runtime',
        config,
        {
          stack: event.error?.stack,
          url: event.filename || window.location.href,
        }
      );
    };
    window.addEventListener('error', handler);
    cleanups.push(() => window.removeEventListener('error', handler));
  }

  // 2. Unhandled promise rejections
  if (config.catchUnhandledRejections) {
    const handler = (event: PromiseRejectionEvent) => {
      const message =
        event.reason instanceof Error
          ? event.reason.message
          : typeof event.reason === 'string'
            ? event.reason
            : 'Unhandled promise rejection';

      const stack = event.reason instanceof Error ? event.reason.stack : undefined;

      sendError(message, 'unhandled-rejection', config, { stack });
    };
    window.addEventListener('unhandledrejection', handler);
    cleanups.push(() => window.removeEventListener('unhandledrejection', handler));
  }

  // 3. Network errors (patch fetch)
  if (config.catchNetworkErrors) {
    const previousFetch = window.fetch;
    window.fetch = async (...args: Parameters<typeof fetch>) => {
      try {
        // Always use nativeFetch to avoid nesting patched wrappers
        const response = await nativeFetch(...args);
        if (!response.ok) {
          const url = typeof args[0] === 'string' ? args[0] : args[0] instanceof Request ? args[0].url : args[0] instanceof URL ? args[0].href : '';
          if (response.status === 404 && config.catch404) {
            sendError(`404 Not Found: ${url}`, '404', config, { url });
          } else if (response.status !== 404) {
            sendError(`Fetch failed: ${response.status} ${response.statusText}`, 'network', config, { url });
          }
        }
        return response;
      } catch (error) {
        const url = typeof args[0] === 'string' ? args[0] : args[0] instanceof Request ? args[0].url : args[0] instanceof URL ? args[0].href : '';
        sendError(
          error instanceof Error ? error.message : 'Network request failed',
          'network',
          config,
          { stack: error instanceof Error ? error.stack : undefined, url }
        );
        throw error;
      }
    };
    cleanups.push(() => {
      window.fetch = previousFetch;
    });
  }

  return () => {
    cleanups.forEach((fn) => fn());
  };
}
