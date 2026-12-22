import type Database from 'better-sqlite3';
import type { Response } from 'express';
import { ALGO_CONSTANTS, BatchStatus, OrderStatus } from '../../../shared/constants';
import type { NotificationItem, RouteComparison, RouteStop, TrackingStreamPayload } from '../../../shared/types';
import { evaluateBatchState } from '../algorithms/batching';
import { haversineKm } from '../algorithms/clustering';
import { getDynamicFee } from '../algorithms/pricing';
import { assignBestRider } from '../algorithms/riderAssignment';
import { optimiseRoute } from '../algorithms/routing';
import { getDb, getDemoNow, getSimulateRiderEnabled, hydrateBatch, loadRoadGraph } from '../db';
import { logger } from '../logger';

const orderStreams = new Map<string, Set<Response>>();
const notificationStreams = new Map<string, Set<Response>>();
let engineTimer: NodeJS.Timeout | null = null;
let heartbeatTimer: NodeJS.Timeout | null = null;

export function getTimeFactor(db: Database.Database = getDb()): 1 | 10 | 60 {
  const row = db
    .prepare(`SELECT value FROM sim_state WHERE key = 'time_factor'`)
    .get() as { value: string } | undefined;
  const parsed = Number(row?.value ?? 1);
  if (parsed === 10 || parsed === 60) return parsed;
  return 1;
}

export function setTimeFactor(factor: 1 | 10 | 60, db: Database.Database = getDb()): void {
  db.prepare(`INSERT OR REPLACE INTO sim_state (key, value) VALUES ('time_factor', ?)`).run(String(factor));
}

export function subscribeOrderStream(orderId: string, res: Response): () => void {
  let set = orderStreams.get(orderId);
  if (!set) {
    set = new Set();
    orderStreams.set(orderId, set);
  }
  set.add(res);
  return () => {
    set?.delete(res);
    if (set && set.size === 0) orderStreams.delete(orderId);
  };
}

export function subscribeNotificationStream(userId: string, res: Response): () => void {
  let set = notificationStreams.get(userId);
  if (!set) {
    set = new Set();
    notificationStreams.set(userId, set);
  }
  set.add(res);
  return () => {
    set?.delete(res);
    if (set && set.size === 0) notificationStreams.delete(userId);
  };
}

function sendSseEvent(res: Response, event: string, data: unknown): void {
  try {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  } catch {
    // Ignore closed socket writes; cleanup runs on close
  }
}

