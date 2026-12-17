import { Hono } from 'hono';
import postsController from '../controllers/posts.controller';
import authenticate from '../middleware/authenticate';
import optionalAuthenticate from '../middleware/optional-authenticate';

const app = new Hono();

app.get('/calendar-events', optionalAuthenticate, postsController.listCalendar);
app.get('/', optionalAuthenticate, postsController.list);
app.get('/:id', optionalAuthenticate, postsController.getById);
app.get('/:id/photos/:index', postsController.getPhoto);
app.post('/', authenticate, postsController.create);
app.post('/:id/to-feed', authenticate, postsController.postToFeed);
app.patch('/:id', authenticate, postsController.update);
app.delete('/:id', authenticate, postsController.remove);

export default app;
