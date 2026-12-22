import { describe, expect, it } from 'vitest';
import type { CampusRoadGraph } from '../shared/types';
import { canTransitionBatch, computeBatchCloseTime, evaluateBatchState } from '../server/src/algorithms/batching';
import { clusterOrders, haversineKm, type ClusterableOrder } from '../server/src/algorithms/clustering';
import { dijkstraShortestPath } from '../server/src/algorithms/dijkstra';
import {
  calculateBulkDiscount,
  calculateDeliveryPricing,
  calculateRiderEarnings,
  getDynamicFee,
  getNextTierInfo,
} from '../server/src/algorithms/pricing';
import { assignBestRider } from '../server/src/algorithms/riderAssignment';
import { computeRouteComparison, hasValidPrecedence, optimiseRoute } from '../server/src/algorithms/routing';
import { isSlotOpen } from '../server/src/algorithms/slots';

describe('Pricing, Bulk Discounts & Dynamic Fee Tiers', () => {
  it('computes exact fee tiers by fill ratio', () => {
    expect(getDynamicFee(1, 10)).toBe(49);
    expect(getDynamicFee(2, 10)).toBe(39);
    expect(getDynamicFee(4, 10)).toBe(29);
    expect(getDynamicFee(6, 10)).toBe(19);
    expect(getDynamicFee(8, 10)).toBe(9);
    expect(getDynamicFee(10, 10)).toBe(9);
  });

  it('applies ₹5 Main Gate discount and solo 1.6x fee', () => {
    const poolDrop = calculateDeliveryPricing({ orderCount: 6, capacity: 10, mode: 'POOL', hasDropPoint: true });
    expect(poolDrop.tierFee).toBe(19);
    expect(poolDrop.dropPointDiscount).toBe(5);
    expect(poolDrop.finalDeliveryFee).toBe(14);
    expect(poolDrop.soloFee).toBe(78);
    expect(poolDrop.savingsVsSolo).toBe(64);

    const solo = calculateDeliveryPricing({ orderCount: 6, capacity: 10, mode: 'SOLO', hasDropPoint: true });
    expect(solo.finalDeliveryFee).toBe(78);
    expect(solo.savingsVsSolo).toBe(0);
  });

  it('calculates bulk order discount tiers accurately', () => {
    expect(calculateBulkDiscount(1000, 9).pct).toBe(0);
    expect(calculateBulkDiscount(1000, 10).pct).toBe(5);
    expect(calculateBulkDiscount(1000, 25).pct).toBe(8);
    expect(calculateBulkDiscount(1000, 50).pct).toBe(12);
    expect(calculateBulkDiscount(1000, 50).discountAmount).toBe(120);
  });

  it('calculates higher rider earnings per km for pooled trips than solo', () => {
    const r = calculateRiderEarnings({ ordersCount: 8, pooledDistanceKm: 24, naiveSoloDistanceKm: 384 });
    expect(r.earningsPerKm).toBeGreaterThan(r.soloEarningsPerKm);
  });

  it('reports next tier order count accurately', () => {
    expect(getNextTierInfo(4, 10)).toEqual({ needed: 2, nextFee: 19 });
    expect(getNextTierInfo(9, 10)).toEqual({ needed: null, nextFee: null });
  });
});

describe('Slot Cutoff Rules (12:30 PM & 7:00 PM, SLOT_CUTOFF_MIN = 45)', () => {
  it('opens/closes today slots exactly 45 minutes before slot time', () => {
    const before1230Cutoff = new Date('2026-12-21T11:30:00');
    expect(isSlotOpen('12:30 PM', 'today', before1230Cutoff)).toBe(true);

    const after1230Cutoff = new Date('2026-12-21T11:50:00');
    expect(isSlotOpen('12:30 PM', 'today', after1230Cutoff)).toBe(false);
    expect(isSlotOpen('7:00 PM', 'today', after1230Cutoff)).toBe(true);
    expect(isSlotOpen('12:30 PM', 'tomorrow', after1230Cutoff)).toBe(true);
  });
});

