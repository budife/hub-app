import { Hono } from 'hono';
import postsController from '../controllers/posts.controller';
import authenticate from '../middleware/authenticate';
import optionalAuthenticate from '../middleware/optional-authenticate';

const app = new Hono();

app.get('/', optionalAuthenticate, postsController.list);
app.get('/:id', optionalAuthenticate, postsController.getById);
app.post('/', authenticate, postsController.create);
app.patch('/:id', authenticate, postsController.update);
app.delete('/:id', authenticate, postsController.remove);

export default app;
