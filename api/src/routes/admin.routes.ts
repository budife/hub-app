import { Hono } from 'hono';
import adminController from '../controllers/admin.controller';
import authenticate from '../middleware/authenticate';

const app = new Hono();

app.get('/approvals', authenticate, adminController.listPending);
app.patch('/approvals/:id/approve', authenticate, adminController.approveUser);
app.patch('/approvals/:id/reject', authenticate, adminController.rejectUser);
app.post('/users/:id/reset-password', authenticate, adminController.resetUserPassword);
app.get('/users', authenticate, adminController.listUsers);

export default app;
