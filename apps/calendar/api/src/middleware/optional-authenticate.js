const { verifyAccessToken } = require('../utils/tokens');

function optionalAuthenticate(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    // No token → unauthenticated, but still proceed
    req.user = null;
    return next();
  }

  try {
    const decoded = verifyAccessToken(token);
    req.user = decoded;
  } catch {
    // Invalid token → treat as unauthenticated, still proceed
    req.user = null;
  }

  next();
}

module.exports = optionalAuthenticate;