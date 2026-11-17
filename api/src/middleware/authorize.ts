import { Context, Next } from 'hono';

function authorize(...allowedRoles: string[]) {
  return async (c: Context, next: Next) => {
    const user = c.get('user') as any;
    if (!user) {
      return c.json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }, 401);
    }

    if (!allowedRoles.includes(user.role)) {
      return c.json({
        error: {
          code: 'FORBIDDEN',
          message: `Insufficient permissions. Required role: ${allowedRoles.join(' or ')}`,
          requiredRole: allowedRoles.join(' or '),
          yourRole: user.role,
        },
      }, 403);
    }

    await next();
  };
}

export default authorize;
