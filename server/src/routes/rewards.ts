import { Router } from 'express';
import { getDb } from '../db';
import { AuthedRequest, requireAuth } from '../middleware/auth';

const router = Router();

router.get('/', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const profile = db.prepare('SELECT points, tier, referral_code, campus_id FROM student_profiles WHERE user_id = ?').get(req.userId) as any;
  const history = db
    .prepare(`SELECT * FROM rewards WHERE user_id = ? ORDER BY created_at DESC LIMIT 30`)
    .all(req.userId) as any[];

  const orders = db
    .prepare(`SELECT delivery_fee, created_at FROM orders WHERE user_id = ? AND status != 'CANCELLED'`)
    .all(req.userId) as { delivery_fee: number; created_at: string }[];

  const totalSaved = orders.reduce((acc, o) => acc + Math.max(0, 78 - o.delivery_fee), 0);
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

router.get('/leaderboard', (req, res) => {
  const db = getDb();
  const campusId = req.query.campus ? String(req.query.campus) : null;

  const rows = db
    .prepare(
      `SELECT u.id as user_id, u.name, u.avatar_url, sp.hostel, sp.points, sp.tier, sp.campus_id,
              COUNT(o.id) as orders_count,
              COALESCE(SUM(MAX(0, 78 - o.delivery_fee)), 0) as total_saved
       FROM users u
       JOIN student_profiles sp ON sp.user_id = u.id
       LEFT JOIN orders o ON o.user_id = u.id AND o.status != 'CANCELLED'
       ${campusId ? 'WHERE sp.campus_id = ?' : ''}
       GROUP BY u.id
       ORDER BY sp.points DESC, total_saved DESC
       LIMIT 15`,
    )
    .all(...(campusId ? [campusId] : [])) as any[];

  const leaderboard = rows.map((r, idx) => ({
    rank: idx + 1,
    userId: r.user_id,
    name: r.name,
    avatarUrl: r.avatar_url,
    hostel: r.hostel,
    points: r.points,
    tier: r.tier,
    totalSaved: r.total_saved,
    ordersCount: r.orders_count,
  }));

  res.json({ leaderboard });
});

export default router;
