import { Hono } from 'hono';
import { rateLimiter } from '../middleware/rate-limit';
import geoController from '../controllers/geo.controller';

const app = new Hono();
const geoRateLimit = rateLimiter.handle.bind(rateLimiter);

app.get('/search', geoRateLimit, geoController.search);

export default app;