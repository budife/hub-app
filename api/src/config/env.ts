import dotenv from 'dotenv';
import path from 'path';

// Load .env from project root
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

// Required env vars
interface EnvConfig {
  env: string;
  port: number;
  db: {
    host: string;
    port: number;
    database: string;
    user: string;
    password: string;
  };
  frontendUrl: string | undefined;
  jwtSecret: string;
  jwtAccessExpiry: number;
  jwtRefreshExpiry: number;
  storageRoot: string;
  defaultAdminPassword: string;
  google: {
    clientId?: string;
    clientSecret?: string;
    callbackUrl?: string;
  };
  isDev: boolean;
  isProd: boolean;
}

const requiredEnvVars = [
  'NODE_ENV',
  'PORT',
  'DB_HOST',
  'DB_PORT',
  'DB_NAME',
  'DB_USER',
  'DB_PASSWORD',
  'FRONTEND_URL',
] as const;

const missing = requiredEnvVars.filter((key) => !process.env[key]);
if (missing.length > 0) {
  console.error(`Missing required environment variables: ${missing.join(', ')}`);
  process.exit(1);
}

const env = process.env as Record<string, string | undefined>;

const config: EnvConfig = {
  env: env.NODE_ENV || 'development',
  port: parseInt(env.PORT, 10) || 3001,
  db: {
    host: env.DB_HOST!,
    port: parseInt(env.DB_PORT, 10) || 5432,
    database: env.DB_NAME!,
    user: env.DB_USER!,
    password: env.DB_PASSWORD!,
  },
  frontendUrl: env.FRONTEND_URL!,
  jwtSecret: env.JWT_SECRET!,
  jwtAccessExpiry: parseInt(env.JWT_ACCESS_EXPIRY, 10) || 900,
  jwtRefreshExpiry: parseInt(env.JWT_REFRESH_EXPIRY, 10) || 604800,
  storageRoot: env.STORAGE_ROOT!,
  defaultAdminPassword: env.DEFAULT_ADMIN_PASSWORD!,
  google: {
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
    callbackUrl: env.GOOGLE_CALLBACK_URL,
  },
  isDev: env.NODE_ENV === 'development',
  isProd: env.NODE_ENV === 'production',
};

export default config;
