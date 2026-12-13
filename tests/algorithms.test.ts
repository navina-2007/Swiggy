import { describe, expect, it } from 'vitest';
import { canTransitionBatch, computeBatchCloseTime, evaluateBatchState } from '../server/src/algorithms/batching';
import { clusterOrders, haversineKm, type ClusterableOrder } from '../server/src/algorithms/clustering';
import { calculateDeliveryPricing, getDynamicFee, getNextTierInfo } from '../server/src/algorithms/pricing';
import { assignBestRider } from '../server/src/algorithms/riderAssignment';
import { hasValidPrecedence, optimiseRoute } from '../server/src/algorithms/routing';

describe('Pricing & Dynamic Fee Tiers', () => {
  it('computes exact fee tiers by fill ratio', () => {
    expect(getDynamicFee(1, 10)).toBe(49); // 10% < 20%
    expect(getDynamicFee(2, 10)).toBe(39); // 20%
    expect(getDynamicFee(4, 10)).toBe(29); // 40%
    expect(getDynamicFee(6, 10)).toBe(19); // 60%
    expect(getDynamicFee(8, 10)).toBe(9);  // 80%
    expect(getDynamicFee(10, 10)).toBe(9); // 100%
  });

  it('applies ₹5 drop-point discount and solo 1.6x fee', () => {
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

  it('reports next tier order count accurately', () => {
    expect(getNextTierInfo(4, 10)).toEqual({ needed: 2, nextFee: 19 });
    expect(getNextTierInfo(9, 10)).toEqual({ needed: null, nextFee: null });
  });
});

describe('Batching State Machine', () => {
  it('validates allowed and disallowed transitions', () => {
    expect(canTransitionBatch('OPEN', 'LOCKED')).toBe(true);
    expect(canTransitionBatch('LOCKED', 'PREPARING')).toBe(true);
    expect(canTransitionBatch('OPEN', 'DELIVERED')).toBe(false);
    expect(canTransitionBatch('DELIVERED', 'OPEN')).toBe(false);
  });

  it('locks when full or window expires with >= MIN_BATCH_ORDERS, cancels to solo otherwise', () => {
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

describe('Spatial & Constraint Clustering', () => {
  const makeOrder = (id: string, overrides: Partial<ClusterableOrder> = {}): ClusterableOrder => ({
    id,
    campusId: 'campus-1',
    slotTime: '8:00 PM',
    restaurantId: 'rest-1',
    restaurantName: 'Biryani House',
    restaurantLat: 18.545,
    restaurantLng: 73.776,
    prepTimeMin: 15,
    dropPointId: 'dp-1',
    dropPointName: 'Main Gate',
    dropLat: 18.5105,
    dropLng: 73.712,
    isVeg: true,
    ...overrides,
  });

  it('computes accurate Haversine distance', () => {
    const dist = haversineKm(18.545, 73.776, 18.5105, 73.712);
    expect(dist).toBeGreaterThan(7);
    expect(dist).toBeLessThan(9);
  });

  it('enforces max pickups per trip (3), max prep gap (10m), and veg/non-veg packing bags', () => {
    const orders: ClusterableOrder[] = [
      makeOrder('o1', { restaurantId: 'r1', restaurantLat: 18.545, isVeg: true }),
      makeOrder('o2', { restaurantId: 'r2', restaurantLat: 18.546, isVeg: false }),
      makeOrder('o3', { restaurantId: 'r3', restaurantLat: 18.547, isVeg: true }),
      makeOrder('o4', { restaurantId: 'r4', restaurantLat: 18.548, isVeg: false }), // 4th distinct restaurant -> new cluster
      makeOrder('o5', { restaurantId: 'r1', prepTimeMin: 35, isVeg: true }), // prep gap > 10 -> new cluster
    ];

    const clusters = clusterOrders(orders, { capacity: 10, maxPickupsPerTrip: 3, maxPrepGapMin: 10 });
    expect(clusters.length).toBeGreaterThanOrEqual(3);
    for (const c of clusters) {
      expect(c.restaurantIds.length).toBeLessThanOrEqual(3);
      expect(c.maxPrepTimeMin - c.minPrepTimeMin).toBeLessThanOrEqual(10);
      expect(c.vegBagOrderIds.length + c.nonVegBagOrderIds.length).toBe(c.orders.length);
    }
  });
});

describe('Route Optimisation (Nearest-Neighbour + 2-Opt with Precedence)', () => {
  it('enforces pickup-before-drop precedence for all orders', () => {
    const route = optimiseRoute(
      [
        {
          orderId: 'o1',
          restaurantId: 'r1',
          restaurantName: 'Udupi Dosa',
          restaurantLat: 18.548,
          restaurantLng: 73.779,
          prepTimeMin: 12,
          dropPointId: 'dp1',
          dropPointName: 'Hostel Gate',
          dropLat: 18.5105,
          dropLng: 73.712,
        },
        {
          orderId: 'o2',
          restaurantId: 'r2',
          restaurantName: 'Biryani House',
          restaurantLat: 18.545,
          restaurantLng: 73.776,
          prepTimeMin: 16,
          dropPointId: 'dp2',
          dropPointName: 'Library Plaza',
          dropLat: 18.5095,
          dropLng: 73.7135,
        },
      ],
      { lat: 18.55, lng: 73.78 },
    );

    expect(route.stops.length).toBe(4);
    const seenPickups = new Set<string>();
    for (const stop of route.stops) {
      if (stop.type === 'PICKUP') {
        seenPickups.add(stop.refId);
      } else {
        // Every pickup must have happened before first drop in this 2-stop campus drop scenario
        expect(seenPickups.size).toBeGreaterThanOrEqual(1);
      }
    }
    // Specifically verify every order's restaurant appears before its drop point
    const idxR1 = route.stops.findIndex((s) => s.type === 'PICKUP' && s.refId === 'r1');
    const idxD1 = route.stops.findIndex((s) => s.type === 'DROP' && s.refId === 'dp1');
    const idxR2 = route.stops.findIndex((s) => s.type === 'PICKUP' && s.refId === 'r2');
    const idxD2 = route.stops.findIndex((s) => s.type === 'DROP' && s.refId === 'dp2');
    expect(idxR1).toBeLessThan(idxD1);
    expect(idxR2).toBeLessThan(idxD2);

    expect(route.distanceKm).toBeLessThan(route.baselineSoloDistanceKm);
    expect(route.etaMinutes['o1']).toBeGreaterThan(0);
    expect(route.etaMinutes['o2']).toBeGreaterThan(0);
  });

  it('rejects tours that violate pickup-before-drop precedence', () => {
    expect(
      hasValidPrecedence([
        { key: 'D:1', type: 'DROP', refId: '1', name: 'Drop', lat: 0, lng: 0, orderIds: ['o1'], requiredPickupKeys: ['P:1'] },
        { key: 'P:1', type: 'PICKUP', refId: '1', name: 'Pickup', lat: 0, lng: 0, orderIds: ['o1'], requiredPickupKeys: [] },
      ]),
    ).toBe(false);
  });
});

describe('Simulated Rider Assignment', () => {
  it('assigns lowest cost rider = distance + 2 * load', () => {
    const res = assignBestRider(
      [
        { id: 'r1', name: 'Close Busy', lat: 18.545, lng: 73.776, currentLoad: 3, status: 'IDLE' },
        { id: 'r2', name: 'Nearby Free', lat: 18.548, lng: 73.779, currentLoad: 0, status: 'IDLE' },
      ],
      18.545,
      73.776,
    );
    expect(res?.riderId).toBe('r2');
  });
});
