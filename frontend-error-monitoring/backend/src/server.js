require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cron = require('node-cron');
const errorRoutes = require('./routes/errorRoutes');
const { runWeeklyReport } = require('./jobs/weeklyReport');

const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_ORIGIN || '*'}));
app.use(express.json({ limit: '50kb' }));

app.get('/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api', errorRoutes);

if (process.env.ENABLE_CRON === 'true') {
  // Every Monday at 09:00 server time.
  cron.schedule('0 9 * * 1', () => {
    runWeeklyReport().catch((error) => console.error('Weekly report failed:', error));
  });
}

const port = process.env.PORT || 5000;
app.listen(port, () => console.log(`Backend running on port ${port}`));
