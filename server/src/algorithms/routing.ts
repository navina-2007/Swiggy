import { ALGO_CONSTANTS } from '../../../shared/constants';
import type { CampusRoadGraph, RouteComparison, RouteStop } from '../../../shared/types';
import { haversineKm } from './clustering';
import { dijkstraShortestPath, findAlternativeRoute, findNearestGraphNode } from './dijkstra';

export interface RouteOrderInput {
  orderId: string;
  orderLabel?: string;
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
  alternativePolyline: [number, number][];
  distanceKm: number;
  nnDistanceKm: number;
  baselineSoloDistanceKm: number;
  etaMinutes: Record<string, number>;
  totalDurationMin: number;
  twoOptImprovements: number;
  comparison: RouteComparison;
}

interface InternalNode {
  key: string;
  type: 'PICKUP' | 'DROP';
  refId: string;
  graphNodeId?: string;
  name: string;
  lat: number;
  lng: number;
  orderIds: string[];
  orderLabels: string[];
  requiredPickupKeys: string[];
}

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

function getLegDistanceKm(
  a: { lat: number; lng: number; graphNodeId?: string },
  b: { lat: number; lng: number; graphNodeId?: string },
  graph?: CampusRoadGraph | null,
): number {
  if (graph && a.graphNodeId && b.graphNodeId) {
    const sp = dijkstraShortestPath(graph, a.graphNodeId, b.graphNodeId);
    if (sp.found) return sp.distanceKm;
  }
  return haversineKm(a.lat, a.lng, b.lat, b.lng) * 1.25; // road factor fallback
}

function tourDistanceKm(
  nodes: InternalNode[],
  graph?: CampusRoadGraph | null,
  startCoord?: { lat: number; lng: number; graphNodeId?: string },
): number {
  if (nodes.length === 0) return 0;
  let dist = 0;
  if (startCoord) {
    dist += getLegDistanceKm(startCoord, nodes[0], graph);
  }
  for (let i = 0; i < nodes.length - 1; i++) {
    dist += getLegDistanceKm(nodes[i], nodes[i + 1], graph);
  }
  return dist;
}

export function computeRouteComparison(params: {
  optimisedDistanceKm: number;
  optimisedDurationMin: number;
  naiveSoloDistanceKm: number;
  alternativeDistanceKm?: number;
}): RouteComparison {
  const safeNaive = Math.max(params.optimisedDistanceKm, params.naiveSoloDistanceKm);
  const kmSaved = Number(Math.max(0, safeNaive - params.optimisedDistanceKm).toFixed(2));
  const avgSpeed = ALGO_CONSTANTS.AVG_SPEED_KMPH;
  const naiveDurationMin = (safeNaive / avgSpeed) * 60;
  const minutesSaved = Math.max(0, Math.round(naiveDurationMin - params.optimisedDurationMin));
  const fuelSavedLitres = Number((kmSaved / ALGO_CONSTANTS.BIKE_KM_PER_LITRE).toFixed(2));
  const fuelSavedRupees = Math.round(fuelSavedLitres * ALGO_CONSTANTS.PETROL_PRICE_PER_LITRE);

  return {
    algorithm: 'dijkstra',
    optimisedDistanceKm: Number(params.optimisedDistanceKm.toFixed(2)),
    alternativeDistanceKm: Number(
      (params.alternativeDistanceKm ?? params.optimisedDistanceKm * 1.22).toFixed(2),
    ),
    naiveSoloDistanceKm: Number(safeNaive.toFixed(2)),
    kmSaved,
    minutesSaved,
    fuelSavedLitres,
    fuelSavedRupees,
    optimisedDurationMin: Math.round(params.optimisedDurationMin),
    petrolPricePerLitre: ALGO_CONSTANTS.PETROL_PRICE_PER_LITRE,
    bikeKmPerLitre: ALGO_CONSTANTS.BIKE_KM_PER_LITRE,
  };
}

