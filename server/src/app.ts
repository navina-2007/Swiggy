import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import fs from 'fs';
import helmet from 'helmet';
import path from 'path';
import pinoHttp from 'pino-http';
import { config } from './config';
import { getDb } from './db';
import { logger } from './logger';
import { errorHandler, notFoundHandler } from './middleware/errors';
import artRoutes from './routes/art';
import authRoutes from './routes/auth';
import batchRoutes from './routes/batches';
import campusRoutes from './routes/campuses';
import demoControlsRoutes from './routes/demoControls';
import groupCartRoutes from './routes/groupCarts';
import notificationRoutes from './routes/notifications';
import orderRoutes from './routes/orders';
import profileRoutes from './routes/profile';
import restaurantRoutes from './routes/restaurants';
import rewardRoutes from './routes/rewards';
import riderRoutes from './routes/rider';
import searchRoutes from './routes/search';
import voucherRoutes from './routes/vouchers';

export function createApp() {
  const app = express();

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    }),
  );

  if (!config.isProd) {
    app.use(
      cors({
        origin: config.clientOrigin,
        credentials: true,
      }),
    );
  }

  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  if (process.env.NODE_ENV !== 'test') {
    app.use(
      pinoHttp({
        logger,
        autoLogging: {
          ignore: (req) => req.url?.startsWith('/api/art/') || req.url?.startsWith('/images/') || req.url === '/api/health',
        },
      }),
    );
  }

  app.get('/api/health', (_req, res) => {
    try {
      const db = getDb();
      db.prepare('SELECT 1').get();
      res.json({ ok: true, service: 'campus-pool', timestamp: new Date().toISOString() });
    } catch {
      res.status(500).json({ ok: false });
    }
  });

  app.use('/api/art', artRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/profile', profileRoutes);
  app.use('/api/account', profileRoutes);
  app.use('/api/campuses', campusRoutes);
  app.use('/api/restaurants', restaurantRoutes);
  app.use('/api/search', searchRoutes);
  app.use('/api/batches', batchRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/vouchers', voucherRoutes);
  app.use('/api/rider', riderRoutes);
  app.use('/api/rewards', rewardRoutes);
  app.get('/api/leaderboard', (req, res, next) => {
    req.url = '/leaderboard' + (req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '');
    rewardRoutes(req, res, next);
  });
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/group-carts', groupCartRoutes);
  app.use('/api', demoControlsRoutes);

  // Unknown /api routes return JSON 404
  app.use('/api', notFoundHandler);

  // Production SPA static serving from root dist/
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
