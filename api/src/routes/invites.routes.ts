import { Hono } from 'hono';
import authenticate from '../middleware/authenticate';
import authorize from '../middleware/authorize';

const app = new Hono();

// Deprecated: invites replaced by admin approval flow.
// Old endpoints stay mounted so clients get a clear 410 instead of a 404,
// with Deprecation/Sunset headers pointing at the replacement.
const SUNSET = 'Wed, 31 Dec 2026 23:59:59 GMT';
const REPLACEMENT = 'Google OAuth + admin approval (POST /api/oauth/google, GET /api/admin/approvals)';

function deprecate(c: any, next: any) {
  c.header('Deprecation', 'true');
  c.header('Sunset', SUNSET);
  c.header('Link', '</api/admin/approvals>; rel="successor-version"');
  return next();
}

app.use('*', deprecate);

app.get('/verify', (c) =>
  c.json(
    { error: { message: 'Invite verification is deprecated', replacement: REPLACEMENT } },
    410
  )
);
app.get('/', authenticate, authorize('admin'), (c) =>
  c.json({ error: { message: 'Invite listing is deprecated', replacement: REPLACEMENT } }, 410)
);
app.post('/', authenticate, authorize('admin'), (c) =>
  c.json({ error: { message: 'Invite creation is deprecated', replacement: REPLACEMENT } }, 410)
);
app.delete('/:id', authenticate, authorize('admin'), (c) =>
  c.json({ error: { message: 'Invite deletion is deprecated', replacement: REPLACEMENT } }, 410)
);

export default app;
