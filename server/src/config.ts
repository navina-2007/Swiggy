import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

const isProd = process.env.NODE_ENV === 'production';
const jwtSecretFromEnv = process.env.JWT_SECRET;

if (isProd && (!jwtSecretFromEnv || jwtSecretFromEnv.includes('change-in-production'))) {
  console.warn(
    '[Campus Pool] WARNING: JWT_SECRET is not set to a strong production secret. Configure JWT_SECRET in your environment.',
  );
}

export const config = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  jwtSecret: jwtSecretFromEnv || (isProd ? `ephemeral-${process.pid}-${Date.now()}` : 'campus-pool-local-dev-key'),
  databasePath: process.env.DATABASE_PATH || path.resolve(process.cwd(), 'data', 'campus-pool.db'),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
};
