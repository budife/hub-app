import { Hono } from 'hono';
import feedPostsController from '../controllers/feed-posts.controller';
import usersController from '../controllers/users.controller';
import optionalAuthenticate from '../middleware/optional-authenticate';
import authenticate from '../middleware/authenticate';

const app = new Hono();

app.get('/search', optionalAuthenticate, usersController.searchUsers);
app.post('/:username/relationship/accept', authenticate, usersController.acceptRelationship);
app.post('/:username/relationship/reject', authenticate, usersController.rejectRelationship);
app.get('/avatar/:userId', usersController.getAvatar);
app.get('/cover/:userId', usersController.getCover);
app.get('/:username/posts', optionalAuthenticate, feedPostsController.listByUser);
app.get('/:username', optionalAuthenticate, usersController.getPublicProfile);

export default app;
