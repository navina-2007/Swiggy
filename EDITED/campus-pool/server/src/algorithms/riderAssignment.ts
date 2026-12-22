import { haversineKm } from './clustering';

export interface CandidateRider {
  id: string;
  name: string;
  lat: number;
  lng: number;
  currentLoad: number;
  status: 'IDLE' | 'ASSIGNED' | 'EN_ROUTE';
}

export interface RiderAssignmentResult {
  riderId: string;
  cost: number;
  distanceToPickupKm: number;
}

/**
 * Selects the optimal virtual rider for a locked batch using greedy cost matching:
 * cost = distance(rider, firstPickup) + 2 * currentLoad
 * Prefers IDLE riders; falls back to lowest-cost active rider if all are busy.
 *
 * Time Complexity: O(R) where R is the virtual rider pool size (8).
 */
export function assignBestRider(
  riders: CandidateRider[],
  firstPickupLat: number,
  firstPickupLng: number,
): RiderAssignmentResult | null {
  if (riders.length === 0) return null;

  const idleRiders = riders.filter((r) => r.status === 'IDLE');
  const pool = idleRiders.length > 0 ? idleRiders : riders;

  let best: RiderAssignmentResult | null = null;
  for (const rider of pool) {
    const dist = haversineKm(rider.lat, rider.lng, firstPickupLat, firstPickupLng);
    const cost = dist + 2 * rider.currentLoad;
    if (!best || cost < best.cost) {
      best = {
        riderId: rider.id,
        cost: Number(cost.toFixed(2)),
        distanceToPickupKm: Number(dist.toFixed(2)),
      };
    }
  }

  return best;
}
