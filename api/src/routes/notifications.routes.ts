import { Hono } from 'hono';
import notificationsController from '../controllers/notifications.controller';
import authenticate from '../middleware/authenticate';

const app = new Hono();

app.get('/', authenticate, notificationsController.list);
app.get('/unread-count', authenticate, notificationsController.unread);
app.post('/read', authenticate, notificationsController.markAllRead);

export default app;