const dotenv = require('dotenv');
const path = require('path');

// Load .env from project root
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

// Phase 2: only require DB and FRONTEND_URL for health check
// JWT-related vars will be required when auth routes are implemented
const requiredEnvVars = [
  'NODE_ENV',
  'PORT',
  'DB_HOST',
  'DB_PORT',
  'DB_NAME',
  'DB_USER',
  'DB_PASSWORD',
  'FRONTEND_URL',
];

const missing = requiredEnvVars.filter((key) => !process.env[key]);
if (missing.length > 0) {
  console.error(`Missing required environment variables: ${missing.join(', ')}`);
  process.exit(1);
}

const config = {
  env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT, 10) || 3001,
  db: {
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT, 10) || 5432,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  },
  frontendUrl: process.env.FRONTEND_URL,
  jwtSecret: process.env.JWT_SECRET || 'dev-secret',
  jwtAccessExpiry: parseInt(process.env.JWT_ACCESS_EXPIRY, 10) || 900,
  jwtRefreshExpiry: parseInt(process.env.JWT_REFRESH_EXPIRY, 10) || 604800,
  storageRoot: process.env.STORAGE_ROOT || './uploads',
  defaultAdminPassword: process.env.DEFAULT_ADMIN_PASSWORD || 'change-me-local',
  isDev: process.env.NODE_ENV === 'development',
  isProd: process.env.NODE_ENV === 'production',
};

module.exports = config;