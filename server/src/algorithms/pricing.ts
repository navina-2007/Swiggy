import { ALGO_CONSTANTS, DeliveryMode, FEE_TIERS } from '../../../shared/constants';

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
