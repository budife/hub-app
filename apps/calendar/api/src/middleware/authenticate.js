const { verifyAccessToken } = require('../utils/tokens');

function authenticate(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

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

module.exports = authenticate;