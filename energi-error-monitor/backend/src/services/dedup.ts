import crypto from 'crypto';

/**
 * In-memory deduplication cache.
 *
 * STRATEGY:
 * 1. Each error is assigned a "fingerprint" — a hash of (message + url + type).
 * 2. When an error arrives, we check if the same fingerprint was seen
 *    within the dedup window (default 60 seconds).
 * 3. If yes → silently discard it (return false).
 * 4. If no  → accept it, record the timestamp (return true).
 *
 * WHY THIS WORKS:
 * If the same error fires 1,000 times in 1 second, only the FIRST one
 * hits the database. The rest are discarded for the next 60 seconds.
 * After the window expires, the next occurrence is accepted again —
 * so we still capture ongoing issues without flooding the DB.
 *
 * The cache is periodically cleaned to prevent memory leaks.
 */

interface CacheEntry {
  timestamp: number;
}

const cache = new Map<string, CacheEntry>();

const DEDUP_WINDOW_MS = (parseInt(process.env.DEDUP_WINDOW_SECONDS || '60', 10)) * 1000;
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000; // clean every 5 minutes

/**
 * Generate a fingerprint for an error based on its key properties.
 */
export function generateFingerprint(message: string, url: string, type: string): string {
  const raw = `${message}::${url}::${type}`;
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16);
}

/**
 * Check whether this error should be accepted or deduplicated away.
 * Returns true if the error should be stored, false if it's a duplicate.
 */
export function shouldAcceptError(fingerprint: string): boolean {
  const now = Date.now();
  const entry = cache.get(fingerprint);

  if (entry && now - entry.timestamp < DEDUP_WINDOW_MS) {
    // Duplicate within the dedup window → discard
    return false;
  }

  // Accept and record
  cache.set(fingerprint, { timestamp: now });
  return true;
}

/**
 * Periodic cleanup to prevent unbounded memory growth.
 */
function cleanupCache(): void {
  const now = Date.now();
  let cleaned = 0;

  for (const [key, entry] of cache.entries()) {
    if (now - entry.timestamp > DEDUP_WINDOW_MS) {
      cache.delete(key);
      cleaned++;
    }
  }

  if (cleaned > 0) {
    console.log(`[Dedup] Cleaned ${cleaned} expired entries. Cache size: ${cache.size}`);
  }
}

// Start periodic cleanup
setInterval(cleanupCache, CLEANUP_INTERVAL_MS);

/**
 * Get current cache stats (for monitoring/debugging).
 */
export function getCacheStats(): { size: number; windowMs: number } {
  return {
    size: cache.size,
    windowMs: DEDUP_WINDOW_MS,
  };
}
