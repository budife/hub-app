import { Hono } from 'hono';
import feedPostsController from '../controllers/feed-posts.controller';
import authenticate from '../middleware/authenticate';
import optionalAuthenticate from '../middleware/optional-authenticate';

const app = new Hono();

app.get('/photos/:kind/:id/:index', feedPostsController.getPhoto);
app.get('/', optionalAuthenticate, feedPostsController.listFeed);
app.get('/:id', optionalAuthenticate, feedPostsController.getPost);
app.get('/:id/edit-history', optionalAuthenticate, feedPostsController.getEditHistory);
app.post('/', authenticate, feedPostsController.createPost);
app.patch('/:id', authenticate, feedPostsController.updatePost);
app.delete('/:id', authenticate, feedPostsController.deletePost);
app.post('/:id/reactions', authenticate, feedPostsController.addReaction);
app.delete('/:id/reactions/:emoji', authenticate, feedPostsController.removeReaction);
app.post('/:id/replies', authenticate, feedPostsController.addReply);
app.get('/:id/replies', authenticate, feedPostsController.getReplies);
app.delete('/:id/replies/:replyId', authenticate, feedPostsController.deleteReply);

export default app;
