import { Hono } from 'hono';
import adminController from '../controllers/admin.controller';
import authenticate from '../middleware/authenticate';

const app = new Hono();

app.get('/approvals', authenticate, adminController.listPending);
app.patch('/approvals/:id/approve', authenticate, adminController.approveUser);
app.patch('/approvals/:id/reject', authenticate, adminController.rejectUser);
app.post('/users/:id/reset-password', authenticate, adminController.resetUserPassword);
app.get('/users', authenticate, adminController.listUsers);
app.patch('/users/:id/ban', authenticate, adminController.banUser);
app.patch('/users/:id/unban', authenticate, adminController.unbanUser);
app.post('/users/:id/kick', authenticate, adminController.kickUser);
app.delete('/users/:id', authenticate, adminController.deleteUser);

export default app;
