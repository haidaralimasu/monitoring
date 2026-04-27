import axios from 'axios';
import { WeeklyReport, GroupedError } from '../types/error';

/**
 * Format and send the weekly error report to Slack via webhook.
 * Now includes browser/OS/device breakdowns, affected sessions, timestamps, and error-by-type summary.
 */
export async function sendSlackReport(report: WeeklyReport): Promise<void> {
  const webhookUrl = process.env.SLACK_WEBHOOK_URL;

  if (!webhookUrl || webhookUrl.includes('YOUR/WEBHOOK/URL')) {
    console.warn('[Slack] No valid webhook URL configured. Skipping Slack notification.');
    console.log('[Slack] Report that would have been sent:', JSON.stringify(report, null, 2));
    return;
  }

  const periodStart = formatDate(report.periodStart);
  const periodEnd = formatDate(report.periodEnd);

  // --- Error-by-type summary line ---
  const typeBreakdown = report.errorsByType
    .map((t) => `\`${t.type}\`: ${t.count}`)
    .join('  |  ');

  // --- Build blocks for each top error ---
  const topErrorBlocks = report.topErrors.flatMap((error, index) =>
    buildErrorBlocks(error, index)
  );

  const payload = {
    blocks: [
      // ---- Header ----
      {
        type: 'header',
        text: {
          type: 'plain_text',
          text: '📊 Weekly Error Report',
          emoji: true,
        },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*Period:* ${periodStart} — ${periodEnd}`,
        },
      },

      // ---- Summary stats ----
      {
        type: 'section',
        fields: [
          { type: 'mrkdwn', text: `*Total Errors:*\n${report.totalErrors}` },
          { type: 'mrkdwn', text: `*Unique Errors:*\n${report.uniqueErrors}` },
          { type: 'mrkdwn', text: `*Error Types:*\n${report.errorsByType.length}` },
        ],
      },

      // ---- Error-by-type breakdown ----
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*Breakdown by Type:*\n${typeBreakdown}`,
        },
      },

      { type: 'divider' },

      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: '*🔥 Top 3 Errors This Week*',
        },
      },

      // ---- Individual error blocks ----
      ...topErrorBlocks,

      { type: 'divider' },

      {
        type: 'context',
        elements: [
          {
            type: 'mrkdwn',
            text: `_Sent automatically by Error Monitor at ${new Date().toISOString()}_`,
          },
        ],
      },
    ],
  };

  try {
    await axios.post(webhookUrl, payload, {
      headers: { 'Content-Type': 'application/json' },
      timeout: 10000,
    });
    console.log('[Slack] Weekly report sent successfully.');
  } catch (error) {
    console.error('[Slack] Failed to send report:', error instanceof Error ? error.message : error);
    throw error;
  }
}

/**
 * Build Slack Block Kit blocks for a single error entry.
 */
function buildErrorBlocks(error: GroupedError, index: number): Record<string, unknown>[] {
  const firstSeen = formatDate(error.firstOccurrence);
  const lastSeen = formatDate(error.lastOccurrence);

  const blocks: Record<string, unknown>[] = [];

  // --- Error title ---
  blocks.push({
    type: 'section',
    text: {
      type: 'mrkdwn',
      text: `*#${index + 1} — ${esc(error.message)}*`,
    },
  });

  // --- Core details: type, count, sessions, timestamps ---
  blocks.push({
    type: 'section',
    fields: [
      { type: 'mrkdwn', text: `*Type:*\n\`${error.type}\`` },
      { type: 'mrkdwn', text: `*Occurrences:*\n${error.count}` },
      { type: 'mrkdwn', text: `*First Seen:*\n${firstSeen}` },
    ],
  });

  // --- Browser / OS / Device breakdown ---
  const envDetails: string[] = [];

  if (error.topBrowsers.length > 0) {
    envDetails.push(`*Browsers:* ${error.topBrowsers.map((b) => `\`${esc(b)}\``).join(', ')}`);
  }
  if (error.topOS.length > 0) {
    envDetails.push(`*OS:* ${error.topOS.map((o) => `\`${esc(o)}\``).join(', ')}`);
  }
  if (error.topDevices.length > 0) {
    envDetails.push(`*Devices:* ${error.topDevices.map((d) => `\`${esc(d)}\``).join(', ')}`);
  }

  if (envDetails.length > 0) {
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: envDetails.join('\n'),
      },
    });
  }

  // --- Affected pages ---
  if (error.affectedPages.length > 0) {
    const pages = error.affectedPages.map((p) => `\`${esc(p)}\``).join('\n');
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `*Affected Pages:*\n${pages}`,
      },
    });
  }

  // --- Sample stack trace (truncated) ---
  if (error.sampleStack) {
    const truncated = error.sampleStack.slice(0, 400);
    const suffix = error.sampleStack.length > 400 ? '\n...' : '';
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `*Stack Trace:*\n\`\`\`${esc(truncated)}${suffix}\`\`\``,
      },
    });
  }

  // --- Last seen + separator between errors ---
  blocks.push({
    type: 'context',
    elements: [
      {
        type: 'mrkdwn',
        text: `Last seen: ${lastSeen} | Fingerprint: \`${error.fingerprint}\``,
      },
    ],
  });

  blocks.push({ type: 'divider' });

  return blocks;
}

/**
 * Format a Date to a short readable string.
 */
function formatDate(date: Date): string {
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

/**
 * Escape special Slack mrkdwn characters.
 */
function esc(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
