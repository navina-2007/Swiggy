import type { CampusRoadGraph, RoadGraphEdge, RoadGraphNode } from '../../../shared/types';

export interface DijkstraResult {
  found: boolean;
  path: string[];
  distanceKm: number;
  timeMin: number;
  coordinates: [number, number][];
}

interface AdjacencyEntry {
  to: string;
  distanceKm: number;
  timeMin: number;
  isAlternative?: boolean;
}

class MinHeap<T extends { priority: number; tieKey: string }> {
  private data: T[] = [];

  get size(): number {
    return this.data.length;
  }

  push(item: T): void {
    this.data.push(item);
    this.siftUp(this.data.length - 1);
  }

  pop(): T | undefined {
    if (this.data.length === 0) return undefined;
    const top = this.data[0];
    const last = this.data.pop()!;
    if (this.data.length > 0) {
      this.data[0] = last;
      this.siftDown(0);
    }
    return top;
  }

  private isLess(a: T, b: T): boolean {
    if (Math.abs(a.priority - b.priority) > 1e-9) {
      return a.priority < b.priority;
    }
    return a.tieKey.localeCompare(b.tieKey) < 0;
  }

  private siftUp(idx: number): void {
    let i = idx;
    while (i > 0) {
      const parent = Math.floor((i - 1) / 2);
      if (this.isLess(this.data[i], this.data[parent])) {
        [this.data[i], this.data[parent]] = [this.data[parent], this.data[i]];
        i = parent;
      } else {
        break;
      }
    }
  }

  private siftDown(idx: number): void {
    let i = idx;
    const n = this.data.length;
    while (true) {
      let smallest = i;
      const left = 2 * i + 1;
      const right = 2 * i + 2;
      if (left < n && this.isLess(this.data[left], this.data[smallest])) smallest = left;
      if (right < n && this.isLess(this.data[right], this.data[smallest])) smallest = right;
      if (smallest === i) break;
      [this.data[i], this.data[smallest]] = [this.data[smallest], this.data[i]];
      i = smallest;
    }
  }
}

function buildAdjacency(
  edges: RoadGraphEdge[],
  penalizedEdgeKey?: string,
  penaltyMultiplier = 2.6,
): Map<string, AdjacencyEntry[]> {
  const adj = new Map<string, AdjacencyEntry[]>();
  const add = (from: string, to: string, edge: RoadGraphEdge) => {
    const keyForward = `${from}->${to}`;
    const keyReverse = `${to}->${from}`;
    const penalized =
      penalizedEdgeKey !== undefined &&
      (keyForward === penalizedEdgeKey || keyReverse === penalizedEdgeKey);
    const mult = penalized ? penaltyMultiplier : 1;
    const list = adj.get(from) ?? [];
    list.push({
      to,
      distanceKm: edge.distanceKm * mult,
      timeMin: edge.timeMin * mult,
      isAlternative: edge.isAlternative,
    });
    adj.set(from, list);
  };
  for (const e of edges) {
    add(e.from, e.to, e);
    add(e.to, e.from, e);
  }
  return adj;
}

/**
 * Shortest-path Dijkstra on an undirected weighted road graph.
 * Uses a binary min-heap with deterministic lexicographic tie-breaking.
 *
 * Time Complexity: O((V + E) log V)
 * Space Complexity: O(V + E)
 */
