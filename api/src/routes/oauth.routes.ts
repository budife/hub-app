import { Hono } from 'hono';
import oauthController from '../controllers/oauth.controller';

const app = new Hono();

app.get('/google', oauthController.startGoogleOAuth);
app.get('/google/callback', oauthController.handleGoogleCallback);

export default app;
