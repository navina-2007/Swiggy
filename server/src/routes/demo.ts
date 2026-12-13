import { Router } from 'express';
import { ALGO_CONSTANTS, SLOT_TIMES } from '../../../shared/constants';
import { demoSimulateSchema, timeFactorSchema } from '../../../shared/schemas';
import type { DemoSimulationResult, DemoSimulationStep } from '../../../shared/types';
import { clusterOrders, haversineKm, type ClusterableOrder } from '../algorithms/clustering';
import { optimiseRoute } from '../algorithms/routing';
import { getDb, mapCampus, seedDatabaseIfEmpty } from '../db';
import { AppError } from '../middleware/errors';
import { validateBody } from '../middleware/validate';
import { getTimeFactor, setTimeFactor } from '../simulation/engine';

const router = Router();

const CLUSTER_COLORS = ['#FC8019', '#1BA672', '#3B82F6', '#8B5CF6', '#EC4899', '#F59E0B', '#06B6D4', '#EF4444'];

router.post('/simulate', validateBody(demoSimulateSchema), (req, res, next) => {
  try {
    const db = getDb();
    const { campusId, orders: orderCount, capacity, window: windowMin } = req.body;

    const campusRow = db.prepare('SELECT * FROM campuses WHERE id = ?').get(campusId) as any;
    if (!campusRow) throw new AppError(404, 'NOT_FOUND', 'Campus not found.');
    const campus = mapCampus(campusRow);

    const dropPoints = db.prepare('SELECT * FROM drop_points WHERE campus_id = ?').all(campusId) as any[];
    const restaurants = db.prepare('SELECT * FROM restaurants').all() as any[];

    // Generate deterministic-feel realistic campus orders
    const generatedOrders: ClusterableOrder[] = [];
    for (let i = 0; i < orderCount; i++) {
      const rest = restaurants[(i * 7 + (i % 3)) % restaurants.length];
      const dp = dropPoints[i % Math.max(1, dropPoints.length)];
      // Concentrate orders into realistic evening/dinner slots proportionally to windowMin
      const slotPool = windowMin >= 30 ? [SLOT_TIMES[2]] : [SLOT_TIMES[1], SLOT_TIMES[2]];
      const slot = slotPool[i % slotPool.length];
      generatedOrders.push({
        id: `sim-ord-${i + 1}`,
        campusId: campus.id,
        slotTime: slot,
        restaurantId: rest.id,
        restaurantName: rest.name,
        restaurantLat: rest.lat,
        restaurantLng: rest.lng,
        prepTimeMin: rest.prep_time_min,
        dropPointId: dp?.id ?? `dp-${campus.id}-1`,
        dropPointName: dp?.name ?? 'Main Hostel Gate',
        dropLat: dp?.lat ?? campus.lat,
        dropLng: dp?.lng ?? campus.lng,
        isVeg: Boolean(rest.is_veg) || i % 2 === 0,
      });
    }

    // 1. Baseline: each order is a separate round trip
    let baselineDist = 0;
    let baselineTimeSum = 0;
    for (const o of generatedOrders) {
      const oneWay = haversineKm(o.restaurantLat, o.restaurantLng, o.dropLat, o.dropLng);
      baselineDist += 2 * oneWay;
      baselineTimeSum += o.prepTimeMin + (oneWay / ALGO_CONSTANTS.AVG_SPEED_KMPH) * 60 + 5;
    }

    const baselineMetrics = {
      totalDistanceKm: Number(baselineDist.toFixed(1)),
      numTrips: orderCount,
      totalDeliveryCost: Math.round(baselineDist * ALGO_CONSTANTS.COST_PER_KM),
      fuelLiters: Number((baselineDist / 40).toFixed(2)),
      co2Kg: Number((baselineDist * 0.12).toFixed(1)),
      avgDeliveryTimeMin: Math.round(baselineTimeSum / Math.max(1, orderCount)),
      avgOrdersPerTrip: 1,
    };

    // 2. Pooled: cluster + optimise routes
    const clusters = clusterOrders(generatedOrders, { capacity });
    const optimisedClusters: DemoSimulationResult['clusters'] = [];
    const nnSnapshotClusters: DemoSimulationStep['clusters'] = [];
    let pooledDist = 0;
    let pooledWeightedTime = 0;

    clusters.forEach((c, idx) => {
      const color = CLUSTER_COLORS[idx % CLUSTER_COLORS.length];
      const route = optimiseRoute(
        c.orders.map((o) => ({
          orderId: o.id,
          restaurantId: o.restaurantId,
          restaurantName: o.restaurantName,
          restaurantLat: o.restaurantLat,
          restaurantLng: o.restaurantLng,
          prepTimeMin: o.prepTimeMin,
          dropPointId: o.dropPointId,
          dropPointName: o.dropPointName,
          dropLat: o.dropLat,
          dropLng: o.dropLng,
        })),
      );

      pooledDist += route.distanceKm;
      const etaValues = Object.values(route.etaMinutes);
      const avgClusterEta =
        etaValues.length > 0 ? etaValues.reduce((a, b) => a + b, 0) / etaValues.length : route.totalDurationMin;
      pooledWeightedTime += avgClusterEta * c.orders.length;

      const restMap = new Map<string, { id: string; name: string; lat: number; lng: number }>();
      for (const o of c.orders) {
        if (!restMap.has(o.restaurantId)) {
          restMap.set(o.restaurantId, { id: o.restaurantId, name: o.restaurantName, lat: o.restaurantLat, lng: o.restaurantLng });
        }
      }

      optimisedClusters.push({
        id: c.id,
        color,
        orderCount: c.orders.length,
        restaurants: [...restMap.values()],
        stops: route.stops,
        polyline: route.polyline,
        distanceKm: route.distanceKm,
        estimatedDurationMin: route.totalDurationMin,
      });

      nnSnapshotClusters.push({
        id: c.id,
        color,
        orderCount: c.orders.length,
        restaurants: [...restMap.values()].map((r) => r.name),
        stops: route.stops,
        polyline: route.stops.map((s) => [s.lat, s.lng]),
        distanceKm: route.nnDistanceKm,
      });
    });

    const pooledMetrics = {
      totalDistanceKm: Number(pooledDist.toFixed(1)),
      numTrips: clusters.length,
      totalDeliveryCost: Math.round(pooledDist * ALGO_CONSTANTS.COST_PER_KM),
      fuelLiters: Number((pooledDist / 40).toFixed(2)),
      co2Kg: Number((pooledDist * 0.12).toFixed(1)),
      avgDeliveryTimeMin: Math.round(pooledWeightedTime / Math.max(1, orderCount)),
      avgOrdersPerTrip: Number((orderCount / Math.max(1, clusters.length)).toFixed(1)),
    };

    const pct = (base: number, pooled: number) =>
      base > 0 ? Number((((base - pooled) / base) * 100).toFixed(1)) : 0;

    // 3. Build Step-Through Algorithm Trace
    const steps: DemoSimulationStep[] = [
      {
        stepIndex: 0,
        phase: 'ARRIVAL',
        title: '1. Student Orders Arrive',
        description: `${orderCount} students at ${campus.shortName} placed orders across ${restaurants.length} city restaurants.`,
        clusters: [],
      },
      {
        stepIndex: 1,
        phase: 'BUCKET',
        title: '2. Time-Slot Bucketing',
        description: `Orders are grouped into ${windowMin}-minute slot buckets to synchronize kitchen prep without hurting food freshness.`,
        clusters: optimisedClusters.slice(0, Math.ceil(optimisedClusters.length / 2)).map((c) => ({
          id: c.id,
          color: c.color,
          orderCount: c.orderCount,
          restaurants: c.restaurants.map((r) => r.name),
          stops: [],
          polyline: [],
          distanceKm: 0,
        })),
      },
      {
        stepIndex: 2,
        phase: 'CLUSTER',
        title: '3. Haversine Spatial Clustering',
        description: `Agglomerative clustering forms ${clusters.length} compatible trips (≤ ${ALGO_CONSTANTS.MAX_PICKUPS_PER_TRIP} pickups, ≤ ${ALGO_CONSTANTS.MAX_PREP_GAP_MIN}m prep gap, ≤ ${capacity} orders).`,
        clusters: optimisedClusters.map((c) => ({
          id: c.id,
          color: c.color,
          orderCount: c.orderCount,
          restaurants: c.restaurants.map((r) => r.name),
          stops: c.stops.filter((s) => s.type === 'PICKUP'),
          polyline: [],
          distanceKm: 0,
        })),
      },
      {
        stepIndex: 3,
        phase: 'ROUTE_NN',
        title: '4. Nearest-Neighbour Construction',
        description: `Builds feasible multi-pickup, multi-drop tours enforcing pickup-before-drop precedence.`,
        clusters: nnSnapshotClusters,
      },
      {
        stepIndex: 4,
        phase: 'ROUTE_2OPT',
        title: '5. 2-Opt Route Refinement',
        description: `Swaps edges inside each cluster while preserving pickup precedence, trimming total travel to ${pooledMetrics.totalDistanceKm} km.`,
        clusters: optimisedClusters.map((c) => ({
          id: c.id,
          color: c.color,
          orderCount: c.orderCount,
          restaurants: c.restaurants.map((r) => r.name),
          stops: c.stops,
          polyline: c.polyline,
          distanceKm: c.distanceKm,
        })),
      },
      {
        stepIndex: 5,
        phase: 'DONE',
        title: '6. Pooled Dispatch Ready',
        description: `Saved ${pct(baselineMetrics.totalDistanceKm, pooledMetrics.totalDistanceKm)}% distance and cut trips from ${baselineMetrics.numTrips} down to ${pooledMetrics.numTrips}!`,
        clusters: optimisedClusters.map((c) => ({
          id: c.id,
          color: c.color,
          orderCount: c.orderCount,
          restaurants: c.restaurants.map((r) => r.name),
          stops: c.stops,
          polyline: c.polyline,
          distanceKm: c.distanceKm,
        })),
      },
    ];

    const result: DemoSimulationResult = {
      campus,
      orderCount,
      capacity,
      windowMin,
      baseline: baselineMetrics,
      pooled: pooledMetrics,
      savings: {
        distancePct: pct(baselineMetrics.totalDistanceKm, pooledMetrics.totalDistanceKm),
        tripsPct: pct(baselineMetrics.numTrips, pooledMetrics.numTrips),
        costPct: pct(baselineMetrics.totalDeliveryCost, pooledMetrics.totalDeliveryCost),
        fuelPct: pct(baselineMetrics.fuelLiters, pooledMetrics.fuelLiters),
        timeDiffMin: pooledMetrics.avgDeliveryTimeMin - baselineMetrics.avgDeliveryTimeMin,
      },
      clusters: optimisedClusters,
      steps,
    };

    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/demo/time-factor', (_req, res) => {
  res.json({ factor: getTimeFactor() });
});

router.post('/demo/time-factor', validateBody(timeFactorSchema), (req, res) => {
  setTimeFactor(req.body.factor);
  res.json({ factor: req.body.factor });
});

router.post('/demo/reset', (_req, res) => {
  const db = getDb();
  seedDatabaseIfEmpty(db, true);
  res.json({ reset: true, factor: 1 });
});

export default router;
