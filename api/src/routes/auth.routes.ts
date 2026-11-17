import { Hono } from 'hono';
import authController from '../controllers/auth.controller';
import authenticate from '../middleware/authenticate';
import rateLimit from '../middleware/rate-limit';

const app = new Hono();

// Strict rate limit on auth endpoints: 5 requests per 15 minutes per IP
const authRateLimit = rateLimit(5, 15 * 60 * 1000);

app.post('/register', authRateLimit, authController.register);
app.post('/login', authRateLimit, authController.login);
app.post('/refresh', authController.refresh);
app.post('/logout', authController.logout);
app.post('/change-password', authenticate, authController.changePassword);
app.get('/me', authenticate, authController.me);
app.patch('/me', authenticate, authController.updateProfile);

export default app;