export function createNotification(
  db: Database.Database,
  userId: string,
  type: string,
  title: string,
  body: string,
): NotificationItem {
  const id = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO notifications (id, user_id, type, title, body, read, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)`,
  ).run(id, userId, type, title, body, createdAt);

  const item: NotificationItem = { id, userId, type, title, body, read: false, createdAt };
  const subs = notificationStreams.get(userId);
  if (subs) {
    for (const res of subs) sendSseEvent(res, 'notification', item);
  }
  return item;
}

function interpolatePolyline(polyline: [number, number][], progress: number): [number, number] | null {
  if (polyline.length === 0) return null;
  if (polyline.length === 1 || progress <= 0) return polyline[0];
  if (progress >= 1) return polyline[polyline.length - 1];

  const segLengths: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < polyline.length - 1; i++) {
    const d = haversineKm(polyline[i][0], polyline[i][1], polyline[i + 1][0], polyline[i + 1][1]);
    segLengths.push(d);
    totalLen += d;
  }
  if (totalLen <= 0) return polyline[0];

  const targetDist = totalLen * progress;
  let acc = 0;
  for (let i = 0; i < segLengths.length; i++) {
    const seg = segLengths[i];
    if (acc + seg >= targetDist) {
      const localT = seg > 0 ? (targetDist - acc) / seg : 0;
      const lat = polyline[i][0] + (polyline[i + 1][0] - polyline[i][0]) * localT;
      const lng = polyline[i][1] + (polyline[i + 1][1] - polyline[i][1]) * localT;
      return [Number(lat.toFixed(6)), Number(lng.toFixed(6))];
    }
    acc += seg;
  }
  return polyline[polyline.length - 1];
}

export function buildTrackingPayload(db: Database.Database, orderId: string): TrackingStreamPayload | null {
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as any;
  if (!order) return null;

  let batch: any = null;
  let batchOrderCount = 1;
  let batchCapacity: number = ALGO_CONSTANTS.BATCH_CAPACITY;
  let feeTier: number = order.delivery_fee;
  let closesAt: string | null = null;
  let stops: RouteStop[] = [];
  let polyline: [number, number][] = [];
  let alternativePolyline: [number, number][] = [];
  let comparison: RouteComparison | null = null;
  let distanceKm = 0;
  let etaMap: Record<string, number> = {};

  if (order.batch_id) {
    batch = db.prepare('SELECT * FROM batches WHERE id = ?').get(order.batch_id) as any;
    if (batch) {
      const hydrated = hydrateBatch(db, batch, order.user_id);
      batchOrderCount = hydrated.orderCount;
      batchCapacity = hydrated.capacity;
      feeTier = hydrated.feeTier;
      closesAt = hydrated.closesAt;

      if (batch.route_id) {
        const route = db.prepare('SELECT * FROM routes WHERE id = ?').get(batch.route_id) as any;
        if (route) {
          stops = JSON.parse(route.stops_json || '[]');
          polyline = JSON.parse(route.polyline_json || '[]');
          alternativePolyline = JSON.parse(route.alternative_polyline_json || '[]');
          comparison = route.comparison_json ? JSON.parse(route.comparison_json) : null;
          distanceKm = route.distance_km;
          etaMap = JSON.parse(route.eta_json || '{}');
        }
      } else {
        // Compute a preview planned Dijkstra route even before batch lock (shown dashed)
        const orderRows = db
          .prepare(
            `SELECT r.id as rest_id, r.name as rest_name, r.lat, r.lng, r.prep_time_min,
                    c.main_gate_name, c.lat as gate_lat, c.lng as gate_lng,
                    o.id as ord_id
             FROM orders o
             JOIN campuses c ON c.id = ?
             JOIN order_items oi ON oi.order_id = o.id
             JOIN menu_items m ON m.id = oi.menu_item_id
             JOIN restaurants r ON r.id = m.restaurant_id
             WHERE o.batch_id = ? AND o.status != 'CANCELLED'
             GROUP BY o.id`,
          )
          .all(batch.campus_id, batch.id) as any[];
        if (orderRows.length > 0) {
          const graph = loadRoadGraph(db, batch.campus_id);
          const preview = optimiseRoute(
            orderRows.map((o, idx) => ({
              orderId: o.ord_id,
              orderLabel: `Order #${idx + 1}`,
              restaurantId: o.rest_id,
              restaurantName: o.rest_name,
              restaurantLat: o.lat,
              restaurantLng: o.lng,
              prepTimeMin: o.prep_time_min,
              dropPointId: `dp-${batch.campus_id}-gate`,
              dropPointName: o.main_gate_name,
              dropLat: o.gate_lat,
              dropLng: o.gate_lng,
            })),
            undefined,
            graph,
          );
          stops = preview.stops;
          polyline = preview.polyline;
          alternativePolyline = preview.alternativePolyline;
          comparison = preview.comparison;
          distanceKm = preview.distanceKm;
          etaMap = preview.etaMinutes;
        }
      }
    }
  }

  let riderProgress = 0;
  if (batch) {
    const progRow = db
      .prepare(`SELECT value FROM sim_state WHERE key = ?`)
      .get(`batch_progress:${batch.id}`) as { value: string } | undefined;
    riderProgress = Number(progRow?.value ?? 0);
    if (batch.status === 'ARRIVED' || batch.status === 'DELIVERED') riderProgress = 1;
  }

  const riderPosition = interpolatePolyline(polyline, riderProgress);
  const myStopIdx = stops.findIndex((s) => s.type === 'DROP');
  const totalStops = Math.max(1, stops.length);
  const completedStopEstimate = Math.floor(riderProgress * totalStops);
  const stopsBeforeYours = myStopIdx >= 0 ? Math.max(0, myStopIdx - completedStopEstimate) : 0;

  const baseEta = etaMap[orderId] ?? (comparison?.optimisedDurationMin || 28);
  const etaMinutes =
    order.status === 'DELIVERED'
      ? 0
      : order.status === 'ARRIVED'
        ? 1
        : Math.max(1, Math.round(baseEta * (1 - riderProgress * 0.85)));

  const distanceRemainingKm =
    order.status === 'DELIVERED'
      ? 0
      : Number(Math.max(0, distanceKm * (1 - riderProgress)).toFixed(1));

  const isPlannedRoute =
    order.status === 'PLACED' || order.status === 'BATCH_LOCKED' || order.status === 'PREPARING';

  return {
    orderId,
    status: order.status as OrderStatus,
    batchStatus: batch ? (batch.status as BatchStatus) : null,
    batchOrderCount,
    batchCapacity,
    feeTier,
    closesAt,
    riderPosition,
    riderProgress,
    etaMinutes,
    stopsBeforeYours,
    distanceRemainingKm,
    stops: stops.map((s) => ({
      ...s,
      orderIds: s.orderIds.includes(orderId) ? [orderId] : [],
    })),
    polyline,
    alternativePolyline,
    comparison,
    isPlannedRoute,
    simulateRiderEnabled: getSimulateRiderEnabled(db),
    demoNowIso: getDemoNow(db).toISOString(),
  };
}

