import { Hono } from 'hono';
import oauthController from '../controllers/oauth.controller';
import { isConfigured } from '../services/oauth.service';

const app = new Hono();

// Public capability probe so the landing page can hide the Google button
// when the deployment has no real OAuth credentials.
app.get('/status', (c) => c.json({ google: isConfigured() }));

app.get('/google', oauthController.startGoogleOAuth);
app.get('/google/callback', oauthController.handleGoogleCallback);

export default app;
