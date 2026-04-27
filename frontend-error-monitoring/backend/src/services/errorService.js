const crypto = require('crypto');
const UAParser = require('ua-parser-js');
const prisma = require('../config/db');

function normalizeStack(stack = '') {
  return String(stack).split('\n').slice(0, 5).join('\n').trim();
}

function createFingerprint({ message, stackTrace, pageUrl, source }) {
  const raw = [message, normalizeStack(stackTrace), pageUrl, source].join('|');
  return crypto.createHash('sha256').update(raw).digest('hex');
}

async function saveFrontendError(payload, userAgent) {
  const parser = new UAParser(userAgent || payload.userAgent || '');
  const ua = parser.getResult();

  const message = String(payload.message || 'Unknown frontend error').slice(0, 1000);
  const stackTrace = payload.stackTrace ? String(payload.stackTrace).slice(0, 10000) : null;
  const pageUrl = String(payload.pageUrl || 'unknown').slice(0, 2000);
  const source = String(payload.source || 'unknown').slice(0, 100);
  const fingerprint = createFingerprint({ message, stackTrace, pageUrl, source });

  // DB-level grouping/rate limiting: same error updates occurrence instead of inserting duplicates.
  const existing = await prisma.frontendError.findFirst({ where: { fingerprint } });
  if (existing) {
    return prisma.frontendError.update({
      where: { id: existing.id },
      data: { occurrence: { increment: 1 }, lastSeenAt: new Date() },
    });
  }

  return prisma.frontendError.create({
    data: {
      message,
      stackTrace,
      pageUrl,
      source,
      browser: [ua.browser.name, ua.browser.version].filter(Boolean).join(' '),
      device: ua.device.type || 'desktop',
      os: [ua.os.name, ua.os.version].filter(Boolean).join(' '),
      userAgent: userAgent || payload.userAgent || null,
      fingerprint,
    },
  });
}

async function getTopErrorsLast7Days(limit = 3) {
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const errors = await prisma.frontendError.findMany({
    where: { lastSeenAt: { gte: since } },
    orderBy: [{ occurrence: 'desc' }, { lastSeenAt: 'desc' }],
    take: limit,
  });

  const total = await prisma.frontendError.aggregate({
    where: { lastSeenAt: { gte: since } },
    _sum: { occurrence: true },
  });

  return { errors, totalCount: total._sum.occurrence || 0, since };
}

module.exports = { saveFrontendError, getTopErrorsLast7Days };