export function broadcastOrderUpdate(db: Database.Database, orderId: string): void {
  const subs = orderStreams.get(orderId);
  if (!subs || subs.size === 0) return;
  const payload = buildTrackingPayload(db, orderId);
  if (!payload) return;
  for (const res of subs) {
    sendSseEvent(res, 'tracking', payload);
  }
}

function broadcastBatchOrders(db: Database.Database, batchId: string): void {
  const orders = db.prepare(`SELECT id FROM orders WHERE batch_id = ?`).all(batchId) as { id: string }[];
  for (const o of orders) {
    broadcastOrderUpdate(db, o.id);
  }
}

export function lockAndRouteBatch(db: Database.Database, batchId: string): void {
  const batch = db.prepare('SELECT * FROM batches WHERE id = ?').get(batchId) as any;
  if (!batch || batch.status !== 'OPEN') return;

  const orderRows = db
    .prepare(
      `SELECT o.id, o.user_id, o.drop_point_id, o.delivery_fee,
              dp.name as dp_name, dp.lat as dp_lat, dp.lng as dp_lng,
              c.lat as campus_lat, c.lng as campus_lng, c.main_gate_name
       FROM orders o
       JOIN campuses c ON c.id = ?
       LEFT JOIN drop_points dp ON dp.id = o.drop_point_id
       WHERE o.batch_id = ? AND o.status != 'CANCELLED'
       ORDER BY o.created_at ASC`,
    )
    .all(batch.campus_id, batchId) as any[];

  if (orderRows.length === 0) return;

  const routeInputs: Parameters<typeof optimiseRoute>[0] = [];
  for (let idx = 0; idx < orderRows.length; idx++) {
    const o = orderRows[idx];
    const firstItem = db
      .prepare(
        `SELECT r.id as rest_id, r.name as rest_name, r.lat, r.lng, r.prep_time_min
         FROM order_items oi
         JOIN menu_items m ON m.id = oi.menu_item_id
         JOIN restaurants r ON r.id = m.restaurant_id
         WHERE oi.order_id = ?
         LIMIT 1`,
      )
      .get(o.id) as any;

    if (!firstItem) continue;
    routeInputs.push({
      orderId: o.id,
      orderLabel: `Order #${idx + 1}`,
      restaurantId: firstItem.rest_id,
      restaurantName: firstItem.rest_name,
      restaurantLat: firstItem.lat,
      restaurantLng: firstItem.lng,
      prepTimeMin: firstItem.prep_time_min,
      dropPointId: o.drop_point_id || `dp-${batch.campus_id}-gate`,
      dropPointName: o.dp_name || o.main_gate_name,
      dropLat: o.dp_lat ?? o.campus_lat,
      dropLng: o.dp_lng ?? o.campus_lng,
    });
  }

  const riders = db.prepare('SELECT * FROM simulated_riders').all() as any[];
  const activeLoads = new Map<string, number>();
  const busyBatches = db
    .prepare(
      `SELECT rider_id FROM batches WHERE status IN ('LOCKED','PREPARING','PICKED_UP','EN_ROUTE') AND rider_id IS NOT NULL`,
    )
    .all() as { rider_id: string }[];
  for (const bb of busyBatches) {
    activeLoads.set(bb.rider_id, (activeLoads.get(bb.rider_id) ?? 0) + 1);
  }

  const firstLat = routeInputs[0]?.restaurantLat ?? 12.996;
  const firstLng = routeInputs[0]?.restaurantLng ?? 80.198;
  const assignment = assignBestRider(
    riders.map((r) => ({
      id: r.id,
      name: r.name,
      lat: r.current_lat ?? 12.996,
      lng: r.current_lng ?? 80.198,
      currentLoad: activeLoads.get(r.id) ?? 0,
      status: r.status,
    })),
    firstLat,
    firstLng,
  );

  const chosenRider = assignment ? riders.find((r) => r.id === assignment.riderId) : riders[0];
  const graph = loadRoadGraph(db, batch.campus_id);
  const opt = optimiseRoute(
    routeInputs,
    chosenRider ? { lat: chosenRider.current_lat, lng: chosenRider.current_lng } : undefined,
    graph,
  );

  const routeId = `route-${batchId}`;
  const feeTier = getDynamicFee(orderRows.length, batch.capacity);

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT OR REPLACE INTO routes (id, batch_id, stops_json, polyline_json, alternative_polyline_json, distance_km, eta_json, comparison_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      routeId,
      batchId,
      JSON.stringify(opt.stops),
      JSON.stringify(opt.polyline),
      JSON.stringify(opt.alternativePolyline),
      opt.distanceKm,
      JSON.stringify(opt.etaMinutes),
      JSON.stringify(opt.comparison),
    );

    db.prepare(`UPDATE batches SET status = 'LOCKED', fee_tier = ?, route_id = ?, rider_id = ? WHERE id = ?`).run(
      feeTier,
      routeId,
      chosenRider?.id ?? null,
      batchId,
    );

    if (chosenRider) {
      db.prepare(`UPDATE simulated_riders SET status = 'ASSIGNED' WHERE id = ?`).run(chosenRider.id);
    }

    db.prepare(`UPDATE orders SET status = 'BATCH_LOCKED' WHERE batch_id = ? AND status = 'PLACED'`).run(batchId);
    db.prepare(`INSERT OR REPLACE INTO sim_state (key, value) VALUES (?, '0')`).run(`batch_progress:${batchId}`);
    db.prepare(`INSERT OR REPLACE INTO sim_state (key, value) VALUES (?, '0')`).run(`batch_stage_elapsed:${batchId}`);
  });

  tx();

  const uniqueUsers = [...new Set(orderRows.map((o) => o.user_id))];
  for (const uid of uniqueUsers) {
    createNotification(
      db,
      uid,
      'BATCH_LOCKED',
      `Batch locked at ₹${feeTier}!`,
      `${orderRows.length} orders, 1 rider, 1 trip to Main Gate. Optimised route saves ${opt.comparison.kmSaved} km.`,
    );
  }
  broadcastBatchOrders(db, batchId);
}

