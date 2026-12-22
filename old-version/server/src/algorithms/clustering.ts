import { ALGO_CONSTANTS } from '../../../shared/constants';

export interface ClusterableOrder {
  id: string;
  campusId: string;
  slotTime: string;
  restaurantId: string;
  restaurantName: string;
  restaurantLat: number;
  restaurantLng: number;
  prepTimeMin: number;
  dropLat: number;
  dropLng: number;
  dropPointId: string;
  dropPointName: string;
  isVeg: boolean;
}

export interface OrderCluster {
  id: string;
  campusId: string;
  slotTime: string;
  orders: ClusterableOrder[];
  restaurantIds: string[];
  vegBagOrderIds: string[];
  nonVegBagOrderIds: string[];
  centroidLat: number;
  centroidLng: number;
  minPrepTimeMin: number;
  maxPrepTimeMin: number;
}

export interface ClusterConfig {
  capacity?: number;
  maxPickupsPerTrip?: number;
  maxPrepGapMin?: number;
  maxClusterRadiusKm?: number;
}

const EARTH_RADIUS_KM = 6371;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Great-circle Haversine distance between two coordinates in kilometers.
 * Time Complexity: O(1).
 */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

/**
 * Greedy agglomerative clustering of orders into multi-pickup campus trips.
 *
 * Step 1: Partition orders into (campusId, slotTime) buckets -> O(N).
 * Step 2: Within each bucket, greedily assign each order to the nearest compatible
 *         cluster respecting:
 *         - max batch capacity (default 10)
 *         - max distinct restaurant pickups per trip (default 3)
 *         - max prep-time gap between restaurants (default 10 min)
 *         - max Haversine radius from cluster restaurant centroid (default 3 km)
 *         - veg and non-veg items tracked into separate thermal packing bags
 *
 * Time Complexity: O(N * K) where N is total orders and K is active clusters per bucket
 * (worst-case O(N^2) if every order spawns a new cluster; typical O(N) since K << N).
 * Space Complexity: O(N).
 */
export function clusterOrders(orders: ClusterableOrder[], config: ClusterConfig = {}): OrderCluster[] {
  const capacity = config.capacity ?? ALGO_CONSTANTS.BATCH_CAPACITY;
  const maxPickups = config.maxPickupsPerTrip ?? ALGO_CONSTANTS.MAX_PICKUPS_PER_TRIP;
  const maxPrepGap = config.maxPrepGapMin ?? ALGO_CONSTANTS.MAX_PREP_GAP_MIN;
  const maxRadiusKm = config.maxClusterRadiusKm ?? ALGO_CONSTANTS.MAX_CLUSTER_RADIUS_KM;

  // Group by campus + slot
  const buckets = new Map<string, ClusterableOrder[]>();
  for (const order of orders) {
    const key = `${order.campusId}__${order.slotTime}`;
    const list = buckets.get(key);
    if (list) list.push(order);
    else buckets.set(key, [order]);
  }

  const allClusters: OrderCluster[] = [];
  let clusterCounter = 1;

  for (const [, bucketOrders] of buckets) {
    // Sort by restaurant location + prep time for tighter spatial locality
    const sorted = [...bucketOrders].sort(
      (a, b) => a.restaurantLat - b.restaurantLat || a.prepTimeMin - b.prepTimeMin,
    );

    const bucketClusters: OrderCluster[] = [];

    for (const order of sorted) {
      let bestCluster: OrderCluster | null = null;
      let bestDist = Infinity;

      for (const cluster of bucketClusters) {
        if (cluster.orders.length >= capacity) continue;

        const hasRestaurant = cluster.restaurantIds.includes(order.restaurantId);
        if (!hasRestaurant && cluster.restaurantIds.length >= maxPickups) continue;

        const newMinPrep = Math.min(cluster.minPrepTimeMin, order.prepTimeMin);
        const newMaxPrep = Math.max(cluster.maxPrepTimeMin, order.prepTimeMin);
        if (newMaxPrep - newMinPrep > maxPrepGap) continue;

        const dist = haversineKm(
          cluster.centroidLat,
          cluster.centroidLng,
          order.restaurantLat,
          order.restaurantLng,
        );
        if (dist > maxRadiusKm) continue;

        // Prefer cluster already visiting this restaurant, otherwise closest centroid
        const score = hasRestaurant ? dist * 0.25 : dist;
        if (score < bestDist) {
          bestDist = score;
          bestCluster = cluster;
        }
      }

      if (bestCluster) {
        const prevCount = bestCluster.orders.length;
        bestCluster.orders.push(order);
        if (!bestCluster.restaurantIds.includes(order.restaurantId)) {
          bestCluster.restaurantIds.push(order.restaurantId);
        }
        if (order.isVeg) bestCluster.vegBagOrderIds.push(order.id);
        else bestCluster.nonVegBagOrderIds.push(order.id);

        bestCluster.centroidLat =
          (bestCluster.centroidLat * prevCount + order.restaurantLat) / (prevCount + 1);
        bestCluster.centroidLng =
          (bestCluster.centroidLng * prevCount + order.restaurantLng) / (prevCount + 1);
        bestCluster.minPrepTimeMin = Math.min(bestCluster.minPrepTimeMin, order.prepTimeMin);
        bestCluster.maxPrepTimeMin = Math.max(bestCluster.maxPrepTimeMin, order.prepTimeMin);
      } else {
        bucketClusters.push({
          id: `cluster-${clusterCounter++}`,
          campusId: order.campusId,
          slotTime: order.slotTime,
          orders: [order],
          restaurantIds: [order.restaurantId],
          vegBagOrderIds: order.isVeg ? [order.id] : [],
          nonVegBagOrderIds: order.isVeg ? [] : [order.id],
          centroidLat: order.restaurantLat,
          centroidLng: order.restaurantLng,
          minPrepTimeMin: order.prepTimeMin,
          maxPrepTimeMin: order.prepTimeMin,
        });
      }
    }

    allClusters.push(...bucketClusters);
  }

  return allClusters;
}
