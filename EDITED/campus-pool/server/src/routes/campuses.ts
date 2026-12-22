import { Router } from 'express';
import { buildAllSlotStatuses } from '../algorithms/slots';
import { getDb, getDemoNow, hydrateBatch, mapCampus, mapDropPoint } from '../db';
import { optionalAuth, type AuthedRequest } from '../middleware/auth';
import { AppError } from '../middleware/errors';

const router = Router();

router.get('/', (req, res) => {
  const db = getDb();
  const q = String(req.query.q || '').trim().toLowerCase();
  const rows = db.prepare('SELECT * FROM campuses ORDER BY distance_from_city_km ASC').all() as any[];
  const campuses = rows
    .map(mapCampus)
    .filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.shortName.toLowerCase().includes(q),
    );
  res.json({ campuses });
});

router.get('/:id/slots', optionalAuth, (req: AuthedRequest, res, next) => {
  try {
    const db = getDb();
    const row = db.prepare('SELECT * FROM campuses WHERE id = ?').get(req.params.id) as any;
    if (!row) throw new AppError(404, 'NOT_FOUND', 'Campus not found.');
    const campus = mapCampus(row);
    const demoNow = getDemoNow(db);

    const openBatches = db
      .prepare(`SELECT * FROM batches WHERE campus_id = ? AND status = 'OPEN'`)
      .all(campus.id) as any[];
    const hydrated = openBatches.map((b) => hydrateBatch(db, b, req.userId));

    const slotMeta = buildAllSlotStatuses(demoNow);
    const slots = slotMeta.map((sm) => {
      const batch =
        hydrated.find((b) => b.slotTime === sm.slotTime && b.slotDate === sm.slotDate) ?? null;
      const status: 'OPEN' | 'FILLING' | 'CLOSED' = !sm.isOpen
        ? 'CLOSED'
        : batch && batch.orderCount >= 4
          ? 'FILLING'
          : 'OPEN';
      return {
        ...sm,
        status,
        batch,
      };
    });

    res.json({ campus, demoNowIso: demoNow.toISOString(), slots });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/drop-points', (req, res, next) => {
  try {
    const db = getDb();
    const campus = db.prepare('SELECT id FROM campuses WHERE id = ?').get(req.params.id);
    if (!campus) throw new AppError(404, 'NOT_FOUND', 'Campus not found.');
    const rows = db.prepare('SELECT * FROM drop_points WHERE campus_id = ? LIMIT 1').all(req.params.id) as any[];
    res.json({ dropPoints: rows.map(mapDropPoint) });
  } catch (err) {
    next(err);
  }
});

export default router;
