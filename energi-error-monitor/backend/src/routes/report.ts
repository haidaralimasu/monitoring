import { Router, Request, Response } from 'express';
import { triggerReportManually } from '../jobs/weeklyReport';

const router = Router();

/**
 * POST /api/report/trigger
 *
 * Manually trigger the weekly report (for testing).
 * In production, protect this with auth middleware.
 */
router.post('/trigger', async (_req: Request, res: Response): Promise<void> => {
  try {
    const { report, slackNotified } = await triggerReportManually();
    res.json({
      success: true,
      slackNotified,
      totalErrors: report.totalErrors,
      message: slackNotified
        ? 'Report generated and sent to Slack.'
        : 'No errors in the last 7 days. Slack was not notified.',
    });
  } catch (error) {
    console.error('[API] Manual report trigger failed:', error);
    res.status(500).json({
      error: 'Failed to generate/send report',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

export default router;
