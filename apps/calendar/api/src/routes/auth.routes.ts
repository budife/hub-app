import { Hono } from 'hono';
import authController from '../controllers/auth.controller';
import authenticate from '../middleware/authenticate';

const app = new Hono();

app.post('/register', authController.register);
app.post('/login', authController.login);
app.post('/refresh', authController.refresh);
app.post('/logout', authController.logout);
app.post('/change-password', authenticate, authController.changePassword);
app.get('/me', authenticate, authController.me);
app.patch('/me', authenticate, authController.updateProfile);

export default app;
