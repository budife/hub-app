import { verifyAccessToken } from '../utils/tokens';

function authenticate(req: any, res: any, next: any) {
  const token = req.cookies?.access_token || (req.headers['authorization'] && req.headers['authorization'].split(' ')[1]);

  if (!token) {
    return res.status(401).json({
      error: { code: 'UNAUTHORIZED', message: 'Access token required' },
    });
  }

  try {
    const decoded = verifyAccessToken(token);
    req.user = decoded;
    next();
  } catch {
    return res.status(403).json({
      error: { code: 'FORBIDDEN', message: 'Invalid or expired token' },
    });
  }
}

export default authenticate;
