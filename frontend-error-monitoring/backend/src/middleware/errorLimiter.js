const rateLimit = require('express-rate-limit');

// IP-level protection: prevents one browser/client from flooding the API.
const errorApiLimiter = rateLimit({
  windowMs: 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many error logs. Slow down.' },
});

module.exports = errorApiLimiter;
