import bcrypt from 'bcrypt';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { loginSchema, signupSchema, verifyOtpSchema } from '../../../shared/schemas';
import { getDb, mapCampus, mapProfile, mapUser } from '../db';
import { AuthedRequest, clearAuthCookie, requireAuth, setAuthCookie, signToken } from '../middleware/auth';
import { AppError } from '../middleware/errors';
import { validateBody } from '../middleware/validate';
import { createNotification } from '../simulation/engine';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many authentication attempts. Please wait a few minutes and try again.',
    },
  },
});

router.post('/signup', authLimiter, validateBody(signupSchema), async (req, res, next) => {
  try {
    const { name, email, phone, password, campusId, collegeIdNumber } = req.body;
    const db = getDb();
    const existing = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(email);
    if (existing) {
      throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists.', {
        email: 'Already registered',
      });
    }

    const campusRow = db.prepare('SELECT * FROM campuses WHERE id = ?').get(campusId) as any;
    if (!campusRow) {
      throw new AppError(400, 'INVALID_CAMPUS', 'Please select a valid college campus.', {
        campusId: 'Invalid college selected',
      });
    }

    const userId = `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const hash = await bcrypt.hash(password, 10);
    const createdAt = new Date().toISOString();
    const avatarSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const referralCode = `CP${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO users (id, name, email, phone, password_hash, avatar_url, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run(userId, name, email.toLowerCase(), phone, hash, `/api/art/avatar/${avatarSlug}.svg`, createdAt);

      db.prepare(
        `INSERT INTO student_profiles (user_id, campus_id, college_id_number, hostel, room, diet, budget_min, budget_max, cuisines_json, points, tier, onboarded, referral_code)
         VALUES (?, ?, ?, 'Hostel A', '101', 'veg', 100, 300, '[]', 100, 'Bronze', 0, ?)`,
      ).run(userId, campusId, collegeIdNumber.trim().toUpperCase(), referralCode);

      db.prepare(
        `INSERT INTO rewards (id, user_id, type, points, note, created_at)
         VALUES (?, ?, 'BONUS', 100, 'Welcome to Campus Pool!', ?)`,
      ).run(`rew-${Date.now()}`, userId, createdAt);
    });
    tx();

    createNotification(
      db,
      userId,
      'WELCOME',
      'Welcome to Campus Pool!',
      `Verified for ${campusRow.short_name}. Join your 12:30 PM or 7:00 PM Main Gate batch to unlock ₹9 delivery.`,
    );

    const token = signToken(userId, true);
    setAuthCookie(res, token, true);

    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    const profileRow = db.prepare('SELECT * FROM student_profiles WHERE user_id = ?').get(userId);

    res.status(201).json({
      user: mapUser(userRow),
      profile: mapProfile(profileRow),
      campus: mapCampus(campusRow),
      otpRequired: true,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/verify-otp', authLimiter, validateBody(verifyOtpSchema), (req, res, next) => {
  try {
    const { email } = req.body;
    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)').get(email) as any;
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'No account found for that email.');
    }
    const token = signToken(user.id, true);
    setAuthCookie(res, token, true);
    res.json({ verified: true, user: mapUser(user) });
  } catch (err) {
    next(err);
  }
});

router.post('/login', authLimiter, validateBody(loginSchema), async (req, res, next) => {
  try {
    const { email, password, rememberMe, campusId, collegeIdNumber } = req.body;
    const db = getDb();
    const userRow = db.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)').get(email) as any;
    if (!userRow) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    const ok = await bcrypt.compare(password, userRow.password_hash);
    if (!ok) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    if (campusId) {
      const campusExists = db.prepare('SELECT id FROM campuses WHERE id = ?').get(campusId);
      if (!campusExists) {
        throw new AppError(400, 'INVALID_CAMPUS', 'Selected college campus does not exist.');
      }
      db.prepare(
        `UPDATE student_profiles SET campus_id = ?, college_id_number = COALESCE(NULLIF(?, ''), college_id_number) WHERE user_id = ?`,
      ).run(campusId, collegeIdNumber ? collegeIdNumber.trim().toUpperCase() : '', userRow.id);
    }

    const token = signToken(userRow.id, rememberMe);
    setAuthCookie(res, token, rememberMe);

    const profileRow = db.prepare('SELECT * FROM student_profiles WHERE user_id = ?').get(userRow.id) as any;
    const campusRow = profileRow?.campus_id
      ? db.prepare('SELECT * FROM campuses WHERE id = ?').get(profileRow.campus_id)
      : null;

    res.json({
      user: mapUser(userRow),
      profile: profileRow ? mapProfile(profileRow) : null,
      campus: campusRow ? mapCampus(campusRow) : null,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req: AuthedRequest, res, next) => {
  try {
    const db = getDb();
    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId);
    if (!userRow) throw new AppError(401, 'UNAUTHORIZED', 'User not found.');
    const profileRow = db.prepare('SELECT * FROM student_profiles WHERE user_id = ?').get(req.userId) as any;
    const campusRow = profileRow?.campus_id
      ? db.prepare('SELECT * FROM campuses WHERE id = ?').get(profileRow.campus_id)
      : null;

    res.json({
      user: mapUser(userRow),
      profile: profileRow ? mapProfile(profileRow) : null,
      campus: campusRow ? mapCampus(campusRow) : null,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
