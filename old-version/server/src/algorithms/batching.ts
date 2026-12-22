import { ALGO_CONSTANTS, BatchStatus } from '../../../shared/constants';

const ALLOWED_TRANSITIONS: Record<BatchStatus, BatchStatus[]> = {
  OPEN: ['LOCKED', 'CANCELLED'],
  LOCKED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['PICKED_UP'],
  PICKED_UP: ['EN_ROUTE'],
  EN_ROUTE: ['ARRIVED'],
  ARRIVED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

/**
 * Validates batch state-machine transitions.
 * Complexity: O(1).
 */
export function canTransitionBatch(from: BatchStatus, to: BatchStatus): boolean {
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

/**
 * Computes the batch closes_at ISO timestamp capped by BATCH_WINDOW_MIN
 * to protect food quality and avoid unbounded wait times.
 * Complexity: O(1).
 */
export function computeBatchCloseTime(
  now: Date = new Date(),
  windowMin: number = ALGO_CONSTANTS.BATCH_WINDOW_MIN,
): string {
  const cappedWindow = Math.min(ALGO_CONSTANTS.BATCH_WINDOW_MIN, Math.max(5, windowMin));
  return new Date(now.getTime() + cappedWindow * 60_000).toISOString();
}

/**
 * Evaluates whether an OPEN batch should lock, cancel (convert to solo), or stay open.
 * Complexity: O(1).
 */
export function evaluateBatchState(params: {
  status: BatchStatus;
  orderCount: number;
  capacity: number;
  closesAtIso: string;
  now?: Date;
  minBatchOrders?: number;
}): 'STAY_OPEN' | 'LOCK' | 'CANCEL_TO_SOLO' {
  if (params.status !== 'OPEN') return 'STAY_OPEN';
  const now = params.now ?? new Date();
  const closesAt = new Date(params.closesAtIso);
  const minOrders = params.minBatchOrders ?? ALGO_CONSTANTS.MIN_BATCH_ORDERS;

  if (params.orderCount >= params.capacity) {
    return 'LOCK';
  }
  if (now.getTime() >= closesAt.getTime()) {
    if (params.orderCount >= minOrders) return 'LOCK';
    return 'CANCEL_TO_SOLO';
  }
  return 'STAY_OPEN';
}
