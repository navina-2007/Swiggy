import { Router } from 'express';
import { z } from 'zod';
import { ALGO_CONSTANTS } from '../../../shared/constants';
import { computeBatchCloseTime } from '../algorithms/batching';
import { getDb, hydrateBatch } from '../db';
import { requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errors';
import { validateBody } from '../middleware/validate';
import { simulateOtherStudentsJoining } from '../simulation/engine';

const router = Router();

router.get('/', (req, res) => {
  const db = getDb();
  const campusId = String(req.query.campus || 'campus-1');
  const rows = db
    .prepare(
      `SELECT * FROM batches
       WHERE campus_id = ? AND status IN ('OPEN','LOCKED','PREPARING','PICKED_UP','EN_ROUTE','ARRIVED')
       ORDER BY created_at DESC`,
    )
    .all(campusId) as any[];

  res.json({ batches: rows.map((r) => hydrateBatch(db, r)) });
});

router.get('/:id', (req, res, next) => {
  try {
    const db = getDb();
    const row = db.prepare('SELECT * FROM batches WHERE id = ?').get(req.params.id) as any;
    if (!row) throw new AppError(404, 'NOT_FOUND', 'Batch not found.');
    res.json({ batch: hydrateBatch(db, row) });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/join',
  requireAuth,
  validateBody(
    z.object({
      campusId: z.string().min(1),
      slotTime: z.string().min(1),
      batchId: z.string().optional(),
    }),
  ),
  (req, res, next) => {
    try {
      const { campusId, slotTime, batchId } = req.body;
      const db = getDb();

      const campus = db.prepare('SELECT * FROM campuses WHERE id = ?').get(campusId) as any;
      if (!campus) throw new AppError(404, 'NOT_FOUND', 'Campus not found.');

      let row = batchId
        ? (db.prepare(`SELECT * FROM batches WHERE id = ? AND status = 'OPEN'`).get(batchId) as any)
        : (db
            .prepare(`SELECT * FROM batches WHERE campus_id = ? AND slot_time = ? AND status = 'OPEN' ORDER BY created_at DESC LIMIT 1`)
            .get(campusId, slotTime) as any);

      if (!row) {
        const newId = `batch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const closesAt = computeBatchCloseTime(new Date(), campus.batch_window_min ?? ALGO_CONSTANTS.BATCH_WINDOW_MIN);
        db.prepare(
          `INSERT INTO batches (id, campus_id, slot_time, status, capacity, closes_at, fee_tier, created_at)
           VALUES (?, ?, ?, 'OPEN', ?, ?, ?, ?)`,
        ).run(
          newId,
          campusId,
          slotTime,
          campus.batch_capacity ?? ALGO_CONSTANTS.BATCH_CAPACITY,
          closesAt,
          ALGO_CONSTANTS.BASE_FEE,
          new Date().toISOString(),
        );
        row = db.prepare('SELECT * FROM batches WHERE id = ?').get(newId);
      }

      res.json({ batch: hydrateBatch(db, row) });
    } catch (err) {
      next(err);
    }
  },
);

router.post('/:id/simulate-join', (req, res, next) => {
  try {
    const db = getDb();
    const row = db.prepare('SELECT * FROM batches WHERE id = ?').get(req.params.id) as any;
    if (!row) throw new AppError(404, 'NOT_FOUND', 'Batch not found.');
    if (row.status !== 'OPEN') {
      throw new AppError(400, 'BATCH_NOT_OPEN', 'This batch is already locked or completed.');
    }

    const count = Math.min(4, Math.max(1, Number(req.body?.count ?? 2)));
    const result = simulateOtherStudentsJoining(db, row.id, count);
    const updatedRow = db.prepare('SELECT * FROM batches WHERE id = ?').get(row.id) as any;
    res.json({
      ...result,
      batch: hydrateBatch(db, updatedRow),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
