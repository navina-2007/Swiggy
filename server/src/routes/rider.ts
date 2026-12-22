import { Router } from 'express';
import type { RiderTripSummary } from '../../../shared/types';
import { calculateRiderEarnings } from '../algorithms/pricing';
import { getDb, mapRider, mapRoute } from '../db';
import { requireAuth, type AuthedRequest } from '../middleware/auth';

const router = Router();

/**
 * Delivery Partner (Rider) Trip Summary Panel API.
 * Strictly anonymised: returns order counts and stop labels ("Order #1"),
 * NEVER exposing student names, phones, emails or college IDs.
 */
router.get('/trips', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const campusId = req.query.campus ? String(req.query.campus) : null;

  const rows = db
    .prepare(
      `SELECT b.*, c.name as campus_name, c.distance_from_city_km
       FROM batches b
       JOIN campuses c ON c.id = b.campus_id
       ${campusId ? 'WHERE b.campus_id = ?' : ''}
       ORDER BY
         CASE b.status
           WHEN 'EN_ROUTE' THEN 1
           WHEN 'PICKED_UP' THEN 2
           WHEN 'PREPARING' THEN 3
           WHEN 'LOCKED' THEN 4
           WHEN 'OPEN' THEN 5
           WHEN 'ARRIVED' THEN 6
           WHEN 'DELIVERED' THEN 7
           ELSE 8
         END,
         b.created_at DESC
       LIMIT 12`,
    )
    .all(...(campusId ? [campusId] : [])) as any[];

  const trips: RiderTripSummary[] = rows.map((b) => {
    const orderCount = (
      db
        .prepare(`SELECT COUNT(*) as c FROM orders WHERE batch_id = ? AND status != 'CANCELLED'`)
        .get(b.id) as { c: number }
    ).c;

    const riderRow = b.rider_id
      ? (db.prepare('SELECT * FROM simulated_riders WHERE id = ?').get(b.rider_id) as any)
      : null;
    const routeRow = b.route_id
      ? (db.prepare('SELECT * FROM routes WHERE id = ?').get(b.route_id) as any)
      : null;
    const route = routeRow ? mapRoute(routeRow) : null;

    const pooledDistanceKm = route?.distanceKm || b.distance_from_city_km;
    const naiveSoloDistanceKm =
      route?.comparison?.naiveSoloDistanceKm || b.distance_from_city_km * 2 * Math.max(1, orderCount);

    const earnings = calculateRiderEarnings({
      ordersCount: Math.max(1, orderCount),
      pooledDistanceKm,
      naiveSoloDistanceKm,
    });

    // Ensure stop labels remain anonymised (never expose raw orderIds as user info)
    const stopsSequence = (route?.stops || []).map((s) => ({
      ...s,
      orderLabels: s.orderLabels?.length
        ? s.orderLabels
        : s.orderIds.map((_, idx) => `Order #${idx + 1}`),
      orderIds: [],
    }));

    return {
      batchId: b.id,
      campusId: b.campus_id,
      campusName: b.campus_name,
      slotDate: b.slot_date || 'today',
      slotTime: b.slot_time,
      status: b.status,
      rider: riderRow ? mapRider(riderRow) : null,
      ordersCount: orderCount,
      stopsSequence,
      totalDistanceKm: Number(pooledDistanceKm.toFixed(1)),
      naiveSoloDistanceKm: Number(naiveSoloDistanceKm.toFixed(1)),
      ...earnings,
      comparison: route?.comparison ?? null,
    };
  });

  res.json({ trips });
});

export default router;
