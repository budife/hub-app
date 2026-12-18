import { Hono } from 'hono';
import geoController from '../controllers/geo.controller';

const app = new Hono();

app.get('/search', geoController.search);

export default app;