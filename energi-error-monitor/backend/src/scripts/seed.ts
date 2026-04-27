/**
 * Seed script — populates the database with fake error data for testing.
 * Run with: cd backend && npm run seed
 */
import dotenv from 'dotenv';
dotenv.config();

import mongoose from 'mongoose';
import crypto from 'crypto';
import { ErrorModel } from '../models/Error';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/error-monitor';

const sampleErrors = [
  {
    message: "Cannot read properties of undefined (reading 'map')",
    type: 'runtime' as const,
    url: 'https://app.example.com/dashboard',
    stack: "TypeError: Cannot read properties of undefined (reading 'map')\n    at DashboardList (dashboard.tsx:45:12)\n    at renderWithHooks (react-dom.js:1234)",
  },
  {
    message: 'MetaMask: User rejected the request',
    type: 'wallet' as const,
    url: 'https://app.example.com/connect',
    stack: 'Error: MetaMask: User rejected the request\n    at WalletConnect (wallet.tsx:22:5)',
  },
  {
    message: 'Fetch failed: 500 Internal Server Error',
    type: 'network' as const,
    url: 'https://api.example.com/v1/tokens',
    stack: undefined,
  },
  {
    message: '404 Not Found: /old-page',
    type: '404' as const,
    url: 'https://app.example.com/old-page',
    stack: undefined,
  },
  {
    message: 'Unhandled promise rejection: ChainId mismatch',
    type: 'unhandled-rejection' as const,
    url: 'https://app.example.com/swap',
    stack: 'Error: ChainId mismatch\n    at validateChain (chain.ts:15:9)',
  },
  {
    message: 'JSON.parse: unexpected character at line 1 column 1',
    type: 'async' as const,
    url: 'https://app.example.com/settings',
    stack: 'SyntaxError: JSON.parse: unexpected character\n    at parseResponse (api.ts:88:20)',
  },
];

const browsers = ['Chrome 125', 'Firefox 128', 'Safari 18', 'Edge 126'];
const oses = ['Windows 11', 'macOS 14.5', 'Ubuntu 24.04', 'iOS 17'];
const ips = ['192.168.1.10', '10.0.0.55', '172.16.0.22', '203.0.113.42'];

async function seed() {
  await mongoose.connect(MONGODB_URI);
  console.log('Connected to MongoDB');

  // Clear existing errors
  await ErrorModel.deleteMany({});
  console.log('Cleared existing errors');

  const docs = [];
  const now = Date.now();

  for (let i = 0; i < 150; i++) {
    const sample = sampleErrors[Math.floor(Math.random() * sampleErrors.length)];
    const daysAgo = Math.floor(Math.random() * 7);
    const hoursAgo = Math.floor(Math.random() * 24);
    const createdAt = new Date(now - daysAgo * 86400000 - hoursAgo * 3600000);

    const fingerprint = crypto
      .createHash('sha256')
      .update(`${sample.message}::${sample.url}::${sample.type}`)
      .digest('hex')
      .slice(0, 16);

    docs.push({
      message: sample.message,
      stack: sample.stack,
      url: sample.url,
      timestamp: createdAt,
      type: sample.type,
      fingerprint,
      ip: ips[Math.floor(Math.random() * ips.length)],
      sessionId: `seed-session-${i % 10}`,
      metadata: {
        browser: browsers[Math.floor(Math.random() * browsers.length)],
        os: oses[Math.floor(Math.random() * oses.length)],
        device: 'desktop',
        screenResolution: '1920x1080',
        language: 'en-US',
      },
      createdAt,
      updatedAt: createdAt,
    });
  }

  await ErrorModel.insertMany(docs);
  console.log(`Seeded ${docs.length} error documents`);

  await mongoose.disconnect();
  console.log('Done!');
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
