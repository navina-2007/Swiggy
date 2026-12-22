import { Router } from 'express';
import { z } from 'zod';
import { ALGO_CONSTANTS } from '../../../shared/constants';
import { profileUpdateSchema } from '../../../shared/schemas';
import { getDb, mapCampus, mapProfile, mapUser } from '../db';
import { AuthedRequest, clearAuthCookie, requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errors';
import { validateBody } from '../middleware/validate';

const router = Router();

function computeUserStats(db: ReturnType<typeof getDb>, userId: string) {
  const soloFee = Math.round(ALGO_CONSTANTS.BASE_FEE * ALGO_CONSTANTS.SOLO_MULTIPLIER);
  const orders = db
    .prepare(`SELECT delivery_fee, mode, status FROM orders WHERE user_id = ? AND status != 'CANCELLED'`)
    .all(userId) as { delivery_fee: number; mode: string; status: string }[];

  const ordersCount = orders.length;
  const totalSaved = orders.reduce((acc, o) => acc + Math.max(0, soloFee - o.delivery_fee), 0);
  const pooledOrders = orders.filter((o) => o.mode !== 'SOLO').length;
  const kmSaved = Number((pooledOrders * 18.4).toFixed(1));
  const co2SavedKg = Number((kmSaved * 0.12).toFixed(1));

  return {
    ordersCount,
    totalSaved,
    kmSaved,
    co2SavedKg,
  };
}

router.get('/', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId);
  const profileRow = db.prepare('SELECT * FROM student_profiles WHERE user_id = ?').get(req.userId) as any;
  const campusRow = profileRow?.campus_id
    ? db.prepare('SELECT * FROM campuses WHERE id = ?').get(profileRow.campus_id)
    : null;

  res.json({
    user: mapUser(userRow),
    profile: profileRow ? mapProfile(profileRow) : null,
    campus: campusRow ? mapCampus(campusRow) : null,
    stats: computeUserStats(db, req.userId!),
  });
});

router.patch('/', requireAuth, validateBody(profileUpdateSchema), (req: AuthedRequest, res, next) => {
  try {
    const db = getDb();
    const data = req.body;

    if (data.campusId) {
      const campusExists = db.prepare('SELECT id FROM campuses WHERE id = ?').get(data.campusId);
      if (!campusExists) {
        throw new AppError(400, 'INVALID_CAMPUS', 'Selected campus does not exist.');
      }
    }

    const tx = db.transaction(() => {
      if (data.name !== undefined || data.phone !== undefined) {
        const currentUser = db.prepare('SELECT name, phone FROM users WHERE id = ?').get(req.userId) as any;
        db.prepare('UPDATE users SET name = ?, phone = ? WHERE id = ?').run(
          data.name ?? currentUser.name,
          data.phone ?? currentUser.phone,
          req.userId,
        );
      }

      const cur = db.prepare('SELECT * FROM student_profiles WHERE user_id = ?').get(req.userId) as any;
      if (cur) {
        db.prepare(
          `UPDATE student_profiles
           SET campus_id = ?, college_id_number = ?, hostel = ?, room = ?, diet = ?, budget_min = ?, budget_max = ?,
               cuisines_json = ?, onboarded = ?, notify_batch_closing = ?, notify_fee_drop = ?, notify_rider_updates = ?
           WHERE user_id = ?`,
        ).run(
          data.campusId ?? cur.campus_id,
          data.collegeIdNumber !== undefined ? data.collegeIdNumber.trim().toUpperCase() : cur.college_id_number,
          data.hostel ?? cur.hostel,
          data.room ?? cur.room,
          data.diet ?? cur.diet,
          data.budgetMin ?? cur.budget_min,
          data.budgetMax ?? cur.budget_max,
          data.cuisines ? JSON.stringify(data.cuisines) : cur.cuisines_json,
          data.onboarded !== undefined ? (data.onboarded ? 1 : 0) : cur.onboarded,
          data.notifyBatchClosing !== undefined ? (data.notifyBatchClosing ? 1 : 0) : cur.notify_batch_closing,
          data.notifyFeeDrop !== undefined ? (data.notifyFeeDrop ? 1 : 0) : cur.notify_fee_drop,
          data.notifyRiderUpdates !== undefined ? (data.notifyRiderUpdates ? 1 : 0) : cur.notify_rider_updates,
          req.userId,
        );
      }
    });
    tx();

    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId);
    const profileRow = db.prepare('SELECT * FROM student_profiles WHERE user_id = ?').get(req.userId) as any;
    const campusRow = profileRow?.campus_id
      ? db.prepare('SELECT * FROM campuses WHERE id = ?').get(profileRow.campus_id)
      : null;

    res.json({
      user: mapUser(userRow),
      profile: profileRow ? mapProfile(profileRow) : null,
      campus: campusRow ? mapCampus(campusRow) : null,
      stats: computeUserStats(db, req.userId!),
    });
  } catch (err) {
    next(err);
  }
});

const avatarSchema = z.object({
  avatarUrl: z.string().min(1).max(1_500_000),
});

router.post('/avatar', requireAuth, validateBody(avatarSchema), (req: AuthedRequest, res) => {
  const db = getDb();
  db.prepare('UPDATE users SET avatar_url = ? WHERE id = ?').run(req.body.avatarUrl, req.userId);
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId);
  res.json({ user: mapUser(userRow) });
});

router.delete('/', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  db.prepare('DELETE FROM users WHERE id = ?').run(req.userId);
  clearAuthCookie(res);
  res.json({ deleted: true });
});

export default router;
