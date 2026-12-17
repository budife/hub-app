import { Hono } from 'hono';
import postsController from '../controllers/posts.controller';
import authenticate from '../middleware/authenticate';
import optionalAuthenticate from '../middleware/optional-authenticate';
import { rateLimiter } from '../middleware/rate-limit';

const app = new Hono();

// Rate limit on write endpoints (5 req / 15 min per IP)
const writeRateLimit = rateLimiter.handle.bind(rateLimiter);

app.get('/calendar-events', optionalAuthenticate, postsController.listCalendar);
app.get('/', optionalAuthenticate, postsController.list);
app.get('/:id', optionalAuthenticate, postsController.getById);
app.get('/:id/photos/:index', postsController.getPhoto);
app.post('/', authenticate, writeRateLimit, postsController.create);
app.post('/:id/to-feed', authenticate, writeRateLimit, postsController.postToFeed);
app.patch('/:id', authenticate, writeRateLimit, postsController.update);
app.delete('/:id', authenticate, writeRateLimit, postsController.remove);

export default app;
