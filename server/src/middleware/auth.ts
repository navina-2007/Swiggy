import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { getDb } from '../db';
import { AppError } from './errors';

export const AUTH_COOKIE_NAME = 'cp_token';

export interface AuthedRequest extends Request {
  userId?: string;
}

export function signToken(userId: string, rememberMe = true): string {
  return jwt.sign({ sub: userId }, config.jwtSecret, {
    expiresIn: rememberMe ? '7d' : '1d',
  });
}

export function setAuthCookie(res: Response, token: string, rememberMe = true): void {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: config.isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: rememberMe ? 7 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000,
  });
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: config.isProd,
    sameSite: 'lax',
    path: '/',
  });
}

function extractUserId(req: Request): string | null {
  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (!token) return null;
  try {
    const payload = jwt.verify(token, config.jwtSecret) as { sub?: string };
    return payload.sub ?? null;
  } catch {
    return null;
  }
}

export function requireAuth(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const userId = extractUserId(req);
  if (!userId) {
    next(new AppError(401, 'UNAUTHORIZED', 'Please sign in to continue.'));
    return;
  }
  const db = getDb();
  const exists = db.prepare('SELECT id FROM users WHERE id = ?').get(userId);
  if (!exists) {
    next(new AppError(401, 'UNAUTHORIZED', 'Your session expired. Please sign in again.'));
    return;
  }
  req.userId = userId;
  next();
}

export function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const userId = extractUserId(req);
  if (userId) req.userId = userId;
  next();
}
