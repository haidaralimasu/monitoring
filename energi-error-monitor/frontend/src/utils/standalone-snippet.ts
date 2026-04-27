/**
 * STANDALONE ERROR MONITOR SNIPPET
 *
 * Drop this into ANY website (not just React) as a <script> tag.
 * It catches all frontend errors and silently sends them to the backend.
 *
 * Usage:
 *   <script src="/error-monitor.js" data-endpoint="https://your-api.com/api/errors"></script>
 *
 * Or configure via global variable before loading:
 *   <script>
 *     window.__ERROR_MONITOR_CONFIG__ = {
 *       endpoint: 'https://your-api.com/api/errors',
 *       sessionId: 'user-abc-123',
 *       dedupWindowMs: 5000,
 *     };
 *   </script>
 *   <script src="/error-monitor.js"></script>
 */

(function () {
  'use strict';

  interface SnippetConfig {
    endpoint: string;
    enabled: boolean;
    sessionId?: string;
    dedupWindowMs: number;
    metadata?: Record<string, unknown>;
  }

  // Read config from script tag data attributes or global variable
  const scriptTag = document.currentScript as HTMLScriptElement | null;
  const globalConfig = (window as unknown as Record<string, unknown>).__ERROR_MONITOR_CONFIG__ as Partial<SnippetConfig> | undefined;

  const config: SnippetConfig = {
    endpoint: scriptTag?.dataset.endpoint || globalConfig?.endpoint || '/api/errors',
    enabled: globalConfig?.enabled !== false,
    sessionId: globalConfig?.sessionId,
    dedupWindowMs: globalConfig?.dedupWindowMs || 5000,
    metadata: globalConfig?.metadata,
  };

  if (!config.enabled) return;

  // --- Client-side deduplication ---
  const recentErrors = new Map<string, number>();

  function fingerprint(msg: string, url: string, type: string): string {
    let hash = 2166136261;
    const str = `${msg}::${url}::${type}`;
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = (hash * 16777619) >>> 0;
    }
    return hash.toString(16);
  }

  function isDuplicate(fp: string): boolean {
    const now = Date.now();
    const last = recentErrors.get(fp);
    if (last && now - last < config.dedupWindowMs) return true;
    recentErrors.set(fp, now);
    // Prune
    if (recentErrors.size > 200) {
      for (const [key, time] of recentErrors) {
        if (now - time > config.dedupWindowMs * 2) recentErrors.delete(key);
      }
    }
    return false;
  }

  // Save original fetch BEFORE we patch it — used by send() to avoid infinite loops
  const nativeFetch = window.fetch.bind(window);

  // --- Send error silently ---
  function send(message: string, type: string, stack?: string, pageUrl?: string): void {
    const url = pageUrl || window.location.href;
    const fp = fingerprint(message, url, type);
    if (isDuplicate(fp)) return;

    const payload = JSON.stringify({
      message,
      stack,
      url,
      timestamp: new Date().toISOString(),
      type,
      fingerprint: fp,
      sessionId: config.sessionId,
      metadata: {
        screenResolution: `${window.screen.width}x${window.screen.height}`,
        language: navigator.language,
        ...config.metadata,
      },
    });

    // Use the original fetch (saved before patching) to avoid infinite loop
    // with the patched fetch interceptor.
    nativeFetch(config.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    }).catch(function () { /* silent */ });
  }

  // --- 1. Runtime errors ---
  window.addEventListener('error', function (event: ErrorEvent) {
    send(
      event.message || 'Unknown runtime error',
      'runtime',
      event.error?.stack,
      event.filename || undefined
    );
  });

  // --- 2. Unhandled promise rejections ---
  window.addEventListener('unhandledrejection', function (event: PromiseRejectionEvent) {
    const message =
      event.reason instanceof Error
        ? event.reason.message
        : typeof event.reason === 'string'
          ? event.reason
          : 'Unhandled promise rejection';
    const stack = event.reason instanceof Error ? event.reason.stack : undefined;
    send(message, 'unhandled-rejection', stack);
  });

  // --- 3. Network errors (patch fetch) ---
  window.fetch = function (...args: Parameters<typeof fetch>) {
    return nativeFetch.apply(window, args).then(
      function (response) {
        if (!response.ok) {
          const reqUrl = typeof args[0] === 'string' ? args[0] : args[0] instanceof Request ? args[0].url : '';
          const errorType = response.status === 404 ? '404' : 'network';
          send(
            `${errorType === '404' ? '404 Not Found' : 'Fetch failed'}: ${response.status} ${response.statusText}`,
            errorType,
            undefined,
            reqUrl
          );
        }
        return response;
      },
      function (error) {
        const reqUrl = typeof args[0] === 'string' ? args[0] : args[0] instanceof Request ? args[0].url : '';
        send(
          error instanceof Error ? error.message : 'Network request failed',
          'network',
          error instanceof Error ? error.stack : undefined,
          reqUrl
        );
        throw error;
      }
    );
  };

  // --- 4. Detect 404 pages via navigation (SPA-friendly) ---
  // Watch for the page reporting a 404 via document title or meta tag
  const observer = new MutationObserver(function () {
    const metaStatus = document.querySelector('meta[name="page-status"]');
    if (metaStatus && metaStatus.getAttribute('content') === '404') {
      send('404 Page Not Found: ' + window.location.href, '404');
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  // Expose manual reporting API for wallet errors etc.
  (window as unknown as Record<string, unknown>).__ERROR_MONITOR__ = {
    reportError: function (message: string, type: string, stack?: string) {
      send(message, type || 'async', stack);
    },
    reportWalletError: function (error: unknown) {
      if (error instanceof Error) {
        send(error.message, 'wallet', error.stack);
      } else {
        send(String(error), 'wallet');
      }
    },
  };

  console.log('[ErrorMonitor] Standalone snippet initialized. Endpoint:', config.endpoint);
})();
