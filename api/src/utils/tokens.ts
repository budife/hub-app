import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import config from '../config/env';

function generateAccessToken(user) {
  const payload = {
    sub: user.id,
    username: user.username,
    role: user.role,
  };
  return jwt.sign(payload, config.jwtSecret, {
    expiresIn: config.jwtAccessExpiry,
  });
}

function generateRefreshToken(user) {
  const payload = {
    sub: user.id,
    jti: crypto.randomUUID(),
  };
  return jwt.sign(payload, config.jwtSecret, {
    expiresIn: config.jwtRefreshExpiry,
  });
}

function verifyAccessToken(token) {
  return jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
}

function verifyRefreshToken(token) {
  return jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export { generateAccessToken, generateRefreshToken, verifyAccessToken, verifyRefreshToken, hashToken };
export default { generateAccessToken, generateRefreshToken, verifyAccessToken, verifyRefreshToken, hashToken };