import { ALGO_CONSTANTS } from '../../../shared/constants';
import type { RouteStop } from '../../../shared/types';
import { haversineKm } from './clustering';

export interface RouteOrderInput {
  orderId: string;
  restaurantId: string;
  restaurantName: string;
  restaurantLat: number;
  restaurantLng: number;
  prepTimeMin: number;
  dropPointId: string;
  dropPointName: string;
  dropLat: number;
  dropLng: number;
}

export interface OptimisedRouteResult {
  stops: RouteStop[];
  polyline: [number, number][];
  distanceKm: number;
  nnDistanceKm: number;
  baselineSoloDistanceKm: number;
  etaMinutes: Record<string, number>;
  totalDurationMin: number;
  twoOptImprovements: number;
}

interface InternalNode {
  key: string;
  type: 'PICKUP' | 'DROP';
  refId: string;
  name: string;
  lat: number;
  lng: number;
  orderIds: string[];
  requiredPickupKeys: string[];
}

/**
 * Checks whether a sequence of stops satisfies pickup-before-drop precedence
 * for every order (every drop's required pickup stops appear earlier in the tour).
 * Time Complexity: O(S) where S is number of stops.
 */
export function hasValidPrecedence(nodes: InternalNode[]): boolean {
  const indexByKey = new Map<string, number>();
  for (let i = 0; i < nodes.length; i++) {
    indexByKey.set(nodes[i].key, i);
  }
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (node.type === 'DROP') {
      for (const reqKey of node.requiredPickupKeys) {
        const pickupIdx = indexByKey.get(reqKey);
        if (pickupIdx === undefined || pickupIdx > i) {
          return false;
        }
      }
    }
  }
  return true;
}

function tourDistanceKm(nodes: InternalNode[], startLat?: number, startLng?: number): number {
  if (nodes.length === 0) return 0;
  let dist = 0;
  if (startLat !== undefined && startLng !== undefined) {
    dist += haversineKm(startLat, startLng, nodes[0].lat, nodes[0].lng);
  }
  for (let i = 0; i < nodes.length - 1; i++) {
    dist += haversineKm(nodes[i].lat, nodes[i].lng, nodes[i + 1].lat, nodes[i + 1].lng);
  }
  return dist;
}

/**
 * Multi-pickup, multi-drop route optimiser using Precedence-Constrained Nearest-Neighbour + 2-Opt.
 *
 * Phase 1 (Nearest-Neighbour): Starts from rider position (or centroid of pickups),
 * repeatedly picks the closest unvisited stop whose pickup precedence is satisfied.
 * Time Complexity: O(S^2) where S = |pickups| + |drops| (typically <= 6 stops per batch).
 *
 * Phase 2 (2-Opt Local Search): Iteratively reverses sub-paths [i..j] whenever it shortens
 * total tour distance while preserving pickup-before-drop precedence.
 * Time Complexity: O(I * S^2) where I is convergence iterations (bounded for S <= 20).
 *
 * Baseline comparison computes individual round trips: 2 * Haversine(restaurant, drop) per order.
 */
