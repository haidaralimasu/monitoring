const router = require('express').Router();
const { logFrontendError } = require('../controllers/errorController');
const errorApiLimiter = require('../middleware/errorLimiter');

router.post('/frontend-errors', errorApiLimiter, logFrontendError);

module.exports = router;
