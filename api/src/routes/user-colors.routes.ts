import { Hono } from 'hono';
import userColorsController from '../controllers/user-colors.controller';
import authenticate from '../middleware/authenticate';

const app = new Hono();

app.get('/me', authenticate, userColorsController.getMyColors);
app.post('/me', authenticate, userColorsController.addMyColor);
app.get('/pool', userColorsController.getColorPool);

export default app;