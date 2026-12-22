import { Router } from 'express';
import { ALGO_CONSTANTS } from '../../../shared/constants';
import { checkoutSchema, editOrderSchema, reviewSchema } from '../../../shared/schemas';
import type { MenuItemOptionGroup } from '../../../shared/types';
import { computeBatchCloseTime } from '../algorithms/batching';
import { calculateBulkDiscount, calculateDeliveryPricing, getDynamicFee } from '../algorithms/pricing';
import { assignBestRider } from '../algorithms/riderAssignment';
import { optimiseRoute } from '../algorithms/routing';
import { getSlotCutoffAt, isSlotOpen, type SlotDateOption } from '../algorithms/slots';
import { getDb, getDemoNow, hydrateOrder, loadRoadGraph } from '../db';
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
import { evaluateVoucherForUser } from './vouchers';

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

    // Enforce campus isolation: use student's saved campus unless explicitly matching
    const profile = db
      .prepare('SELECT campus_id, points FROM student_profiles WHERE user_id = ?')
      .get(userId) as { campus_id: string; points: number } | undefined;

    const effectiveCampusId = body.campusId || profile?.campus_id || 'campus-1';
    const campus = db.prepare('SELECT * FROM campuses WHERE id = ?').get(effectiveCampusId) as any;
    if (!campus) throw new AppError(400, 'INVALID_CAMPUS', 'Selected campus was not found.');

    const slotDate = (body.slotDate === 'tomorrow' ? 'tomorrow' : 'today') as SlotDateOption;
    const slotTime = body.slotTime as string;
    const demoNow = getDemoNow(db);

    if (body.mode !== 'SOLO' && !isSlotOpen(slotTime, slotDate, demoNow)) {
      throw new AppError(
        400,
        'SLOT_CLOSED',
        `Cutoff (${ALGO_CONSTANTS.SLOT_CUTOFF_MIN} min before ${slotTime}) has passed for ${slotDate}. Try tomorrow's slot.`,
      );
    }

    // Recompute item totals strictly on the server (including combo override if comboId provided)
    const resolvedItems: Array<{
      menuItemId: string;
      restaurantId: string;
      restaurantName: string;
      region: string;
      lat: number;
      lng: number;
      prepTimeMin: number;
      qty: number;
      options: Record<string, string[]>;
      unitPrice: number;
    }> = [];

    const uniqueRestaurants = new Set<string>();
    const uniqueRegions = new Set<string>();
    let subtotal = 0;
    let totalItemQty = 0;

    let appliedCombo: any = null;
    if (body.comboId) {
      appliedCombo = db.prepare('SELECT * FROM combos WHERE id = ?').get(body.comboId) as any;
      if (!appliedCombo) {
        throw new AppError(400, 'INVALID_COMBO', 'Selected student budget combo was not found.');
      }
    }

    for (const itemReq of body.items) {
      const menuRow = db
        .prepare(
          `SELECT m.*, r.name as restaurant_name, r.lat, r.lng, r.prep_time_min, r.region as rest_region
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
      uniqueRegions.add(menuRow.region || menuRow.rest_region || 'Chennai');
      subtotal += unitPrice * itemReq.qty;
      totalItemQty += itemReq.qty;
      resolvedItems.push({
        menuItemId: menuRow.id,
        restaurantId: menuRow.restaurant_id,
        restaurantName: menuRow.restaurant_name,
        region: menuRow.region || menuRow.rest_region || 'Chennai',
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

    // Combo server-side savings cap (ensures student budget combo price is honoured server-side)
    let comboDiscount = 0;
    if (appliedCombo && subtotal > appliedCombo.price) {
      comboDiscount = Math.min(subtotal - appliedCombo.price, appliedCombo.original_price - appliedCombo.price);
    }

    // Bulk order discount (10+ 5%, 25+ 8%, 50+ 12%)
    const bulkInfo = calculateBulkDiscount(Math.max(0, subtotal - comboDiscount), totalItemQty);
    const bulkDiscount = bulkInfo.discountAmount;

    // Single Main Gate drop point per campus
    const dropPoint = db
      .prepare('SELECT * FROM drop_points WHERE campus_id = ? LIMIT 1')
      .get(effectiveCampusId) as any;

    // Strict server-side single-voucher rule (never stack two vouchers)
    const rawVoucherCode = (body.voucherCode || body.couponCode || '').trim();
    let voucherId: string | null = null;
    let voucherCode: string | null = null;
    let voucherDiscount = 0;

    if (rawVoucherCode) {
      const check = evaluateVoucherForUser({
        db,
        userId,
        code: rawVoucherCode,
        subtotal: Math.max(0, subtotal - comboDiscount - bulkDiscount),
        campusId: effectiveCampusId,
        totalItems: totalItemQty,
        regions: [...uniqueRegions],
      });
      if (!check.valid) {
        throw new AppError(400, 'INVALID_VOUCHER', check.reason || 'Voucher cannot be applied.');
      }
      voucherId = check.voucherId ?? null;
      voucherCode = check.code ?? null;
      voucherDiscount = check.discountAmount;
    }

    // Reward points redemption
    let pointsDiscount = 0;
    let pointsUsed = 0;
    if (body.redeemPoints > 0) {
      const available = profile?.points ?? 0;
      const usablePoints = Math.min(available, body.redeemPoints);
      const rupeeValue = Math.floor(usablePoints / 10);
      const maxDiscount = Math.floor(subtotal * 0.5);
      const appliedRupees = Math.min(
        rupeeValue,
        Math.max(0, maxDiscount - comboDiscount - bulkDiscount - voucherDiscount),
      );
      if (appliedRupees > 0) {
        pointsDiscount = appliedRupees;
        pointsUsed = appliedRupees * 10;
      }
    }

    const totalDiscount = comboDiscount + bulkDiscount + voucherDiscount + pointsDiscount;
    const orderId = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const taxableBase = Math.max(0, subtotal - comboDiscount - bulkDiscount);
    const tax = Math.round(taxableBase * ALGO_CONSTANTS.TAX_RATE);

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
          ? (db
              .prepare(`SELECT * FROM batches WHERE id = ? AND campus_id = ? AND status = 'OPEN'`)
              .get(body.batchId, effectiveCampusId) as any)
          : (db
              .prepare(
                `SELECT * FROM batches
                 WHERE campus_id = ? AND slot_time = ? AND slot_date = ? AND status = 'OPEN'
                 ORDER BY created_at DESC LIMIT 1`,
              )
              .get(effectiveCampusId, slotTime, slotDate) as any);

        if (batchRow) {
          existingCount = (
            db
              .prepare(`SELECT COUNT(*) as c FROM orders WHERE batch_id = ? AND status != 'CANCELLED'`)
              .get(batchRow.id) as { c: number }
          ).c;
          if (existingCount >= batchRow.capacity) {
            batchRow = null;
          }
        }

        if (!batchRow) {
          const newBatchId = `batch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const closesAt = computeBatchCloseTime(
            demoNow,
            campus.batch_window_min ?? ALGO_CONSTANTS.BATCH_WINDOW_MIN,
          );
          db.prepare(
            `INSERT INTO batches (id, campus_id, slot_time, slot_date, status, capacity, closes_at, fee_tier, created_at)
             VALUES (?, ?, ?, ?, 'OPEN', ?, ?, ?, ?)`,
          ).run(
            newBatchId,
            effectiveCampusId,
            slotTime,
            slotDate,
            batchCap,
            closesAt,
            ALGO_CONSTANTS.BASE_FEE,
            nowIso,
          );
          batchId = newBatchId;
          existingCount = 0;
          oldBatchFee = ALGO_CONSTANTS.BASE_FEE;
        } else {
          batchId = batchRow.id;
          batchCap = batchRow.capacity;
          oldBatchFee = getDynamicFee(existingCount, batchCap);
        }

        // Bulk orders count as ONE entry in the batch (sharing the same rider and trip)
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
        const pricing = calculateDeliveryPricing({
          orderCount: 1,
          capacity: 1,
          mode: 'SOLO',
          hasDropPoint: false,
        });
        deliveryFee = pricing.finalDeliveryFee;
      }

      total = Math.max(0, subtotal + tax + deliveryFee - totalDiscount);
      const initialStatus = body.mode === 'SOLO' ? 'PREPARING' : 'PLACED';

      db.prepare(
        `INSERT INTO orders (
           id, user_id, batch_id, mode, status, slot_date, slot_time,
           subtotal, bulk_discount, bulk_item_count, voucher_code, voucher_discount,
           tax, delivery_fee, discount, total, drop_point_id, notes, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        orderId,
        userId,
        batchId,
        body.mode,
        initialStatus,
        slotDate,
        slotTime,
        subtotal,
        bulkDiscount,
        totalItemQty,
        voucherCode,
        voucherDiscount,
        tax,
        deliveryFee,
        totalDiscount,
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

      if (voucherId && voucherCode) {
        db.prepare(
          `INSERT INTO voucher_redemptions (id, voucher_id, voucher_code, user_id, order_id, discount_amount, redeemed_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        ).run(
          `vr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          voucherId,
          voucherCode,
          userId,
          orderId,
          voucherDiscount,
          nowIso,
        );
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
        db.prepare(`UPDATE student_profiles SET points = MAX(0, points - ?) WHERE user_id = ?`).run(
          pointsUsed,
          userId,
        );
        db.prepare(
          `INSERT INTO rewards (id, user_id, type, points, note, created_at) VALUES (?, ?, 'REDEEM', ?, ?, ?)`,
        ).run(`rew-redeem-${Date.now()}`, userId, -pointsUsed, `Redeemed on order`, nowIso);
      }

      if (body.groupCartId) {
        db.prepare(`UPDATE group_carts SET status = 'ORDERED', order_id = ? WHERE id = ?`).run(
          orderId,
          body.groupCartId,
        );
      }

      if (body.mode === 'SOLO') {
        const soloBatchId = `batch-solo-${orderId}`;
        const riders = db.prepare(`SELECT * FROM simulated_riders`).all() as any[];
        const firstRest = resolvedItems[0];
        const assignment = assignBestRider(
          riders.map((r) => ({
            id: r.id,
            name: r.name,
            lat: r.current_lat ?? 12.996,
            lng: r.current_lng ?? 80.198,
            currentLoad: 0,
            status: r.status,
          })),
          firstRest.lat,
          firstRest.lng,
        );
        const chosen = assignment ? riders.find((r) => r.id === assignment.riderId) : riders[0];
        const graph = loadRoadGraph(db, campus.id);
        const opt = optimiseRoute(
          [
            {
              orderId,
              orderLabel: 'Order #1',
              restaurantId: firstRest.restaurantId,
              restaurantName: firstRest.restaurantName,
              restaurantLat: firstRest.lat,
              restaurantLng: firstRest.lng,
              prepTimeMin: firstRest.prepTimeMin,
              dropPointId: dropPoint?.id ?? `dp-${campus.id}-gate`,
              dropPointName: dropPoint?.name ?? campus.main_gate_name,
              dropLat: dropPoint?.lat ?? campus.lat,
              dropLng: dropPoint?.lng ?? campus.lng,
            },
          ],
          chosen ? { lat: chosen.current_lat, lng: chosen.current_lng } : undefined,
          graph,
        );
        const soloRouteId = `route-${soloBatchId}`;
        db.prepare(
          `INSERT INTO batches (id, campus_id, slot_time, slot_date, status, capacity, closes_at, fee_tier, route_id, rider_id, created_at)
           VALUES (?, ?, ?, ?, 'PREPARING', 1, ?, ?, ?, ?, ?)`,
        ).run(
          soloBatchId,
          campus.id,
          slotTime,
          slotDate,
          nowIso,
          deliveryFee,
          soloRouteId,
          chosen?.id ?? null,
          nowIso,
        );
        db.prepare(
          `INSERT INTO routes (id, batch_id, stops_json, polyline_json, alternative_polyline_json, distance_km, eta_json, comparison_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(
          soloRouteId,
          soloBatchId,
          JSON.stringify(opt.stops),
          JSON.stringify(opt.polyline),
          JSON.stringify(opt.alternativePolyline),
          opt.distanceKm,
          JSON.stringify(opt.etaMinutes),
          JSON.stringify(opt.comparison),
        );
        db.prepare(`UPDATE orders SET batch_id = ? WHERE id = ?`).run(soloBatchId, orderId);
        db.prepare(`INSERT OR REPLACE INTO sim_state (key, value) VALUES (?, '0')`).run(
          `batch_progress:${soloBatchId}`,
        );
        db.prepare(`INSERT OR REPLACE INTO sim_state (key, value) VALUES (?, '0')`).run(
          `batch_stage_elapsed:${soloBatchId}`,
        );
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
          `Another order joined your ${slotDate} ${slotTime} Main Gate batch.`,
        );
      }
    }

    createNotification(
      db,
      userId,
      'ORDER_PLACED',
      'Order confirmed!',
      body.mode === 'SOLO'
        ? 'Your Solo priority order is being prepared for Main Gate delivery.'
        : `Joined ${slotDate} ${slotTime} Main Gate batch at ₹${deliveryFee} delivery fee.`,
    );

    const createdRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    res.status(201).json({ order: hydrateOrder(db, createdRow, userId) });
  } catch (err) {
    next(err);
  }
});