function cancelLowTurnoutBatch(db: Database.Database, batchId: string): void {
  const orders = db
    .prepare(`SELECT id, user_id, delivery_fee FROM orders WHERE batch_id = ? AND status != 'CANCELLED'`)
    .all(batchId) as { id: string; user_id: string; delivery_fee: number }[];

  const tx = db.transaction(() => {
    db.prepare(`UPDATE batches SET status = 'CANCELLED' WHERE id = ?`).run(batchId);
    for (const o of orders) {
      db.prepare(`UPDATE orders SET mode = 'SOLO', status = 'PREPARING', batch_id = NULL WHERE id = ?`).run(o.id);
    }
  });
  tx();

  for (const o of orders) {
    createNotification(
      db,
      o.user_id,
      'BATCH_CANCELLED',
      'Batch converted to Solo Delivery',
      'Minimum pool size was not reached. Your order was upgraded to Solo delivery at no extra cost!',
    );
    broadcastOrderUpdate(db, o.id);
  }
}

function updateUserRewardPoints(db: Database.Database, userId: string, delta: number, note: string): void {
  const profile = db.prepare('SELECT points FROM student_profiles WHERE user_id = ?').get(userId) as
    | { points: number }
    | undefined;
  if (!profile) return;
  const newPoints = Math.max(0, profile.points + delta);
  const tier = newPoints >= 750 ? 'Gold' : newPoints >= 300 ? 'Silver' : 'Bronze';
  db.prepare('UPDATE student_profiles SET points = ?, tier = ? WHERE user_id = ?').run(newPoints, tier, userId);
  db.prepare(
    `INSERT INTO rewards (id, user_id, type, points, note, created_at) VALUES (?, ?, 'EARN', ?, ?, ?)`,
  ).run(`rew-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, userId, delta, note, new Date().toISOString());
}

export function simulateOtherStudentsJoining(
  db: Database.Database,
  batchId: string,
  count = 2,
): { added: number; locked: boolean } {
  const batch = db.prepare('SELECT * FROM batches WHERE id = ?').get(batchId) as any;
  if (!batch || batch.status !== 'OPEN') return { added: 0, locked: false };

  const currentOrders = db
    .prepare(`SELECT user_id FROM orders WHERE batch_id = ? AND status != 'CANCELLED'`)
    .all(batchId) as { user_id: string }[];
  const existingUsers = new Set(currentOrders.map((o) => o.user_id));

  const remainingCap = Math.max(0, batch.capacity - currentOrders.length);
  const toAdd = Math.min(count, remainingCap);
  if (toAdd <= 0) {
    lockAndRouteBatch(db, batchId);
    return { added: 0, locked: true };
  }

  // Campus-isolated simulated peers (prefer same-college peers so colleges never mix!)
  const sameCampusPeers = db
    .prepare(
      `SELECT u.id FROM users u
       JOIN student_profiles sp ON sp.user_id = u.id
       WHERE u.id LIKE 'user-peer-%' AND sp.campus_id = ?
       LIMIT 39`,
    )
    .all(batch.campus_id) as { id: string }[];
  const peerRows =
    sameCampusPeers.length >= toAdd
      ? sameCampusPeers
      : (db.prepare(`SELECT id FROM users WHERE id LIKE 'user-peer-%' LIMIT 39`).all() as { id: string }[]);

  const menuRows = db
    .prepare(
      `SELECT m.id, m.price, m.restaurant_id
       FROM menu_items m
       JOIN restaurants r ON r.id = m.restaurant_id
       WHERE r.city_set = 'chennai' AND r.id IN ('rest-ch-1','rest-ch-2','rest-ch-3')
       LIMIT 24`,
    )
    .all() as { id: string; price: number; restaurant_id: string }[];
  const dp = db
    .prepare(`SELECT id FROM drop_points WHERE campus_id = ? LIMIT 1`)
    .get(batch.campus_id) as { id: string } | undefined;

  const oldFee = getDynamicFee(currentOrders.length, batch.capacity);
  let added = 0;

  const tx = db.transaction(() => {
    for (const peer of peerRows) {
      if (added >= toAdd) break;
      if (existingUsers.has(peer.id)) continue;
      existingUsers.add(peer.id);

      const item = menuRows[(currentOrders.length + added) % menuRows.length];
      const oid = `ord-sim-${Date.now()}-${added}`;
      const newCount = currentOrders.length + added + 1;
      const newFee = Math.max(0, getDynamicFee(newCount, batch.capacity) - ALGO_CONSTANTS.DROP_POINT_DISCOUNT);
      const tax = Math.round(item.price * ALGO_CONSTANTS.TAX_RATE);
      const total = item.price + tax + newFee;

      db.prepare(
        `INSERT INTO orders (
           id, user_id, batch_id, mode, status, slot_date, slot_time,
           subtotal, bulk_discount, bulk_item_count, voucher_code, voucher_discount,
           tax, delivery_fee, discount, total, drop_point_id, notes, created_at
         ) VALUES (?, ?, ?, 'POOL', 'PLACED', ?, ?, ?, 0, 1, NULL, 0, ?, ?, ?, ?, ?, NULL, ?)`,
      ).run(
        oid,
        peer.id,
        batchId,
        batch.slot_date || 'today',
        batch.slot_time,
        item.price,
        tax,
        newFee,
        ALGO_CONSTANTS.DROP_POINT_DISCOUNT,
        total,
        dp?.id ?? null,
        new Date().toISOString(),
      );

      db.prepare(
        `INSERT INTO order_items (id, order_id, menu_item_id, qty, options_json, price) VALUES (?, ?, ?, 1, '{}', ?)`,
      ).run(`oi-${oid}`, oid, item.id, item.price);

      db.prepare(
        `INSERT INTO payments (id, order_id, method, status, amount, split_json) VALUES (?, ?, 'UPI', 'PAID', ?, '[]')`,
      ).run(`pay-${oid}`, oid, total);

      added++;
    }
  });

  tx();

  const totalCount = currentOrders.length + added;
  const newFee = getDynamicFee(totalCount, batch.capacity);
  db.prepare(`UPDATE batches SET fee_tier = ? WHERE id = ?`).run(newFee, batchId);

  if (newFee < oldFee) {
    const notified = db
      .prepare(`SELECT DISTINCT user_id FROM orders WHERE batch_id = ? AND status != 'CANCELLED'`)
      .all(batchId) as { user_id: string }[];
    for (const row of notified) {
      createNotification(
        db,
        row.user_id,
        'FEE_DROP',
        `Delivery fee dropped to ₹${newFee}!`,
        `${totalCount}/${batch.capacity} orders are now pooled for your ${batch.slot_time} Main Gate trip.`,
      );
    }
  }

  let locked = false;
  if (totalCount >= batch.capacity) {
    lockAndRouteBatch(db, batchId);
    locked = true;
  } else {
    broadcastBatchOrders(db, batchId);
  }

  return { added, locked };
}

const STAGE_DURATIONS_1X: Record<string, number> = {
  LOCKED: 35,
  PREPARING: 75,
  PICKED_UP: 45,
  EN_ROUTE: 300,
  ARRIVED: 45,
};

const NEXT_BATCH_STAGE: Record<string, { batchStatus: BatchStatus; orderStatus: OrderStatus; title: string; body: string }> = {
  LOCKED: {
    batchStatus: 'PREPARING',
    orderStatus: 'PREPARING',
    title: 'Kitchens are preparing your batch',
    body: 'Restaurants have started cooking all pooled orders together.',
  },
  PREPARING: {
    batchStatus: 'PICKED_UP',
    orderStatus: 'PICKED_UP',
    title: 'Rider picked up orders!',
    body: 'Your Campus Pool rider has collected all sealed bags.',
  },
  PICKED_UP: {
    batchStatus: 'EN_ROUTE',
    orderStatus: 'EN_ROUTE',
    title: 'On the way to Main Gate!',
    body: 'Follow your rider live along the Dijkstra shortest path.',
  },
  EN_ROUTE: {
    batchStatus: 'ARRIVED',
    orderStatus: 'ARRIVED',
    title: 'Rider arrived at Main Gate!',
    body: 'Head to the campus Main Gate to collect your order.',
  },
  ARRIVED: {
    batchStatus: 'DELIVERED',
    orderStatus: 'DELIVERED',
    title: 'Order Delivered! Enjoy your meal',
    body: 'You earned +50 Campus Pool reward points. Rate your food & rider!',
  },
};

function tickSimulation(): void {
  try {
    const db = getDb();
    const factor = getTimeFactor(db);
    const simulateRider = getSimulateRiderEnabled(db);
    const now = getDemoNow(db);

    if (!simulateRider) return;

    // 1. Evaluate OPEN batches
    const openBatches = db.prepare(`SELECT * FROM batches WHERE status = 'OPEN'`).all() as any[];
    for (const batch of openBatches) {
      let closesAtIso = batch.closes_at;
      if (factor > 1) {
        const accelerated = new Date(new Date(batch.closes_at).getTime() - (factor - 1) * 1000);
        closesAtIso = accelerated.toISOString();
        db.prepare(`UPDATE batches SET closes_at = ? WHERE id = ?`).run(closesAtIso, batch.id);
      }

      const orderCount = (
        db.prepare(`SELECT COUNT(*) as c FROM orders WHERE batch_id = ? AND status != 'CANCELLED'`).get(batch.id) as {
          c: number;
        }
      ).c;

      const decision = evaluateBatchState({
        status: 'OPEN',
        orderCount,
        capacity: batch.capacity,
        closesAtIso,
        now,
      });

      if (decision === 'LOCK') {
        lockAndRouteBatch(db, batch.id);
      } else if (decision === 'CANCEL_TO_SOLO') {
        cancelLowTurnoutBatch(db, batch.id);
      }
    }

    // 2. Progress active batches (LOCKED -> DELIVERED)
    const activeBatches = db
      .prepare(`SELECT * FROM batches WHERE status IN ('LOCKED','PREPARING','PICKED_UP','EN_ROUTE','ARRIVED')`)
      .all() as any[];

    for (const batch of activeBatches) {
      const elapsedKey = `batch_stage_elapsed:${batch.id}`;
      const prevElapsed = Number(
        (db.prepare(`SELECT value FROM sim_state WHERE key = ?`).get(elapsedKey) as { value: string } | undefined)
          ?.value ?? 0,
      );
      const nextElapsed = prevElapsed + factor;
      const stageDuration = STAGE_DURATIONS_1X[batch.status] ?? 60;

      if (batch.status === 'EN_ROUTE') {
        const progress = Math.min(1, nextElapsed / stageDuration);
        db.prepare(`INSERT OR REPLACE INTO sim_state (key, value) VALUES (?, ?)`).run(
          `batch_progress:${batch.id}`,
          progress.toFixed(4),
        );
        if (batch.rider_id && batch.route_id) {
          const route = db.prepare('SELECT polyline_json FROM routes WHERE id = ?').get(batch.route_id) as
            | { polyline_json: string }
            | undefined;
          if (route) {
            const poly = JSON.parse(route.polyline_json || '[]') as [number, number][];
            const pos = interpolatePolyline(poly, progress);
            if (pos) {
              db.prepare(
                `UPDATE simulated_riders SET status = 'EN_ROUTE', current_lat = ?, current_lng = ? WHERE id = ?`,
              ).run(pos[0], pos[1], batch.rider_id);
            }
          }
        }
      }

      if (nextElapsed >= stageDuration) {
        const transition = NEXT_BATCH_STAGE[batch.status];
        if (transition) {
          db.prepare(`UPDATE batches SET status = ? WHERE id = ?`).run(transition.batchStatus, batch.id);
          db.prepare(`UPDATE orders SET status = ? WHERE batch_id = ? AND status != 'CANCELLED'`).run(
            transition.orderStatus,
            batch.id,
          );
          db.prepare(`INSERT OR REPLACE INTO sim_state (key, value) VALUES (?, '0')`).run(elapsedKey);

          if (transition.batchStatus === 'DELIVERED') {
            db.prepare(`INSERT OR REPLACE INTO sim_state (key, value) VALUES (?, '1')`).run(
              `batch_progress:${batch.id}`,
            );
            if (batch.rider_id) {
              db.prepare(`UPDATE simulated_riders SET status = 'IDLE' WHERE id = ?`).run(batch.rider_id);
            }
          }

          const batchUsers = db
            .prepare(`SELECT DISTINCT user_id FROM orders WHERE batch_id = ? AND status != 'CANCELLED'`)
            .all(batch.id) as { user_id: string }[];
          for (const row of batchUsers) {
            createNotification(db, row.user_id, `ORDER_${transition.orderStatus}`, transition.title, transition.body);
            if (transition.batchStatus === 'DELIVERED') {
              updateUserRewardPoints(db, row.user_id, 50, `Pooled delivery completed (${batch.slot_time})`);
            }
          }
        }
      } else {
        db.prepare(`INSERT OR REPLACE INTO sim_state (key, value) VALUES (?, ?)`).run(elapsedKey, String(nextElapsed));
      }

      broadcastBatchOrders(db, batch.id);
    }
  } catch (err) {
    logger.error({ err }, 'Simulation tick error');
  }
}

export function startSimulationEngine(): void {
  if (engineTimer) return;
  engineTimer = setInterval(tickSimulation, 1000);
  heartbeatTimer = setInterval(() => {
    for (const subs of orderStreams.values()) {
      for (const res of subs) {
        try {
          res.write(': heartbeat\n\n');
        } catch {
          // ignore
        }
      }
    }
    for (const subs of notificationStreams.values()) {
      for (const res of subs) {
        try {
          res.write(': heartbeat\n\n');
        } catch {
          // ignore
        }
      }
    }
  }, 20_000);
  logger.info('Campus Pool simulation engine started (1s tick, 20s SSE heartbeat)');
}

export function stopSimulationEngine(): void {
  if (engineTimer) {
    clearInterval(engineTimer);
    engineTimer = null;
  }
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
}
