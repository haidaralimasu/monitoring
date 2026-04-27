import { Router, Request, Response } from 'express';
import { ErrorModel } from '../models/Error';
import { generateFingerprint, shouldAcceptError, getCacheStats } from '../services/dedup';
import { apiRateLimiter } from '../middleware/rateLimiter';
import { ErrorPayload } from '../types/error';
import UAParser from 'ua-parser-js';

const router = Router();

/**
 * POST /api/errors
 *
 * Ingest a frontend error. Protected by:
 * 1. IP-based rate limiting (express-rate-limit)
 * 2. Fingerprint-based deduplication (in-memory cache)
 */
router.post('/', apiRateLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const payload = req.body as ErrorPayload;

    // Basic validation
    if (!payload.message || !payload.url || !payload.type) {
      res.status(400).json({ error: 'Missing required fields: message, url, type' });
      return;
    }

    // Parse user agent for browser/device info
    const userAgent = req.headers['user-agent'] || '';
    const ua = new UAParser(userAgent);
    const browser = ua.getBrowser();
    const os = ua.getOS();
    const device = ua.getDevice();

    // Generate fingerprint for deduplication
    const fingerprint = payload.fingerprint || generateFingerprint(payload.message, payload.url, payload.type);

    // Check deduplication cache
    if (!shouldAcceptError(fingerprint)) {
      // Silently accept (200) but don't store — the frontend shouldn't know
      res.status(200).json({ accepted: true, deduplicated: true });
      return;
    }

    // Build the error document
    const errorDoc = new ErrorModel({
      message: payload.message.slice(0, 2000), // Cap message length
      stack: payload.stack?.slice(0, 10000),     // Cap stack trace length
      url: payload.url.slice(0, 2000),
      timestamp: payload.timestamp ? new Date(payload.timestamp) : new Date(),
      type: payload.type,
      fingerprint,
      ip: (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || 'unknown',
      sessionId: payload.sessionId,
      metadata: {
        browser: `${browser.name || 'Unknown'} ${browser.version || ''}`.trim(),
        os: `${os.name || 'Unknown'} ${os.version || ''}`.trim(),
        device: device.type || 'desktop',
        userAgent: userAgent.slice(0, 500),
        screenResolution: payload.metadata?.screenResolution,
        language: payload.metadata?.language,
        ...payload.metadata,
      },
    });

    await errorDoc.save();

    res.status(201).json({ accepted: true, id: errorDoc._id });
  } catch (error) {
    console.error('[API] Error saving error report:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/errors
 *
 * Retrieve recent errors (for dashboard or debugging).
 */
router.get('/', async (req: Request, res: Response): Promise<void> => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
    const skip = (page - 1) * limit;

    const [errors, total] = await Promise.all([
      ErrorModel.find().sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      ErrorModel.countDocuments(),
    ]);

    res.json({
      data: errors,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('[API] Error fetching errors:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/errors/stats
 *
 * Quick stats + dedup cache info.
 */
router.get('/stats', async (_req: Request, res: Response): Promise<void> => {
  try {
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const [last24h, last7d, total] = await Promise.all([
      ErrorModel.countDocuments({ createdAt: { $gte: oneDayAgo } }),
      ErrorModel.countDocuments({ createdAt: { $gte: sevenDaysAgo } }),
      ErrorModel.countDocuments(),
    ]);

    res.json({
      errors: { last24h, last7d, total },
      dedup: getCacheStats(),
    });
  } catch (error) {
    console.error('[API] Error fetching stats:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
