import { Context, Next } from 'hono';
import { getCookie } from 'hono/cookie';
import { verifyAccessToken } from '../utils/tokens';

/**
 * Sets `user` when a valid token is present, otherwise leaves it null.
 * Reads the cookie first, then the Authorization header, so SSR requests
 * (cookie-only) and the browser API client (Bearer header) both work.
 */
async function optionalAuthenticate(c: Context, next: Next) {
  const authHeader = c.req.header('authorization');
  const token = getCookie(c, 'access_token') || (authHeader && authHeader.split(' ')[1]);

  if (!token) {
    c.set('user', null);
    await next();
    return;
  }

  try {
    const decoded = verifyAccessToken(token);
    c.set('user', decoded);
  } catch {
    c.set('user', null);
  }

  await next();
}

export default optionalAuthenticate;
