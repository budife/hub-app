import { Router } from 'express';
import { asyncHandler } from '../utils/async-handler';
import { checkDatabaseHealth } from '../db/health';
import config from '../config/env';

const router = Router();

router.get(
  '/api/health',
  asyncHandler(async (req, res) => {
    const dbHealthy = await checkDatabaseHealth();
    const statusCode = dbHealthy ? 200 : 503;

    res.status(statusCode).json({
      status: dbHealthy ? 'ok' : 'degraded',
      service: 'hub-api',
      database: dbHealthy ? 'ok' : 'unreachable',
      timestamp: new Date().toISOString(),
    });
  })
);

export default router;
