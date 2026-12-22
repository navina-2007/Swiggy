import { ALGO_CONSTANTS, BULK_DISCOUNT_TIERS, DeliveryMode, FEE_TIERS } from '../../../shared/constants';

export interface FeeBreakdown {
  tierFee: number;
  dropPointDiscount: number;
  finalDeliveryFee: number;
  soloFee: number;
  savingsVsSolo: number;
  fillRatio: number;
  nextTierNeeded: number | null;
  nextTierFee: number | null;
}

/**
 * Computes the pooled delivery fee tier from batch fill ratio.
 * Complexity: O(1) (fixed 5 tiers).
 */
export function getDynamicFee(orderCount: number, capacity: number = ALGO_CONSTANTS.BATCH_CAPACITY): number {
  const safeCap = Math.max(1, capacity);
  const ratio = Math.min(1, Math.max(0, orderCount / safeCap));
  for (const tier of FEE_TIERS) {
    if (ratio >= tier.minRatio && ratio < tier.maxRatio) {
      return tier.fee;
    }
  }
  return ALGO_CONSTANTS.MIN_FEE;
}

/**
 * Returns how many additional orders are needed to reach the next lower fee tier.
 * Complexity: O(1).
 */
export function getNextTierInfo(
  orderCount: number,
  capacity: number = ALGO_CONSTANTS.BATCH_CAPACITY,
): { needed: number | null; nextFee: number | null } {
  const currentFee = getDynamicFee(orderCount, capacity);
  const safeCap = Math.max(1, capacity);

  for (const tier of FEE_TIERS) {
    if (tier.fee < currentFee) {
      const targetCount = Math.ceil(tier.minRatio * safeCap);
      const needed = Math.max(1, targetCount - orderCount);
      if (orderCount + needed <= safeCap) {
        return { needed, nextFee: tier.fee };
      }
    }
  }
  return { needed: null, nextFee: null };
}

/**
 * Computes final delivery fee, solo comparison fee, and savings.
 * Complexity: O(1).
 */
export function calculateDeliveryPricing(params: {
  orderCount: number;
  capacity?: number;
  mode: DeliveryMode;
  hasDropPoint: boolean;
}): FeeBreakdown {
  const capacity = params.capacity ?? ALGO_CONSTANTS.BATCH_CAPACITY;
  const soloFee = Math.round(ALGO_CONSTANTS.BASE_FEE * ALGO_CONSTANTS.SOLO_MULTIPLIER);

  if (params.mode === 'SOLO') {
    return {
      tierFee: soloFee,
      dropPointDiscount: 0,
      finalDeliveryFee: soloFee,
      soloFee,
      savingsVsSolo: 0,
      fillRatio: 1,
      nextTierNeeded: null,
      nextTierFee: null,
    };
  }

  const tierFee = getDynamicFee(params.orderCount, capacity);
  const dropPointDiscount = params.hasDropPoint ? ALGO_CONSTANTS.DROP_POINT_DISCOUNT : 0;
  const finalDeliveryFee = Math.max(0, tierFee - dropPointDiscount);
  const next = getNextTierInfo(params.orderCount, capacity);

  return {
    tierFee,
    dropPointDiscount,
    finalDeliveryFee,
    soloFee,
    savingsVsSolo: Math.max(0, soloFee - finalDeliveryFee),
    fillRatio: Math.min(1, params.orderCount / Math.max(1, capacity)),
    nextTierNeeded: next.needed,
    nextTierFee: next.nextFee,
  };
}

/**
 * Computes bulk order discount percentage & extra prep-time warning.
 * 10+ items: 5%, 25+ items: 8%, 50+ items: 12%.
 */
export function calculateBulkDiscount(subtotal: number, totalItems: number): {
  pct: number;
  discountAmount: number;
  extraPrepMin: number;
  tierLabel: string | null;
} {
  for (const tier of BULK_DISCOUNT_TIERS) {
    if (totalItems >= tier.minItems) {
      return {
        pct: tier.pct,
        discountAmount: Math.round((subtotal * tier.pct) / 100),
        extraPrepMin: tier.extraPrepMin,
        tierLabel: tier.label,
      };
    }
  }
  return { pct: 0, discountAmount: 0, extraPrepMin: 0, tierLabel: null };
}

/**
 * Estimates delivery partner earnings for a pooled trip vs delivering each order solo.
 */
export function calculateRiderEarnings(params: {
  ordersCount: number;
  pooledDistanceKm: number;
  naiveSoloDistanceKm: number;
}): {
  earningsPerTrip: number;
  soloEquivalentEarnings: number;
  earningsPerKm: number;
  soloEarningsPerKm: number;
} {
  const safeOrders = Math.max(1, params.ordersCount);
  const safePooledKm = Math.max(1, params.pooledDistanceKm);
  const safeSoloKm = Math.max(safePooledKm, params.naiveSoloDistanceKm);

  const earningsPerTrip = Math.round(
    safeOrders * ALGO_CONSTANTS.RIDER_BASE_PAY_PER_ORDER +
      safePooledKm * ALGO_CONSTANTS.COST_PER_KM * 0.65,
  );
  // Solo earnings per order (driver must travel all separate round trips)
  const soloEquivalentEarnings = Math.round(
    safeOrders * ALGO_CONSTANTS.RIDER_BASE_PAY_PER_ORDER +
      safeSoloKm * ALGO_CONSTANTS.COST_PER_KM * 0.45,
  );

  return {
    earningsPerTrip,
    soloEquivalentEarnings,
    earningsPerKm: Number((earningsPerTrip / safePooledKm).toFixed(1)),
    soloEarningsPerKm: Number((soloEquivalentEarnings / safeSoloKm).toFixed(1)),
  };
}