/**
 * Multi-pickup, single-campus-gate route optimiser combining:
 * 1. Dijkstra shortest paths on the campus road graph (O((V+E) log V) per leg)
 * 2. Precedence-constrained Nearest-Neighbour + 2-Opt across pickups (O(S^2))
 * 3. Naive solo round-trip comparison for km, time, and fuel savings
 */
export function optimiseRoute(
  orders: RouteOrderInput[],
  startCoord?: { lat: number; lng: number },
  graph?: CampusRoadGraph | null,
): OptimisedRouteResult {
  if (orders.length === 0) {
    return {
      stops: [],
      polyline: [],
      alternativePolyline: [],
      distanceKm: 0,
      nnDistanceKm: 0,
      baselineSoloDistanceKm: 0,
      etaMinutes: {},
      totalDurationMin: 0,
      twoOptImprovements: 0,
      comparison: computeRouteComparison({
        optimisedDistanceKm: 0,
        optimisedDurationMin: 0,
        naiveSoloDistanceKm: 0,
      }),
    };
  }

  const pickupMap = new Map<string, InternalNode>();
  const dropMap = new Map<string, InternalNode>();
  let baselineSoloDistanceKm = 0;
  let maxPrep = 0;

  for (let idx = 0; idx < orders.length; idx++) {
    const order = orders[idx];
    maxPrep = Math.max(maxPrep, order.prepTimeMin);

    const restNode = graph
      ? graph.nodes.find((n) => n.id === order.restaurantId) ??
        findNearestGraphNode(graph, order.restaurantLat, order.restaurantLng, 'RESTAURANT')
      : null;
    const gateNode = graph
      ? graph.nodes.find((n) => n.id === graph.gateNodeId) ??
        findNearestGraphNode(graph, order.dropLat, order.dropLng, 'GATE')
      : null;

    if (graph && restNode && gateNode) {
      const sp = dijkstraShortestPath(graph, restNode.id, gateNode.id);
      const oneWay = sp.found
        ? sp.distanceKm
        : haversineKm(order.restaurantLat, order.restaurantLng, order.dropLat, order.dropLng) * 1.25;
      baselineSoloDistanceKm += 2 * oneWay;
    } else {
      baselineSoloDistanceKm +=
        2 * haversineKm(order.restaurantLat, order.restaurantLng, order.dropLat, order.dropLng);
    }

    const pKey = `P:${order.restaurantId}`;
    let pNode = pickupMap.get(pKey);
    if (!pNode) {
      pNode = {
        key: pKey,
        type: 'PICKUP',
        refId: order.restaurantId,
        graphNodeId: restNode?.id,
        name: order.restaurantName,
        lat: order.restaurantLat,
        lng: order.restaurantLng,
        orderIds: [],
        orderLabels: [],
        requiredPickupKeys: [],
      };
      pickupMap.set(pKey, pNode);
    }
    pNode.orderIds.push(order.orderId);
    pNode.orderLabels.push(order.orderLabel || `Order #${idx + 1}`);

    const dKey = `D:${order.dropPointId}`;
    let dNode = dropMap.get(dKey);
    if (!dNode) {
      dNode = {
        key: dKey,
        type: 'DROP',
        refId: order.dropPointId,
        graphNodeId: gateNode?.id,
        name: order.dropPointName,
        lat: order.dropLat,
        lng: order.dropLng,
        orderIds: [],
        orderLabels: [],
        requiredPickupKeys: [],
      };
      dropMap.set(dKey, dNode);
    }
    dNode.orderIds.push(order.orderId);
    dNode.orderLabels.push(order.orderLabel || `Order #${idx + 1}`);
    if (!dNode.requiredPickupKeys.includes(pKey)) {
      dNode.requiredPickupKeys.push(pKey);
    }
  }

  const allNodes = [...pickupMap.values(), ...dropMap.values()];
  const startGraphNode =
    startCoord && graph ? findNearestGraphNode(graph, startCoord.lat, startCoord.lng) : null;
  const startWithNode = startCoord
    ? { lat: startCoord.lat, lng: startCoord.lng, graphNodeId: startGraphNode?.id }
    : undefined;

  const originLat = startCoord?.lat ?? allNodes[0].lat;
  const originLng = startCoord?.lng ?? allNodes[0].lng;
  const originGraphNodeId = startWithNode?.graphNodeId ?? allNodes[0].graphNodeId;

  // Phase 1: Precedence-constrained Nearest-Neighbour using Dijkstra leg distances
  const visited = new Set<string>();
  const tour: InternalNode[] = [];
  let cur: { lat: number; lng: number; graphNodeId?: string } = {
    lat: originLat,
    lng: originLng,
    graphNodeId: originGraphNodeId,
  };

  while (tour.length < allNodes.length) {
    let bestNode: InternalNode | null = null;
    let bestDist = Infinity;

    for (const candidate of allNodes) {
      if (visited.has(candidate.key)) continue;
      const prereqsMet = candidate.requiredPickupKeys.every((pk) => visited.has(pk));
      if (!prereqsMet) continue;

      const d = getLegDistanceKm(cur, candidate, graph);
      if (d < bestDist) {
        bestDist = d;
        bestNode = candidate;
      }
    }

    if (!bestNode) break;
    visited.add(bestNode.key);
    tour.push(bestNode);
    cur = bestNode;
  }

  const nnDistanceKm = Number(tourDistanceKm(tour, graph, startWithNode).toFixed(2));

  // Phase 2: Precedence-preserving 2-Opt refinement (keeping final Main Gate drop at end)
  let improved = true;
  let twoOptImprovements = 0;
  let iterations = 0;
  const MAX_ITERATIONS = 50;

  while (improved && iterations < MAX_ITERATIONS) {
    improved = false;
    iterations++;
    const currentDist = tourDistanceKm(tour, graph, startWithNode);

    for (let i = 0; i < tour.length - 1; i++) {
      for (let j = i + 1; j < tour.length; j++) {
        const candidateTour = [
          ...tour.slice(0, i),
          ...tour.slice(i, j + 1).reverse(),
          ...tour.slice(j + 1),
        ];

        if (!hasValidPrecedence(candidateTour)) continue;

        const candidateDist = tourDistanceKm(candidateTour, graph, startWithNode);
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

  // Build ordered RouteStops, Dijkstra road polyline, and faded alternative polyline
  const stops: RouteStop[] = [];
  const polyline: [number, number][] = [];
  const alternativePolyline: [number, number][] = [];
  const etaMinutes: Record<string, number> = {};

  if (startCoord) {
    polyline.push([startCoord.lat, startCoord.lng]);
  }

  let cumulativeKm = 0;
  let alternativeTotalKm = 0;
  let cumulativeMin = Math.max(8, Math.round(maxPrep * 0.6));
  let prev: { lat: number; lng: number; graphNodeId?: string } = startWithNode ?? {
    lat: tour[0].lat,
    lng: tour[0].lng,
    graphNodeId: tour[0].graphNodeId,
  };

  for (let i = 0; i < tour.length; i++) {
    const node = tour[i];
    let legKm = 0;
    let legTimeMin = 0;

    if (i > 0 || startWithNode) {
      if (graph && prev.graphNodeId && node.graphNodeId && prev.graphNodeId !== node.graphNodeId) {
        const sp = dijkstraShortestPath(graph, prev.graphNodeId, node.graphNodeId);
        if (sp.found) {
          legKm = sp.distanceKm;
          legTimeMin = sp.timeMin;
          for (const pt of sp.coordinates) {
            const last = polyline[polyline.length - 1];
            if (!last || Math.abs(last[0] - pt[0]) > 1e-6 || Math.abs(last[1] - pt[1]) > 1e-6) {
              polyline.push(pt);
            }
          }

          // Compute alternative longer path for the final campus approach leg (or any multi-hop leg)
          if (node.type === 'DROP' || sp.path.length >= 3) {
            const alt = findAlternativeRoute(graph, prev.graphNodeId, node.graphNodeId, sp.path);
            if (alt && alt.found) {
              alternativeTotalKm += alt.distanceKm;
              for (const pt of alt.coordinates) {
                const last = alternativePolyline[alternativePolyline.length - 1];
                if (!last || Math.abs(last[0] - pt[0]) > 1e-6 || Math.abs(last[1] - pt[1]) > 1e-6) {
                  alternativePolyline.push(pt);
                }
              }
            } else {
              alternativeTotalKm += sp.distanceKm;
            }
          } else {
            alternativeTotalKm += sp.distanceKm;
          }
        } else {
          legKm = haversineKm(prev.lat, prev.lng, node.lat, node.lng) * 1.25;
          legTimeMin = (legKm / ALGO_CONSTANTS.AVG_SPEED_KMPH) * 60;
          alternativeTotalKm += legKm * 1.2;
          polyline.push([node.lat, node.lng]);
        }
      } else {
        legKm = haversineKm(prev.lat, prev.lng, node.lat, node.lng);
        legTimeMin = (legKm / ALGO_CONSTANTS.AVG_SPEED_KMPH) * 60;
        alternativeTotalKm += legKm * 1.2;
        if (polyline.length > 0) {
          const [lastLat, lastLng] = polyline[polyline.length - 1];
          if (Math.abs(lastLat - node.lat) > 0.0001 || Math.abs(lastLng - node.lng) > 0.0001) {
            const midLat = (lastLat + node.lat) / 2 + 0.003 * (i % 2 === 0 ? 1 : -1);
            const midLng = (lastLng + node.lng) / 2 + 0.003 * (i % 2 === 0 ? -1 : 1);
            polyline.push([Number(midLat.toFixed(6)), Number(midLng.toFixed(6))]);
            if (node.type === 'DROP') {
              alternativePolyline.push(
                [lastLat, lastLng],
                [Number((midLat + 0.014).toFixed(6)), Number((midLng - 0.012).toFixed(6))],
                [node.lat, node.lng],
              );
            }
          }
        }
        polyline.push([node.lat, node.lng]);
      }
    } else {
      polyline.push([node.lat, node.lng]);
    }

    cumulativeKm += legKm;
    const stopServiceMin = node.type === 'PICKUP' ? 3 : 2;
    cumulativeMin += legTimeMin + stopServiceMin;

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
      orderLabels: node.orderLabels,
    });

    if (node.type === 'DROP') {
      for (const oid of node.orderIds) {
        etaMinutes[oid] = eta;
      }
    }

    prev = node;
  }

  // Fallback alternative polyline if graph didn't produce one
  if (alternativePolyline.length < 2 && polyline.length >= 2) {
    const first = polyline[0];
    const last = polyline[polyline.length - 1];
    const midLat = (first[0] + last[0]) / 2 + 0.022;
    const midLng = (first[1] + last[1]) / 2 - 0.018;
    alternativePolyline.push(first, [Number(midLat.toFixed(6)), Number(midLng.toFixed(6))], last);
    alternativeTotalKm = Math.max(alternativeTotalKm, cumulativeKm * 1.24);
  }

  const finalDistanceKm = Number(cumulativeKm.toFixed(2));
  const totalDurationMin = stops.length > 0 ? stops[stops.length - 1].etaMin : 0;

  const comparison = computeRouteComparison({
    optimisedDistanceKm: finalDistanceKm,
    optimisedDurationMin: totalDurationMin,
    naiveSoloDistanceKm: baselineSoloDistanceKm,
    alternativeDistanceKm: Math.max(alternativeTotalKm, finalDistanceKm * 1.15),
  });

  return {
    stops,
    polyline,
    alternativePolyline,
    distanceKm: finalDistanceKm,
    nnDistanceKm,
    baselineSoloDistanceKm: Number(baselineSoloDistanceKm.toFixed(2)),
    etaMinutes,
    totalDurationMin,
    twoOptImprovements,
    comparison,
  };
}
