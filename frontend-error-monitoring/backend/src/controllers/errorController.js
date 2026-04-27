const { saveFrontendError } = require('../services/errorService');

async function logFrontendError(req, res) {
  try {
    await saveFrontendError(req.body, req.headers['user-agent']);
    return res.status(202).json({ success: true });
  } catch (error) {
    console.error('Error while saving frontend log:', error);
    return res.status(500).json({ success: false, message: 'Unable to save error' });
  }
}

module.exports = { logFrontendError };
