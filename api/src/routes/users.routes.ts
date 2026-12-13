import { Hono } from 'hono';
import feedPostsController from '../controllers/feed-posts.controller';
import usersController from '../controllers/users.controller';
import optionalAuthenticate from '../middleware/optional-authenticate';

const app = new Hono();

app.get('/:username/posts', optionalAuthenticate, feedPostsController.listByUser);
app.get('/:username', optionalAuthenticate, usersController.getPublicProfile);

export default app;
