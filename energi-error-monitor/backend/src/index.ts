import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import errorRoutes from './routes/errors';
import reportRoutes from './routes/report';
import { scheduleWeeklyReport } from './jobs/weeklyReport';

const app = express();
const PORT = parseInt(process.env.PORT || '4000', 10);
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/error-monitor';

// Middleware
app.use(cors({
  origin: process.env.CORS_ORIGIN || '*',
  methods: ['GET', 'POST'],
}));
app.use(express.json({ limit: '50kb' })); // Limit payload size

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Routes
app.use('/api/errors', errorRoutes);
app.use('/api/report', reportRoutes);

// Connect to MongoDB and start the server
async function start(): Promise<void> {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log(`[DB] Connected to MongoDB at`);

    // Schedule the weekly cron job
    scheduleWeeklyReport();

    app.listen(PORT, () => {
      console.log(`[Server] Running on http://localhost:${PORT}`);
      console.log(`[Server] Error ingestion endpoint: POST http://localhost:${PORT}/api/errors`);
      console.log(`[Server] Manual report trigger:    POST http://localhost:${PORT}/api/report/trigger`);
    });
  } catch (error) {
    console.error('[Server] Failed to start:', error);
    process.exit(1);
  }
}

start();
