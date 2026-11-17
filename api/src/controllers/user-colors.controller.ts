import { Context } from 'hono';
import { getUserColors, assignColorsToUser, addColorToUser, COLOR_POOL } from '../repositories/user-colors.repository';

export async function getMyColors(c: Context) {
  const user = c.get('user');
  if (!user) {
    return c.json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
  }

  // Auto-assign colors if user doesn't have any
  let colors = await getUserColors(user.sub);
  if (colors.length === 0) {
    colors = await assignColorsToUser(user.sub);
  }

  return c.json({
    data: {
      colors,
      pool: COLOR_POOL,
    },
  });
}

export async function addMyColor(c: Context) {
  const user = c.get('user');
  if (!user) {
    return c.json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
  }

  const body = await c.req.json().catch(() => ({}));
  const { color } = body;

  if (!color) {
    return c.json({ error: { code: 'BAD_REQUEST', message: 'color is required' } }, 400);
  }

  const success = await addColorToUser(user.sub, color);
  if (!success) {
    return c.json({ error: { code: 'CONFLICT', message: 'Color not available or already owned by another user' } }, 409);
  }

  const colors = await getUserColors(user.sub);
  return c.json({ data: { colors } });
}

export async function getColorPool(c: Context) {
  return c.json({ data: { pool: COLOR_POOL } });
}

export default { getMyColors, addMyColor, getColorPool };