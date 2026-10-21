const { Router } = require('express');
const { asyncHandler } = require('../utils/async-handler');
const { checkDatabaseHealth } = require('../db/health');
const config = require('../config/env');

const router = Router();

router.get(
  '/api/health',
  asyncHandler(async (req, res) => {
    const dbHealthy = await checkDatabaseHealth();
    const statusCode = dbHealthy ? 200 : 503;

    res.status(statusCode).json({
      status: dbHealthy ? 'ok' : 'degraded',
      service: 'buca-api',
      database: dbHealthy ? 'ok' : 'unreachable',
      timestamp: new Date().toISOString(),
    });
  })
);

module.exports = router;