export function dijkstraShortestPath(
  graph: CampusRoadGraph,
  startNodeId: string,
  endNodeId: string,
  options?: {
    weight?: 'distance' | 'time';
    penalizedEdgeKey?: string;
    penaltyMultiplier?: number;
  },
): DijkstraResult {
  const nodeMap = new Map<string, RoadGraphNode>();
  for (const n of graph.nodes) nodeMap.set(n.id, n);

  if (!nodeMap.has(startNodeId) || !nodeMap.has(endNodeId)) {
    return { found: false, path: [], distanceKm: Infinity, timeMin: Infinity, coordinates: [] };
  }

  if (startNodeId === endNodeId) {
    const node = nodeMap.get(startNodeId)!;
    return {
      found: true,
      path: [startNodeId],
      distanceKm: 0,
      timeMin: 0,
      coordinates: [[node.lat, node.lng]],
    };
  }

  const weightKey = options?.weight ?? 'distance';
  const adj = buildAdjacency(graph.edges, options?.penalizedEdgeKey, options?.penaltyMultiplier);

  // Also keep unpenalized edge metrics so reported distance/time reflect real road values
  const realEdgeMap = new Map<string, { distanceKm: number; timeMin: number }>();
  for (const e of graph.edges) {
    realEdgeMap.set(`${e.from}->${e.to}`, { distanceKm: e.distanceKm, timeMin: e.timeMin });
    realEdgeMap.set(`${e.to}->${e.from}`, { distanceKm: e.distanceKm, timeMin: e.timeMin });
  }

  const dist = new Map<string, number>();
  const prev = new Map<string, string | null>();
  const heap = new MinHeap<{ nodeId: string; priority: number; tieKey: string }>();

  for (const n of graph.nodes) {
    dist.set(n.id, Infinity);
    prev.set(n.id, null);
  }
  dist.set(startNodeId, 0);
  heap.push({ nodeId: startNodeId, priority: 0, tieKey: startNodeId });

  const visited = new Set<string>();

  while (heap.size > 0) {
    const cur = heap.pop()!;
    if (visited.has(cur.nodeId)) continue;
    visited.add(cur.nodeId);

    if (cur.nodeId === endNodeId) break;

    const neighbors = adj.get(cur.nodeId) ?? [];
    for (const edge of neighbors) {
      if (visited.has(edge.to)) continue;
      const edgeWeight = weightKey === 'time' ? edge.timeMin : edge.distanceKm;
      const candidateCost = cur.priority + edgeWeight;
      const known = dist.get(edge.to) ?? Infinity;
      const candidateTie = `${cur.tieKey}>${edge.to}`;
      if (
        candidateCost + 1e-9 < known ||
        (Math.abs(candidateCost - known) <= 1e-9 &&
          candidateTie.localeCompare(prev.get(edge.to) ? `${prev.get(edge.to)}>${edge.to}` : '') < 0)
      ) {
        dist.set(edge.to, candidateCost);
        prev.set(edge.to, cur.nodeId);
        heap.push({ nodeId: edge.to, priority: candidateCost, tieKey: candidateTie });
      }
    }
  }

  if (!visited.has(endNodeId) || !Number.isFinite(dist.get(endNodeId) ?? Infinity)) {
    return { found: false, path: [], distanceKm: Infinity, timeMin: Infinity, coordinates: [] };
  }

  const path: string[] = [];
  let cursor: string | null = endNodeId;
  while (cursor !== null) {
    path.unshift(cursor);
    cursor = prev.get(cursor) ?? null;
  }

  let realDistKm = 0;
  let realTimeMin = 0;
  const coordinates: [number, number][] = [];
  for (let i = 0; i < path.length; i++) {
    const node = nodeMap.get(path[i])!;
    coordinates.push([node.lat, node.lng]);
    if (i < path.length - 1) {
      const m = realEdgeMap.get(`${path[i]}->${path[i + 1]}`);
      if (m) {
        realDistKm += m.distanceKm;
        realTimeMin += m.timeMin;
      }
    }
  }

  return {
    found: true,
    path,
    distanceKm: Number(realDistKm.toFixed(2)),
    timeMin: Number(realTimeMin.toFixed(1)),
    coordinates,
  };
}

/**
 * Finds a feasible alternative (longer) route between two nodes by penalizing the middle edge
 * of the primary shortest path. Returns null if no distinct alternative path exists.
 */
export function findAlternativeRoute(
  graph: CampusRoadGraph,
  startNodeId: string,
  endNodeId: string,
  primaryPath: string[],
): DijkstraResult | null {
  if (primaryPath.length < 2) return null;

  // Try penalizing the main corridor edges (preferring middle segment first)
  const midIdx = Math.floor((primaryPath.length - 1) / 2);
  const candidateEdges: string[] = [];
  candidateEdges.push(`${primaryPath[midIdx]}->${primaryPath[midIdx + 1]}`);
  for (let i = 0; i < primaryPath.length - 1; i++) {
    if (i !== midIdx) candidateEdges.push(`${primaryPath[i]}->${primaryPath[i + 1]}`);
  }

  const primaryKey = primaryPath.join('>');
  for (const edgeKey of candidateEdges) {
    const alt = dijkstraShortestPath(graph, startNodeId, endNodeId, {
      penalizedEdgeKey: edgeKey,
      penaltyMultiplier: 5.0,
    });
    if (alt.found && alt.path.join('>') !== primaryKey) {
      return alt;
    }
  }
  return null;
}

/**
 * Finds the nearest road-graph node to a given lat/lng coordinate.
 */
export function findNearestGraphNode(
  graph: CampusRoadGraph,
  lat: number,
  lng: number,
  preferredType?: RoadGraphNode['type'],
): RoadGraphNode | null {
  if (graph.nodes.length === 0) return null;
  const pool = preferredType ? graph.nodes.filter((n) => n.type === preferredType) : graph.nodes;
  const candidates = pool.length > 0 ? pool : graph.nodes;
  let best = candidates[0];
  let bestD = Infinity;
  for (const n of candidates) {
    const d = Math.hypot(n.lat - lat, n.lng - lng);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}