describe('Batching State Machine', () => {
  it('validates allowed and disallowed transitions', () => {
    expect(canTransitionBatch('OPEN', 'LOCKED')).toBe(true);
    expect(canTransitionBatch('LOCKED', 'PREPARING')).toBe(true);
    expect(canTransitionBatch('OPEN', 'DELIVERED')).toBe(false);
    expect(canTransitionBatch('DELIVERED', 'OPEN')).toBe(false);
  });

  it('locks when full or expired with >= MIN_BATCH_ORDERS, cancels to solo otherwise', () => {
    const past = new Date(Date.now() - 60_000).toISOString();
    const future = new Date(Date.now() + 600_000).toISOString();
    expect(evaluateBatchState({ status: 'OPEN', orderCount: 10, capacity: 10, closesAtIso: future })).toBe('LOCK');
    expect(evaluateBatchState({ status: 'OPEN', orderCount: 3, capacity: 10, closesAtIso: future })).toBe('STAY_OPEN');
    expect(evaluateBatchState({ status: 'OPEN', orderCount: 3, capacity: 10, closesAtIso: past })).toBe('LOCK');
    expect(evaluateBatchState({ status: 'OPEN', orderCount: 1, capacity: 10, closesAtIso: past })).toBe('CANCEL_TO_SOLO');
  });

  it('caps closesAt at BATCH_WINDOW_MIN (20 min)', () => {
    const now = new Date('2026-01-01T12:00:00Z');
    const close = new Date(computeBatchCloseTime(now, 45));
    expect((close.getTime() - now.getTime()) / 60_000).toBe(20);
  });
});

describe('Dijkstra Shortest-Path Routing', () => {
  const sampleGraph: CampusRoadGraph = {
    campusId: 'c1',
    gateNodeId: 'G',
    nodes: [
      { id: 'A', label: 'Rest A', type: 'RESTAURANT', lat: 12.99, lng: 80.19 },
      { id: 'B', label: 'Junction B', type: 'JUNCTION', lat: 12.98, lng: 80.15 },
      { id: 'C', label: 'Junction C', type: 'JUNCTION', lat: 12.97, lng: 80.12 },
      { id: 'D', label: 'Bypass D', type: 'JUNCTION', lat: 12.94, lng: 80.14 },
      { id: 'G', label: 'Main Gate', type: 'GATE', lat: 12.96, lng: 80.02 },
      { id: 'ISOLATED', label: 'Unreachable Node', type: 'JUNCTION', lat: 13.1, lng: 80.3 },
    ],
    edges: [
      { from: 'A', to: 'B', distanceKm: 4, timeMin: 8 },
      { from: 'B', to: 'C', distanceKm: 4, timeMin: 8 },
      { from: 'C', to: 'G', distanceKm: 6, timeMin: 12 },
      { from: 'A', to: 'D', distanceKm: 10, timeMin: 22 },
      { from: 'D', to: 'G', distanceKm: 10, timeMin: 22 },
    ],
  };

  it('finds the true shortest path over the road graph', () => {
    const res = dijkstraShortestPath(sampleGraph, 'A', 'G');
    expect(res.found).toBe(true);
    expect(res.path).toEqual(['A', 'B', 'C', 'G']);
    expect(res.distanceKm).toBe(14);
    expect(res.timeMin).toBe(28);
  });

  it('handles unreachable nodes gracefully', () => {
    const res = dijkstraShortestPath(sampleGraph, 'A', 'ISOLATED');
    expect(res.found).toBe(false);
    expect(res.path).toEqual([]);
    expect(res.distanceKm).toBe(Infinity);
  });

  it('handles equal-weight ties deterministically', () => {
    const tieGraph: CampusRoadGraph = {
      campusId: 't1',
      gateNodeId: 'Z',
      nodes: [
        { id: 'S', label: 'Start', type: 'RESTAURANT', lat: 0, lng: 0 },
        { id: 'X', label: 'X', type: 'JUNCTION', lat: 0, lng: 1 },
        { id: 'Y', label: 'Y', type: 'JUNCTION', lat: 1, lng: 0 },
        { id: 'Z', label: 'End', type: 'GATE', lat: 1, lng: 1 },
      ],
      edges: [
        { from: 'S', to: 'X', distanceKm: 5, timeMin: 10 },
        { from: 'X', to: 'Z', distanceKm: 5, timeMin: 10 },
        { from: 'S', to: 'Y', distanceKm: 5, timeMin: 10 },
        { from: 'Y', to: 'Z', distanceKm: 5, timeMin: 10 },
      ],
    };
    const r1 = dijkstraShortestPath(tieGraph, 'S', 'Z');
    const r2 = dijkstraShortestPath(tieGraph, 'S', 'Z');
    expect(r1.found).toBe(true);
    expect(r1.distanceKm).toBe(10);
    expect(r1.path).toEqual(r2.path);
  });

  it('computes accurate km, time, and fuel savings vs naive solo trips', () => {
    const cmp = computeRouteComparison({
      optimisedDistanceKm: 24,
      optimisedDurationMin: 50,
      naiveSoloDistanceKm: 184,
    });
    expect(cmp.kmSaved).toBe(160);
    expect(cmp.fuelSavedLitres).toBe(4);
    expect(cmp.fuelSavedRupees).toBe(404); // 4 L * ₹101/L
    expect(cmp.minutesSaved).toBeGreaterThan(200);
  });
});

