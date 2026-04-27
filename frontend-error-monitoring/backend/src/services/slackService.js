async function sendSlackMessage(blocks, fallbackText) {
  if (!process.env.SLACK_WEBHOOK_URL) {
    console.log('SLACK_WEBHOOK_URL missing. Report preview:', fallbackText);
    return;
  }

  const response = await fetch(process.env.SLACK_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: fallbackText, blocks }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Slack webhook failed: ${response.status} ${body}`);
  }
}

module.exports = { sendSlackMessage };
