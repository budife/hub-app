import { Context, Next } from 'hono';
import { getCookie } from 'hono/cookie';
import { verifyAccessToken } from '../utils/tokens';

async function authenticate(c: Context, next: Next) {
  const token = getCookie(c, 'access_token') || (c.req.header('authorization') && c.req.header('authorization')!.split(' ')[1]);

  if (!token) {
    return c.json({ error: { code: 'UNAUTHORIZED', message: 'Access token required' } }, 401);
  }

  try {
    const decoded = verifyAccessToken(token);
    c.set('user', decoded);
    await next();
  } catch {
    return c.json({ error: { code: 'FORBIDDEN', message: 'Invalid or expired token' } }, 403);
  }
}

export default authenticate;
