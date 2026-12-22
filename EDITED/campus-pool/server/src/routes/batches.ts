import { Router } from 'express';
import { z } from 'zod';
import { ALGO_CONSTANTS } from '../../../shared/constants';
import { computeBatchCloseTime } from '../algorithms/batching';
import { isSlotOpen, type SlotDateOption } from '../algorithms/slots';
import { getDb, getDemoNow, hydrateBatch } from '../db';
import { optionalAuth, requireAuth, type AuthedRequest } from '../middleware/auth';
import { AppError } from '../middleware/errors';
import { validateBody } from '../middleware/validate';
import { simulateOtherStudentsJoining } from '../simulation/engine';

const router = Router();

router.get('/', optionalAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  let campusId = req.query.campus ? String(req.query.campus) : '';
  if (req.userId && !campusId) {
    const prof = db
      .prepare('SELECT campus_id FROM student_profiles WHERE user_id = ?')
      .get(req.userId) as { campus_id: string } | undefined;
    campusId = prof?.campus_id || 'campus-1';
  }
  if (!campusId) campusId = 'campus-1';

  const rows = db
    .prepare(
      `SELECT * FROM batches
       WHERE campus_id = ? AND status IN ('OPEN','LOCKED','PREPARING','PICKED_UP','EN_ROUTE','ARRIVED')
       ORDER BY created_at DESC`,
    )
    .all(campusId) as any[];

  res.json({ batches: rows.map((r) => hydrateBatch(db, r, req.userId)) });
});

router.get('/:id', optionalAuth, (req: AuthedRequest, res, next) => {
  try {
    const db = getDb();
    const row = db.prepare('SELECT * FROM batches WHERE id = ?').get(req.params.id) as any;
    if (!row) throw new AppError(404, 'NOT_FOUND', 'Batch not found.');
    // Strict privacy: hydrateBatch only returns anonymised Order #1, Order #2 labels
    res.json({ batch: hydrateBatch(db, row, req.userId) });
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
      slotDate: z.enum(['today', 'tomorrow']).optional().default('today'),
      slotTime: z.string().min(1),
      batchId: z.string().optional(),
    }),
  ),
  (req: AuthedRequest, res, next) => {
    try {
      const { campusId, slotDate, slotTime, batchId } = req.body;
      const db = getDb();

      const campus = db.prepare('SELECT * FROM campuses WHERE id = ?').get(campusId) as any;
      if (!campus) throw new AppError(404, 'NOT_FOUND', 'Campus not found.');

      const demoNow = getDemoNow(db);
      if (!isSlotOpen(slotTime, slotDate as SlotDateOption, demoNow)) {
        throw new AppError(
          400,
          'SLOT_CLOSED',
          `Ordering cutoff (${ALGO_CONSTANTS.SLOT_CUTOFF_MIN} min before ${slotTime}) has passed for ${slotDate}.`,
        );
      }

      let row = batchId
        ? (db
            .prepare(`SELECT * FROM batches WHERE id = ? AND campus_id = ? AND status = 'OPEN'`)
            .get(batchId, campusId) as any)
        : (db
            .prepare(
              `SELECT * FROM batches WHERE campus_id = ? AND slot_time = ? AND slot_date = ? AND status = 'OPEN' ORDER BY created_at DESC LIMIT 1`,
            )
            .get(campusId, slotTime, slotDate) as any);

      if (!row) {
        const newId = `batch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const closesAt = computeBatchCloseTime(
          demoNow,
          campus.batch_window_min ?? ALGO_CONSTANTS.BATCH_WINDOW_MIN,
        );
        db.prepare(
          `INSERT INTO batches (id, campus_id, slot_time, slot_date, status, capacity, closes_at, fee_tier, created_at)
           VALUES (?, ?, ?, ?, 'OPEN', ?, ?, ?, ?)`,
        ).run(
          newId,
          campusId,
          slotTime,
          slotDate,
          campus.batch_capacity ?? ALGO_CONSTANTS.BATCH_CAPACITY,
          closesAt,
          ALGO_CONSTANTS.BASE_FEE,
          new Date().toISOString(),
        );
        row = db.prepare('SELECT * FROM batches WHERE id = ?').get(newId);
      }

      res.json({ batch: hydrateBatch(db, row, req.userId) });
    } catch (err) {
      next(err);
    }
  },
);

router.post('/:id/simulate-join', requireAuth, (req: AuthedRequest, res, next) => {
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
      batch: hydrateBatch(db, updatedRow, req.userId),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
