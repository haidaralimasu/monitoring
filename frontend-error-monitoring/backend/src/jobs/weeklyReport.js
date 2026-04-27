require('dotenv').config();
const { getTopErrorsLast7Days } = require('../services/errorService');
const { sendSlackMessage } = require('../services/slackService');

function truncate(text, max = 280) {
  if (!text) return 'N/A';
  return text.length > max ? `${text.slice(0, max)}...` : text;
}

function buildSlackReport({ errors, totalCount, since }) {
  const header = `Frontend Error Weekly Report`;
  const period = `${since.toISOString().slice(0, 10)} to ${new Date().toISOString().slice(0, 10)}`;

  const blocks = [
    { type: 'header', text: { type: 'plain_text', text: '🚨 Frontend Error Weekly Report' } },
    { type: 'section', text: { type: 'mrkdwn', text: `*Period:* ${period}\n*Total occurrences:* ${totalCount}\n*Showing:* Top ${Math.min(3, errors.length)} errors` } },
    { type: 'divider' },
  ];

  if (!errors.length) {
    blocks.push({ type: 'section', text: { type: 'mrkdwn', text: '✅ No frontend errors found in the last 7 days.' } });
    return { blocks, fallbackText: `${header}: No frontend errors found.` };
  }

  errors.forEach((err, index) => {
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `*#${index + 1} — ${err.occurrence} occurrences*\n*Message:* ${truncate(err.message)}\n*Page:* ${err.pageUrl}\n*Browser:* ${err.browser || 'Unknown'} | *Device:* ${err.device || 'Unknown'}\n*Source:* ${err.source || 'Unknown'}\n*Last seen:* ${err.lastSeenAt.toISOString()}`,
      },
    });
  });

  return { blocks, fallbackText: `${header}: ${totalCount} occurrences. Top error: ${errors[0]?.message || 'N/A'}` };
}

async function runWeeklyReport() {
  const data = await getTopErrorsLast7Days(3);
  const report = buildSlackReport(data);
  await sendSlackMessage(report.blocks, report.fallbackText);
  console.log('Weekly frontend error report sent.');
}

if (require.main === module) {
  runWeeklyReport().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

module.exports = { runWeeklyReport, buildSlackReport };
