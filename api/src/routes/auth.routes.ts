import { Hono } from 'hono';
import authController from '../controllers/auth.controller';
import authenticate from '../middleware/authenticate';
import { rateLimiter } from '../middleware/rate-limit';
import optionalAuthenticate from '../middleware/optional-authenticate';

const app = new Hono();

// Strict rate limit on auth endpoints: 5 requests per 15 minutes per IP
const authRateLimit = rateLimiter.handle.bind(rateLimiter);

app.post('/register', authRateLimit, authController.register);
app.post('/login', authRateLimit, authController.login);
app.post('/refresh', authController.refresh);
app.post('/logout', authController.logout);
app.post('/change-password', authenticate, authController.changePassword);
app.post('/forgot-password', authRateLimit, authController.forgotPassword);
app.post('/reset-password', authRateLimit, authController.resetPassword);
app.get('/me', optionalAuthenticate, authController.me);
app.patch('/me', authenticate, authController.updateProfile);

export default app;
