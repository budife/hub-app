import { Hono } from 'hono';
import { rateLimiter } from '../middleware/rate-limit';
import optionalAuthenticate from '../middleware/optional-authenticate';
import geoController from '../controllers/geo.controller';

const app = new Hono();
const geoRateLimit = rateLimiter.handle.bind(rateLimiter);

app.use('/*', optionalAuthenticate);
app.get('/search', geoRateLimit, geoController.search);

export default app;