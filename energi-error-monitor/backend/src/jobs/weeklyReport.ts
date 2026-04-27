import cron from 'node-cron';
import { generateWeeklyReport } from '../services/reportGenerator';
import { sendSlackReport } from '../services/slack';

/**
 * Schedule the weekly report job.
 *
 * Default: every Monday at 9:00 AM (configurable via CRON_SCHEDULE env var).
 *
 * The job:
 * 1. Generates a report from the last 7 days of errors
 * 2. Sends the formatted report to Slack
 * 3. Logs success/failure
 */
export function scheduleWeeklyReport(): void {
  const schedule = process.env.CRON_SCHEDULE || '0 9 * * 1';

  const isValid = cron.validate(schedule);
  if (!isValid) {
    console.error(`[Cron] Invalid schedule: "${schedule}". Weekly report will NOT run.`);
    return;
  }

  cron.schedule(schedule, async () => {
    console.log(`[Cron] Weekly report job started at ${new Date().toISOString()}`);

    try {
      const report = await generateWeeklyReport();

      if (report.totalErrors === 0) {
        console.log('[Cron] No errors this week. Skipping Slack notification.');
        return;
      }

      await sendSlackReport(report);
      console.log('[Cron] Weekly report job completed successfully.');
    } catch (error) {
      console.error(
        '[Cron] Weekly report job failed:',
        error instanceof Error ? error.message : error
      );
    }
  });

  console.log(`[Cron] Weekly report scheduled with cron: "${schedule}"`);
}

/**
 * Manually trigger a report (for testing via API).
 * Returns whether Slack was actually notified.
 */
export async function triggerReportManually(): Promise<{ report: Awaited<ReturnType<typeof generateWeeklyReport>>; slackNotified: boolean }> {
  console.log('[Report] Manual trigger requested.');
  const report = await generateWeeklyReport();

  if (report.totalErrors === 0) {
    console.log('[Report] No errors found. Skipping Slack notification.');
    return { report, slackNotified: false };
  }

  await sendSlackReport(report);
  return { report, slackNotified: true };
}
