import { Router } from 'express';
import { ALGO_CONSTANTS } from '../../../shared/constants';
import { getDb } from '../db';
import { AuthedRequest, requireAuth } from '../middleware/auth';

const router = Router();

/**
 * Private student rewards & savings wallet — strictly scoped to req.userId from JWT.
 */
router.get('/', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const profile = db
    .prepare('SELECT points, tier, referral_code, campus_id FROM student_profiles WHERE user_id = ?')
    .get(req.userId) as any;
  const history = db
    .prepare(`SELECT * FROM rewards WHERE user_id = ? ORDER BY created_at DESC LIMIT 30`)
    .all(req.userId) as any[];

  const orders = db
    .prepare(`SELECT delivery_fee, discount, created_at FROM orders WHERE user_id = ? AND status != 'CANCELLED'`)
    .all(req.userId) as { delivery_fee: number; discount: number; created_at: string }[];

  const soloFee = Math.round(ALGO_CONSTANTS.BASE_FEE * ALGO_CONSTANTS.SOLO_MULTIPLIER);
  const totalSaved = orders.reduce((acc, o) => acc + Math.max(0, soloFee - o.delivery_fee), 0);
  const points = profile?.points ?? 0;
  const tier = points >= 750 ? 'Gold' : points >= 300 ? 'Silver' : 'Bronze';
  const nextTier = tier === 'Bronze' ? 'Silver' : tier === 'Silver' ? 'Gold' : null;
  const pointsToNext = tier === 'Bronze' ? 300 - points : tier === 'Silver' ? 750 - points : 0;

  res.json({
    points,
    tier,
    nextTier,
    pointsToNext: Math.max(0, pointsToNext),
    referralCode: profile?.referral_code || 'POOL100',
    totalSaved,
    weeklyStreak: Math.min(7, Math.max(1, orders.length)),
    history: history.map((h) => ({
      id: h.id,
      userId: h.user_id,
      type: h.type,
      points: h.points,
      note: h.note,
      createdAt: h.created_at,
    })),
  });
});

/**
 * Privacy-safe anonymised campus impact summary — NEVER exposes any other user's name,
 * userId, hostel, phone, college ID, or individual order count/savings.
 */
router.get('/leaderboard', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const profile = db
    .prepare('SELECT campus_id FROM student_profiles WHERE user_id = ?')
    .get(req.userId!) as { campus_id: string } | undefined;
  const campusId = profile?.campus_id || String(req.query.campus || 'campus-1');

  const stats = db
    .prepare(
      `SELECT COUNT(o.id) as total_orders,
              COALESCE(SUM(CASE WHEN o.delivery_fee < 78 THEN 78 - o.delivery_fee ELSE 0 END), 0) as total_saved
       FROM orders o
       JOIN batches b ON b.id = o.batch_id
       WHERE b.campus_id = ? AND o.status != 'CANCELLED'`,
    )
    .get(campusId) as { total_orders: number; total_saved: number };

  const activeBatches = (
    db
      .prepare(`SELECT COUNT(*) as c FROM batches WHERE campus_id = ? AND status IN ('OPEN','LOCKED','PREPARING','PICKED_UP','EN_ROUTE')`)
      .get(campusId) as { c: number }
  ).c;

  res.json({
    campusImpact: {
      totalPooledOrders: stats.total_orders,
      estimatedCampusSavings: stats.total_saved,
      activeBatches,
      note: 'Anonymised campus aggregate — individual student data is private.',
    },
    leaderboard: [],
  });
});

export default router;
