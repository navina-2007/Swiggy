import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

export const config = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  jwtSecret: process.env.JWT_SECRET || 'campus-pool-dev-secret-change-in-production',
  databasePath: process.env.DATABASE_PATH || path.resolve(process.cwd(), 'data', 'campus-pool.db'),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
};