export function optimiseRoute(
  orders: RouteOrderInput[],
  startCoord?: { lat: number; lng: number },
): OptimisedRouteResult {
  if (orders.length === 0) {
    return {
      stops: [],
      polyline: [],
      distanceKm: 0,
      nnDistanceKm: 0,
      baselineSoloDistanceKm: 0,
      etaMinutes: {},
      totalDurationMin: 0,
      twoOptImprovements: 0,
    };
  }

  // Deduplicate pickup nodes and drop nodes
  const pickupMap = new Map<string, InternalNode>();
  const dropMap = new Map<string, InternalNode>();
  let baselineSoloDistanceKm = 0;
  let maxPrep = 0;

  for (const order of orders) {
    maxPrep = Math.max(maxPrep, order.prepTimeMin);
    baselineSoloDistanceKm += 2 * haversineKm(order.restaurantLat, order.restaurantLng, order.dropLat, order.dropLng);

    const pKey = `P:${order.restaurantId}`;
    let pNode = pickupMap.get(pKey);
    if (!pNode) {
      pNode = {
        key: pKey,
        type: 'PICKUP',
        refId: order.restaurantId,
        name: order.restaurantName,
        lat: order.restaurantLat,
        lng: order.restaurantLng,
        orderIds: [],
        requiredPickupKeys: [],
      };
      pickupMap.set(pKey, pNode);
    }
    pNode.orderIds.push(order.orderId);

    const dKey = `D:${order.dropPointId}`;
    let dNode = dropMap.get(dKey);
    if (!dNode) {
      dNode = {
        key: dKey,
        type: 'DROP',
        refId: order.dropPointId,
        name: order.dropPointName,
        lat: order.dropLat,
        lng: order.dropLng,
        orderIds: [],
        requiredPickupKeys: [],
      };
      dropMap.set(dKey, dNode);
    }
    dNode.orderIds.push(order.orderId);
    if (!dNode.requiredPickupKeys.includes(pKey)) {
      dNode.requiredPickupKeys.push(pKey);
    }
  }

  const allNodes = [...pickupMap.values(), ...dropMap.values()];
  const originLat = startCoord?.lat ?? allNodes[0].lat;
  const originLng = startCoord?.lng ?? allNodes[0].lng;

  // Phase 1: Precedence-constrained Nearest-Neighbour
  const visited = new Set<string>();
  const tour: InternalNode[] = [];
  let curLat = originLat;
  let curLng = originLng;

  while (tour.length < allNodes.length) {
    let bestNode: InternalNode | null = null;
    let bestDist = Infinity;

    for (const candidate of allNodes) {
      if (visited.has(candidate.key)) continue;
      const prereqsMet = candidate.requiredPickupKeys.every((pk) => visited.has(pk));
      if (!prereqsMet) continue;

      const d = haversineKm(curLat, curLng, candidate.lat, candidate.lng);
      if (d < bestDist) {
        bestDist = d;
        bestNode = candidate;
      }
    }

    if (!bestNode) break;
    visited.add(bestNode.key);
    tour.push(bestNode);
    curLat = bestNode.lat;
    curLng = bestNode.lng;
  }

  const nnDistanceKm = Number(tourDistanceKm(tour, startCoord?.lat, startCoord?.lng).toFixed(2));

  // Phase 2: Precedence-preserving 2-Opt
  let improved = true;
  let twoOptImprovements = 0;
  let iterations = 0;
  const MAX_ITERATIONS = 50;

  while (improved && iterations < MAX_ITERATIONS) {
    improved = false;
    iterations++;
    const currentDist = tourDistanceKm(tour, startCoord?.lat, startCoord?.lng);

    for (let i = 0; i < tour.length - 1; i++) {
      for (let j = i + 1; j < tour.length; j++) {
        const candidateTour = [
          ...tour.slice(0, i),
          ...tour.slice(i, j + 1).reverse(),
          ...tour.slice(j + 1),
        ];

        if (!hasValidPrecedence(candidateTour)) continue;

        const candidateDist = tourDistanceKm(candidateTour, startCoord?.lat, startCoord?.lng);
        if (candidateDist + 1e-6 < currentDist) {
          tour.splice(0, tour.length, ...candidateTour);
          improved = true;
          twoOptImprovements++;
          break;
        }
      }
      if (improved) break;
    }
  }

  // Build ordered RouteStops, polyline (with smooth mid-way road jitter curve), and per-stop ETAs
  const stops: RouteStop[] = [];
  const polyline: [number, number][] = [];
  const etaMinutes: Record<string, number> = {};

  if (startCoord) {
    polyline.push([startCoord.lat, startCoord.lng]);
  }

  let cumulativeKm = 0;
  let cumulativeMin = Math.max(8, Math.round(maxPrep * 0.6)); // initial kitchen prep overlap
  let prevLat = startCoord?.lat ?? tour[0].lat;
  let prevLng = startCoord?.lng ?? tour[0].lng;

  for (let i = 0; i < tour.length; i++) {
    const node = tour[i];
    const legKm = i === 0 && !startCoord ? 0 : haversineKm(prevLat, prevLng, node.lat, node.lng);
    cumulativeKm += legKm;
    const travelMin = (legKm / ALGO_CONSTANTS.AVG_SPEED_KMPH) * 60;
    const stopServiceMin = node.type === 'PICKUP' ? 3 : 2;
    cumulativeMin += travelMin + stopServiceMin;

    const eta = Math.max(1, Math.round(cumulativeMin));
    stops.push({
      seq: i + 1,
      type: node.type,
      refId: node.refId,
      name: node.name,
      lat: node.lat,
      lng: node.lng,
      etaMin: eta,
      orderIds: node.orderIds,
    });

    if (node.type === 'DROP') {
      for (const oid of node.orderIds) {
        etaMinutes[oid] = eta;
      }
    }

    // Add an intermediate waypoint for smoother map polyline interpolation
    if (polyline.length > 0) {
      const [lastLat, lastLng] = polyline[polyline.length - 1];
      if (Math.abs(lastLat - node.lat) > 0.0001 || Math.abs(lastLng - node.lng) > 0.0001) {
        const midLat = (lastLat + node.lat) / 2 + 0.0012 * ((i % 2 === 0 ? 1 : -1));
        const midLng = (lastLng + node.lng) / 2 + 0.0012 * ((i % 2 === 0 ? -1 : 1));
        polyline.push([Number(midLat.toFixed(6)), Number(midLng.toFixed(6))]);
      }
    }
    polyline.push([node.lat, node.lng]);

    prevLat = node.lat;
    prevLng = node.lng;
  }

  const finalDistanceKm = Number(cumulativeKm.toFixed(2));
  const totalDurationMin = stops.length > 0 ? stops[stops.length - 1].etaMin : 0;

  return {
    stops,
    polyline,
    distanceKm: finalDistanceKm,
    nnDistanceKm,
    baselineSoloDistanceKm: Number(baselineSoloDistanceKm.toFixed(2)),
    etaMinutes,
    totalDurationMin,
    twoOptImprovements,
  };
}