describe('Spatial Clustering & Route Precedence', () => {
  const makeOrder = (id: string, overrides: Partial<ClusterableOrder> = {}): ClusterableOrder => ({
    id,
    campusId: 'campus-1',
    slotTime: '7:00 PM',
    restaurantId: 'rest-ch-1',
    restaurantName: 'Ambur Biryani',
    restaurantLat: 12.996,
    restaurantLng: 80.195,
    prepTimeMin: 15,
    dropPointId: 'dp-campus-1-gate',
    dropPointName: 'SMIET Main Gate',
    dropLat: 12.969,
    dropLng: 80.009,
    isVeg: true,
    ...overrides,
  });

  it('never mixes orders from different colleges into one cluster', () => {
    const orders = [
      makeOrder('o1', { campusId: 'campus-1' }),
      makeOrder('o2', { campusId: 'campus-2' }),
    ];
    const clusters = clusterOrders(orders);
    expect(clusters.length).toBe(2);
    expect(clusters[0].campusId).not.toBe(clusters[1].campusId);
  });

  it('computes Haversine distance and enforces pickup-before-drop precedence', () => {
    const dist = haversineKm(12.996, 80.195, 12.969, 80.009);
    expect(dist).toBeGreaterThan(18);

    const route = optimiseRoute([
      {
        orderId: 'o1',
        restaurantId: 'r1',
        restaurantName: 'Kitchen A',
        restaurantLat: 12.996,
        restaurantLng: 80.195,
        prepTimeMin: 15,
        dropPointId: 'gate',
        dropPointName: 'Main Gate',
        dropLat: 12.969,
        dropLng: 80.009,
      },
      {
        orderId: 'o2',
        restaurantId: 'r2',
        restaurantName: 'Kitchen B',
        restaurantLat: 12.999,
        restaurantLng: 80.201,
        prepTimeMin: 12,
        dropPointId: 'gate',
        dropPointName: 'Main Gate',
        dropLat: 12.969,
        dropLng: 80.009,
      },
    ]);
    const gateIdx = route.stops.findIndex((s) => s.type === 'DROP');
    expect(gateIdx).toBe(route.stops.length - 1);
    expect(
      hasValidPrecedence([
        { key: 'D:1', type: 'DROP', refId: '1', name: 'Drop', lat: 0, lng: 0, orderIds: ['o1'], orderLabels: ['Order #1'], requiredPickupKeys: ['P:1'] },
        { key: 'P:1', type: 'PICKUP', refId: '1', name: 'Pickup', lat: 0, lng: 0, orderIds: ['o1'], orderLabels: ['Order #1'], requiredPickupKeys: [] },
      ]),
    ).toBe(false);
  });

  it('assigns lowest-cost rider = distance + 2 * load', () => {
    const res = assignBestRider(
      [
        { id: 'r1', name: 'Close Busy', lat: 12.996, lng: 80.195, currentLoad: 3, status: 'IDLE' },
        { id: 'r2', name: 'Nearby Free', lat: 12.999, lng: 80.198, currentLoad: 0, status: 'IDLE' },
      ],
      12.996,
      80.195,
    );
    expect(res?.riderId).toBe('r2');
  });
});