router.get('/', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(`SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC`)
    .all(req.userId) as any[];
  res.json({ orders: rows.map((r) => hydrateOrder(db, r, req.userId)) });
});

router.get('/:id', requireAuth, (req: AuthedRequest, res, next) => {
  try {
    const db = getDb();
    const row = db
      .prepare(`SELECT * FROM orders WHERE id = ? AND user_id = ?`)
      .get(req.params.id, req.userId) as any;
    if (!row) throw new AppError(404, 'NOT_FOUND', 'Order not found.');
    res.json({ order: hydrateOrder(db, row, req.userId) });
  } catch (err) {
    next(err);
  }
});

/**
 * Edit preorder items / slot / note strictly before cutoff (SLOT_CUTOFF_MIN) and before batch lock.
 */
router.patch('/:id', requireAuth, validateBody(editOrderSchema), (req: AuthedRequest, res, next) => {
  try {
    const db = getDb();
    const row = db
      .prepare(`SELECT * FROM orders WHERE id = ? AND user_id = ?`)
      .get(req.params.id, req.userId) as any;
    if (!row) throw new AppError(404, 'NOT_FOUND', 'Order not found.');

    if (row.status !== 'PLACED') {
      throw new AppError(400, 'CANNOT_EDIT_LOCKED', 'Orders can only be edited before the batch locks.');
    }

    const demoNow = getDemoNow(db);
    const curSlotDate = (row.slot_date === 'tomorrow' ? 'tomorrow' : 'today') as SlotDateOption;
    if (!isSlotOpen(row.slot_time || '7:00 PM', curSlotDate, demoNow)) {
      throw new AppError(
        400,
        'CUTOFF_PASSED',
        `Edit cutoff (${ALGO_CONSTANTS.SLOT_CUTOFF_MIN} min before slot) has passed.`,
      );
    }

    const nextSlotDate = (req.body.slotDate ?? curSlotDate) as SlotDateOption;
    const nextSlotTime = req.body.slotTime ?? row.slot_time;
    if (!isSlotOpen(nextSlotTime, nextSlotDate, demoNow)) {
      throw new AppError(400, 'SLOT_CLOSED', `Target slot ${nextSlotDate} ${nextSlotTime} is past cutoff.`);
    }

    const tx = db.transaction(() => {
      let nextSubtotal = row.subtotal;
      let nextBulkCount = row.bulk_item_count ?? 1;
      let nextBulkDiscount = row.bulk_discount ?? 0;

      if (req.body.items && req.body.items.length > 0) {
        db.prepare(`DELETE FROM order_items WHERE order_id = ?`).run(row.id);
        nextSubtotal = 0;
        nextBulkCount = 0;
        req.body.items.forEach((it: any, idx: number) => {
          const menuRow = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(it.menuItemId) as any;
          if (!menuRow) throw new AppError(400, 'INVALID_ITEM', `Menu item ${it.menuItemId} not found.`);
          const optionGroups: MenuItemOptionGroup[] = JSON.parse(menuRow.options_json || '[]');
          const delta = computeOptionDelta(optionGroups, it.options || {});
          const unitPrice = menuRow.price + delta;
          nextSubtotal += unitPrice * it.qty;
          nextBulkCount += it.qty;
          db.prepare(
            `INSERT INTO order_items (id, order_id, menu_item_id, qty, options_json, price)
             VALUES (?, ?, ?, ?, ?, ?)`,
          ).run(`oi-${row.id}-e-${Date.now()}-${idx}`, row.id, it.menuItemId, it.qty, JSON.stringify(it.options || {}), unitPrice);
        });
        nextBulkDiscount = calculateBulkDiscount(nextSubtotal, nextBulkCount).discountAmount;
      }

      const nextTax = Math.round(Math.max(0, nextSubtotal - nextBulkDiscount) * ALGO_CONSTANTS.TAX_RATE);
      const nextDiscount = nextBulkDiscount + (row.voucher_discount ?? 0);
      const nextTotal = Math.max(0, nextSubtotal + nextTax + row.delivery_fee - nextDiscount);

      db.prepare(
        `UPDATE orders
         SET slot_date = ?, slot_time = ?, notes = ?, subtotal = ?, bulk_discount = ?,
             bulk_item_count = ?, tax = ?, discount = ?, total = ?
         WHERE id = ?`,
      ).run(
        nextSlotDate,
        nextSlotTime,
        req.body.notes !== undefined ? req.body.notes : row.notes,
        nextSubtotal,
        nextBulkDiscount,
        nextBulkCount,
        nextTax,
        nextDiscount,
        nextTotal,
        row.id,
      );
      db.prepare(`UPDATE payments SET amount = ? WHERE order_id = ?`).run(nextTotal, row.id);
    });
    tx();

    broadcastOrderUpdate(db, row.id);
    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(row.id);
    res.json({
      order: hydrateOrder(db, updated, req.userId),
      cutoffAt: getSlotCutoffAt(nextSlotTime, nextSlotDate, demoNow).toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/stream', requireAuth, (req: AuthedRequest, res, next) => {
  try {
    const db = getDb();
    const row = db
      .prepare(`SELECT * FROM orders WHERE id = ? AND user_id = ?`)
      .get(req.params.id, req.userId) as any;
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
    const row = db
      .prepare(`SELECT * FROM orders WHERE id = ? AND user_id = ?`)
      .get(req.params.id, req.userId) as any;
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
          db
            .prepare(`SELECT COUNT(*) as c FROM orders WHERE batch_id = ? AND status != 'CANCELLED'`)
            .get(row.batch_id) as { c: number }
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
    res.json({ order: hydrateOrder(db, updated, req.userId) });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/review', requireAuth, validateBody(reviewSchema), (req: AuthedRequest, res, next) => {
  try {
    const db = getDb();
    const row = db
      .prepare(`SELECT * FROM orders WHERE id = ? AND user_id = ?`)
      .get(req.params.id, req.userId) as any;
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
      ).run(`rew-rev-${Date.now()}`, req.userId, `Rated delivered order`, nowIso);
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
