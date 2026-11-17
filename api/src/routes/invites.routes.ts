import { Hono } from 'hono';
import invitesController from '../controllers/invites.controller';
import authenticate from '../middleware/authenticate';
import authorize from '../middleware/authorize';

const app = new Hono();

app.get('/verify', invitesController.verify);
app.get('/', authenticate, authorize('admin'), invitesController.list);
app.post('/', authenticate, authorize('admin'), invitesController.create);
app.delete('/:id', authenticate, authorize('admin'), invitesController.remove);

export default app;
