import { ErrorModel } from '../models/Error';
import { GroupedError, WeeklyReport } from '../types/error';

/**
 * Generate a weekly error report by aggregating errors from the last 7 days.
 *
 * The aggregation pipeline now collects:
 * - Error count and first/last occurrence
 * - Distinct sessions affected
 * - Browser, OS, and device breakdowns
 * - All page URLs where the error occurred
 * - Global error-by-type breakdown
 */
export async function generateWeeklyReport(): Promise<WeeklyReport> {
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const dateFilter = { createdAt: { $gte: sevenDaysAgo, $lte: now } };

  // --- Total error count ---
  const totalErrors = await ErrorModel.countDocuments(dateFilter);

  // --- Total distinct sessions affected ---
  const sessionAgg = await ErrorModel.aggregate<{ _id: null; count: number }>([
    { $match: dateFilter },
    { $match: { sessionId: { $exists: true, $ne: null } } },
    { $group: { _id: '$sessionId' } },
    { $count: 'count' },
  ]);
  const totalAffectedSessions = sessionAgg[0]?.count ?? 0;

  // --- Errors grouped by type ---
  const typeAgg = await ErrorModel.aggregate<{ _id: string; count: number }>([
    { $match: dateFilter },
    { $group: { _id: '$type', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
  ]);
  const errorsByType = typeAgg.map((t) => ({ type: t._id, count: t.count }));

  // --- Top errors with full metadata breakdown ---
  const aggregation = await ErrorModel.aggregate([
    { $match: dateFilter },
    {
      $group: {
        _id: '$fingerprint',
        message: { $first: '$message' },
        count: { $sum: 1 },
        firstOccurrence: { $min: '$createdAt' },
        lastOccurrence: { $max: '$createdAt' },
        url: { $first: '$url' },
        type: { $first: '$type' },
        sampleStack: { $first: '$stack' },
        // Collect all values — we'll process top-N in JS
        browsers: { $push: '$metadata.browser' },
        oses: { $push: '$metadata.os' },
        devices: { $push: '$metadata.device' },
        pages: { $addToSet: '$url' },
        sessions: { $addToSet: '$sessionId' },
      },
    },
    { $sort: { count: -1 } },
    { $limit: 10 },
  ]);

  const topErrors: GroupedError[] = aggregation.slice(0, 3).map((item) => ({
    fingerprint: item._id,
    message: item.message,
    count: item.count,
    firstOccurrence: item.firstOccurrence,
    lastOccurrence: item.lastOccurrence,
    url: item.url,
    type: item.type,
    sampleStack: item.sampleStack ?? undefined,
    affectedSessions: (item.sessions as (string | null)[]).filter(Boolean).length,
    topBrowsers: getTopN(item.browsers as string[], 3),
    topOS: getTopN(item.oses as string[], 3),
    topDevices: getTopN(item.devices as string[], 3),
    affectedPages: (item.pages as string[]).slice(0, 5),
  }));

  const uniqueErrors = aggregation.length;

  const report: WeeklyReport = {
    totalErrors,
    uniqueErrors,
    topErrors,
    periodStart: sevenDaysAgo,
    periodEnd: now,
    errorsByType,
    totalAffectedSessions,
  };

  console.log(
    `[Report] Generated: ${totalErrors} total errors, ${uniqueErrors} unique, ` +
    `${totalAffectedSessions} sessions affected, top error count: ${topErrors[0]?.count ?? 0}`
  );

  return report;
}

/**
 * Count occurrences of each value and return the top N as "Value: count" strings.
 */
function getTopN(values: (string | null | undefined)[], n: number): string[] {
  const counts = new Map<string, number>();
  for (const val of values) {
    if (!val) continue;
    counts.set(val, (counts.get(val) || 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([name, count]) => `${name}: ${count}`);
}
