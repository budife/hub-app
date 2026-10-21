import { Context, Next } from 'hono';
import { verifyAccessToken } from '../utils/tokens';

async function optionalAuthenticate(c: Context, next: Next) {
  const authHeader = c.req.header('authorization');
  const token = authHeader && authHeader.split(' ')[1];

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
