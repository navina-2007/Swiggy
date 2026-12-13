import { Router } from 'express';
import { ALGO_CONSTANTS, COUPONS } from '../../../shared/constants';
import { checkoutSchema, reviewSchema } from '../../../shared/schemas';
import type { MenuItemOptionGroup } from '../../../shared/types';
import { computeBatchCloseTime } from '../algorithms/batching';
import { calculateDeliveryPricing, getDynamicFee } from '../algorithms/pricing';
import { assignBestRider } from '../algorithms/riderAssignment';
import { optimiseRoute } from '../algorithms/routing';
import { getDb, hydrateBatch, hydrateOrder } from '../db';
import { AuthedRequest, requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errors';
import { validateBody } from '../middleware/validate';
import {
  broadcastOrderUpdate,
  buildTrackingPayload,
  createNotification,
  lockAndRouteBatch,
  subscribeOrderStream,
} from '../simulation/engine';

const router = Router();

function computeOptionDelta(optionGroups: MenuItemOptionGroup[], selected: Record<string, string[]>): number {
  let delta = 0;
  for (const group of optionGroups) {
    const chosen = selected[group.name] ?? [];
    for (const label of chosen) {
      const match = group.choices.find((c) => c.label === label);
      if (match) delta += match.priceDelta;
    }
  }
  return delta;
}

router.post('/', requireAuth, validateBody(checkoutSchema), (req: AuthedRequest, res, next) => {
  try {
    const db = getDb();
    const userId = req.userId!;
    const body = req.body;

    const campus = db.prepare('SELECT * FROM campuses WHERE id = ?').get(body.campusId) as any;
    if (!campus) throw new AppError(400, 'INVALID_CAMPUS', 'Selected campus was not found.');

    // Recompute item totals strictly on the server
    const resolvedItems: Array<{
      menuItemId: string;
      restaurantId: string;
      restaurantName: string;
      lat: number;
      lng: number;
      prepTimeMin: number;
      qty: number;
      options: Record<string, string[]>;
      unitPrice: number;
    }> = [];

    const uniqueRestaurants = new Set<string>();
    let subtotal = 0;

    for (const itemReq of body.items) {
      const menuRow = db
        .prepare(
          `SELECT m.*, r.name as restaurant_name, r.lat, r.lng, r.prep_time_min
           FROM menu_items m
           JOIN restaurants r ON r.id = m.restaurant_id
           WHERE m.id = ?`,
        )
        .get(itemReq.menuItemId) as any;

      if (!menuRow) {
        throw new AppError(400, 'INVALID_ITEM', `Menu item ${itemReq.menuItemId} does not exist.`);
      }

      const optionGroups: MenuItemOptionGroup[] = JSON.parse(menuRow.options_json || '[]');
      const delta = computeOptionDelta(optionGroups, itemReq.options || {});
      const unitPrice = menuRow.price + delta;

      uniqueRestaurants.add(menuRow.restaurant_id);
      subtotal += unitPrice * itemReq.qty;
      resolvedItems.push({
        menuItemId: menuRow.id,
        restaurantId: menuRow.restaurant_id,
        restaurantName: menuRow.restaurant_name,
        lat: menuRow.lat,
        lng: menuRow.lng,
        prepTimeMin: menuRow.prep_time_min,
        qty: itemReq.qty,
        options: itemReq.options || {},
        unitPrice,
      });
    }

    if (body.mode !== 'SOLO' && uniqueRestaurants.size > ALGO_CONSTANTS.MAX_PICKUPS_PER_TRIP) {
      throw new AppError(
        400,
        'TOO_MANY_RESTAURANTS',
        `A pooled batch can pick up from at most ${ALGO_CONSTANTS.MAX_PICKUPS_PER_TRIP} restaurants.`,
      );
    }

    // Validate drop point if selected
    let dropPoint: any = null;
    if (body.dropPointId) {
      dropPoint = db
        .prepare('SELECT * FROM drop_points WHERE id = ? AND campus_id = ?')
        .get(body.dropPointId, body.campusId);
      if (!dropPoint) {
        throw new AppError(400, 'INVALID_DROP_POINT', 'Invalid drop point for selected campus.');
      }
    }

    // Coupon + reward points discount
    let discount = 0;
    if (body.couponCode) {
      const coupon = COUPONS[body.couponCode.toUpperCase()];
      if (coupon && subtotal >= coupon.minSubtotal) {
        discount += coupon.discountFlat;
      }
    }

    let pointsUsed = 0;
    if (body.redeemPoints > 0) {
      const profile = db.prepare('SELECT points FROM student_profiles WHERE user_id = ?').get(userId) as any;
      const available = profile?.points ?? 0;
      const usablePoints = Math.min(available, body.redeemPoints);
      const rupeeValue = Math.floor(usablePoints / 10);
      const maxDiscount = Math.floor(subtotal * 0.5);
      const appliedRupees = Math.min(rupeeValue, Math.max(0, maxDiscount - discount));
      if (appliedRupees > 0) {
        discount += appliedRupees;
        pointsUsed = appliedRupees * 10;
      }
    }

    const orderId = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const tax = Math.round(subtotal * ALGO_CONSTANTS.TAX_RATE);

    let batchId: string | null = null;
    let shouldLockImmediately = false;
    let oldBatchFee: number | null = null;
    let newBatchFee: number | null = null;
    let deliveryFee = 0;
    let total = 0;

    const tx = db.transaction(() => {
      let existingCount = 0;
      let batchCap = campus.batch_capacity ?? ALGO_CONSTANTS.BATCH_CAPACITY;

      if (body.mode !== 'SOLO') {
        let batchRow = body.batchId
          ? (db.prepare(`SELECT * FROM batches WHERE id = ? AND status = 'OPEN'`).get(body.batchId) as any)
          : (db
              .prepare(
                `SELECT * FROM batches WHERE campus_id = ? AND slot_time = ? AND status = 'OPEN' ORDER BY created_at DESC LIMIT 1`,
              )
              .get(body.campusId, body.slotTime) as any);

        if (batchRow) {
          existingCount = (
            db.prepare(`SELECT COUNT(*) as c FROM orders WHERE batch_id = ? AND status != 'CANCELLED'`).get(batchRow.id) as {
              c: number;
            }
          ).c;
          if (existingCount >= batchRow.capacity) {
            batchRow = null;
          }
        }

        if (!batchRow) {
          const newBatchId = `batch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const closesAt = computeBatchCloseTime(new Date(), campus.batch_window_min ?? ALGO_CONSTANTS.BATCH_WINDOW_MIN);
          db.prepare(
            `INSERT INTO batches (id, campus_id, slot_time, status, capacity, closes_at, fee_tier, created_at)
             VALUES (?, ?, ?, 'OPEN', ?, ?, ?, ?)`,
          ).run(newBatchId, body.campusId, body.slotTime, batchCap, closesAt, ALGO_CONSTANTS.BASE_FEE, nowIso);
          batchId = newBatchId;
          existingCount = 0;
          oldBatchFee = ALGO_CONSTANTS.BASE_FEE;
        } else {
          batchId = batchRow.id;
          batchCap = batchRow.capacity;
          oldBatchFee = getDynamicFee(existingCount, batchCap);
        }

        const newCount = existingCount + 1;
        const pricing = calculateDeliveryPricing({
          orderCount: newCount,
          capacity: batchCap,
          mode: body.mode,
          hasDropPoint: Boolean(dropPoint),
        });
        deliveryFee = pricing.finalDeliveryFee;
        newBatchFee = pricing.tierFee;
        db.prepare(`UPDATE batches SET fee_tier = ? WHERE id = ?`).run(newBatchFee, batchId);

        if (newCount >= batchCap) {
          shouldLockImmediately = true;
        }
      } else {
        // SOLO mode creates a single-order dedicated trip batch so tracking & route map work identically
        const pricing = calculateDeliveryPricing({
          orderCount: 1,
          capacity: 1,
          mode: 'SOLO',
          hasDropPoint: Boolean(dropPoint),
        });
        deliveryFee = pricing.finalDeliveryFee;
      }

      total = Math.max(0, subtotal + tax + deliveryFee - discount);
      const initialStatus = body.mode === 'SOLO' ? 'PREPARING' : 'PLACED';

      db.prepare(
        `INSERT INTO orders (id, user_id, batch_id, mode, status, subtotal, tax, delivery_fee, discount, total, drop_point_id, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        orderId,
        userId,
        batchId,
        body.mode,
        initialStatus,
        subtotal,
        tax,
        deliveryFee,
        discount,
        total,
        dropPoint?.id ?? null,
        body.notes ?? null,
        nowIso,
      );

      for (let i = 0; i < resolvedItems.length; i++) {
        const it = resolvedItems[i];
        db.prepare(
          `INSERT INTO order_items (id, order_id, menu_item_id, qty, options_json, price)
           VALUES (?, ?, ?, ?, ?, ?)`,
        ).run(`oi-${orderId}-${i}`, orderId, it.menuItemId, it.qty, JSON.stringify(it.options), it.unitPrice);
      }

      const splitList = (body.splits || []).map((s: { username: string; amount: number }, idx: number) => ({
        username: s.username,
        name: s.username,
        amount: Math.round(s.amount),
        paid: idx === 0,
      }));

      db.prepare(
        `INSERT INTO payments (id, order_id, method, status, amount, split_json)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(
        `pay-${orderId}`,
        orderId,
        body.paymentMethod,
        body.paymentMethod === 'COD' ? 'PENDING' : 'PAID',
        total,
        JSON.stringify(splitList),
      );

      if (pointsUsed > 0) {
        db.prepare(`UPDATE student_profiles SET points = MAX(0, points - ?) WHERE user_id = ?`).run(pointsUsed, userId);
        db.prepare(
          `INSERT INTO rewards (id, user_id, type, points, note, created_at) VALUES (?, ?, 'REDEEM', ?, ?, ?)`,
        ).run(`rew-redeem-${Date.now()}`, userId, -pointsUsed, `Redeemed on order ${orderId}`, nowIso);
      }

      if (body.groupCartId) {
        db.prepare(`UPDATE group_carts SET status = 'ORDERED', order_id = ? WHERE id = ?`).run(orderId, body.groupCartId);
      }

      // If SOLO mode, create a synthetic batch in LOCKED/PREPARING state with assigned rider and route
      if (body.mode === 'SOLO') {
        const soloBatchId = `batch-solo-${orderId}`;
        const riders = db.prepare(`SELECT * FROM simulated_riders`).all() as any[];
        const firstRest = resolvedItems[0];
        const assignment = assignBestRider(
          riders.map((r) => ({
            id: r.id,
            name: r.name,
            lat: r.current_lat ?? 18.545,
            lng: r.current_lng ?? 73.776,
            currentLoad: 0,
            status: r.status,
          })),
          firstRest.lat,
          firstRest.lng,
        );
        const chosen = assignment ? riders.find((r) => r.id === assignment.riderId) : riders[0];
        const opt = optimiseRoute(
          [
            {
              orderId,
              restaurantId: firstRest.restaurantId,
              restaurantName: firstRest.restaurantName,
              restaurantLat: firstRest.lat,
              restaurantLng: firstRest.lng,
              prepTimeMin: firstRest.prepTimeMin,
              dropPointId: dropPoint?.id ?? `dp-${campus.id}-1`,
              dropPointName: dropPoint?.name ?? 'Main Hostel Gate',
              dropLat: dropPoint?.lat ?? campus.lat,
              dropLng: dropPoint?.lng ?? campus.lng,
            },
          ],
          chosen ? { lat: chosen.current_lat, lng: chosen.current_lng } : undefined,
        );
        const soloRouteId = `route-${soloBatchId}`;
        db.prepare(
          `INSERT INTO batches (id, campus_id, slot_time, status, capacity, closes_at, fee_tier, route_id, rider_id, created_at)
           VALUES (?, ?, ?, 'PREPARING', 1, ?, ?, ?, ?, ?)`,
        ).run(soloBatchId, campus.id, body.slotTime, nowIso, deliveryFee, soloRouteId, chosen?.id ?? null, nowIso);
        db.prepare(
          `INSERT INTO routes (id, batch_id, stops_json, polyline_json, distance_km, eta_json) VALUES (?, ?, ?, ?, ?, ?)`,
        ).run(
          soloRouteId,
          soloBatchId,
          JSON.stringify(opt.stops),
          JSON.stringify(opt.polyline),
          opt.distanceKm,
          JSON.stringify(opt.etaMinutes),
        );
        db.prepare(`UPDATE orders SET batch_id = ? WHERE id = ?`).run(soloBatchId, orderId);
        db.prepare(`INSERT OR REPLACE INTO sim_state (key, value) VALUES (?, '0')`).run(`batch_progress:${soloBatchId}`);
        db.prepare(`INSERT OR REPLACE INTO sim_state (key, value) VALUES (?, '0')`).run(`batch_stage_elapsed:${soloBatchId}`);
      }
    });

    tx();

    if (batchId && shouldLockImmediately) {
      lockAndRouteBatch(db, batchId);
    } else if (batchId && oldBatchFee !== null && newBatchFee !== null && newBatchFee < oldBatchFee) {
      const members = db
        .prepare(`SELECT DISTINCT user_id FROM orders WHERE batch_id = ? AND user_id != ? AND status != 'CANCELLED'`)
        .all(batchId, userId) as { user_id: string }[];
      for (const m of members) {
        createNotification(
          db,
          m.user_id,
          'FEE_DROP',
          `Fee dropped to ₹${newBatchFee}!`,
          `Another student joined your ${body.slotTime} batch.`,
        );
      }
    }

    createNotification(
      db,
      userId,
      'ORDER_PLACED',
      'Order confirmed!',
      body.mode === 'SOLO'
        ? `Your priority Solo order is being prepared.`
        : `Joined ${body.slotTime} batch at ₹${deliveryFee} delivery fee.`,
    );

    const createdRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    res.status(201).json({ order: hydrateOrder(db, createdRow) });
  } catch (err) {
    next(err);
  }
});

router.get('/', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(`SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC`)
    .all(req.userId) as any[];
  res.json({ orders: rows.map((r) => hydrateOrder(db, r)) });
});

router.get('/:id', requireAuth, (req: AuthedRequest, res, next) => {
  try {
    const db = getDb();
    const row = db.prepare(`SELECT * FROM orders WHERE id = ? AND user_id = ?`).get(req.params.id, req.userId) as any;
    if (!row) throw new AppError(404, 'NOT_FOUND', 'Order not found.');
    res.json({ order: hydrateOrder(db, row) });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/stream', requireAuth, (req: AuthedRequest, res, next) => {
  try {
    const db = getDb();
    const row = db.prepare(`SELECT * FROM orders WHERE id = ? AND user_id = ?`).get(req.params.id, req.userId) as any;
    if (!row) throw new AppError(404, 'NOT_FOUND', 'Order not found.');

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const initial = buildTrackingPayload(db, row.id);
    if (initial) {
      res.write(`event: tracking\ndata: ${JSON.stringify(initial)}\n\n`);
    }

    const unsubscribe = subscribeOrderStream(row.id, res);
    req.on('close', () => {
      unsubscribe();
    });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/cancel', requireAuth, (req: AuthedRequest, res, next) => {
  try {
    const db = getDb();
    const row = db.prepare(`SELECT * FROM orders WHERE id = ? AND user_id = ?`).get(req.params.id, req.userId) as any;
    if (!row) throw new AppError(404, 'NOT_FOUND', 'Order not found.');

    if (row.status !== 'PLACED') {
      throw new AppError(
        400,
        'CANNOT_CANCEL_LOCKED',
        'Orders can only be cancelled before the batch locks.',
      );
    }

    if (row.batch_id) {
      const batch = db.prepare('SELECT status, capacity FROM batches WHERE id = ?').get(row.batch_id) as any;
      if (batch && batch.status !== 'OPEN') {
        throw new AppError(400, 'CANNOT_CANCEL_LOCKED', 'This batch has already locked for preparation.');
      }
    }

    const tx = db.transaction(() => {
      db.prepare(`UPDATE orders SET status = 'CANCELLED' WHERE id = ?`).run(row.id);
      db.prepare(`UPDATE payments SET status = 'REFUNDED' WHERE order_id = ?`).run(row.id);
      if (row.batch_id) {
        const remaining = (
          db.prepare(`SELECT COUNT(*) as c FROM orders WHERE batch_id = ? AND status != 'CANCELLED'`).get(row.batch_id) as {
            c: number;
          }
        ).c;
        const batch = db.prepare('SELECT capacity FROM batches WHERE id = ?').get(row.batch_id) as { capacity: number };
        db.prepare(`UPDATE batches SET fee_tier = ? WHERE id = ?`).run(
          getDynamicFee(remaining, batch?.capacity ?? 10),
          row.batch_id,
        );
      }
    });
    tx();

    broadcastOrderUpdate(db, row.id);
    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(row.id);
    res.json({ order: hydrateOrder(db, updated) });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/review', requireAuth, validateBody(reviewSchema), (req: AuthedRequest, res, next) => {
  try {
    const db = getDb();
    const row = db.prepare(`SELECT * FROM orders WHERE id = ? AND user_id = ?`).get(req.params.id, req.userId) as any;
    if (!row) throw new AppError(404, 'NOT_FOUND', 'Order not found.');

    const existing = db.prepare('SELECT id FROM reviews WHERE order_id = ?').get(row.id);
    if (existing) {
      throw new AppError(409, 'ALREADY_REVIEWED', 'You have already rated this order.');
    }

    const reviewId = `rev-${Date.now()}`;
    const nowIso = new Date().toISOString();
    const { foodRating, riderRating, tags, comment } = req.body;

    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO reviews (id, order_id, food_rating, rider_rating, tags_json, comment, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run(reviewId, row.id, foodRating, riderRating, JSON.stringify(tags), comment, nowIso);

      db.prepare(`UPDATE student_profiles SET points = points + 20 WHERE user_id = ?`).run(req.userId);
      db.prepare(
        `INSERT INTO rewards (id, user_id, type, points, note, created_at) VALUES (?, ?, 'BONUS', 20, ?, ?)`,
      ).run(`rew-rev-${Date.now()}`, req.userId, `Rated order ${row.id}`, nowIso);
    });
    tx();

    res.status(201).json({
      review: { id: reviewId, orderId: row.id, foodRating, riderRating, tags, comment, createdAt: nowIso },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
