import rateLimit from 'express-rate-limit';

/**
 * IP-based rate limiter.
 * Prevents any single client from flooding the error ingestion endpoint.
 * Default: 100 requests per 15-minute window per IP.
 */
export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_MAX || '100', 10),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many error reports from this IP, please try again later.',
  },
  // Skip rate-limiting in test environments
  skip: () => process.env.NODE_ENV === 'test',
});
