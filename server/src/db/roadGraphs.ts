import type { CampusRoadGraph, RoadGraphEdge, RoadGraphNode } from '../../../shared/types';

/**
 * Editable road graphs for each of the 5 fictional Chennai-region campuses.
 * Nodes = key restaurant clusters, road junctions, and the campus Main Gate.
 * Edges = bidirectional road segments with distance (km) and typical bike travel time (min).
 *
 * Each graph intentionally contains a primary shorter corridor AND a longer bypass/outer-ring
 * corridor so Dijkstra's shortest path is visibly compared against the longer alternative route.
 */
function buildCampusGraph(params: {
  campusId: string;
  gateName: string;
  gateLat: number;
  gateLng: number;
  hubRestaurants: Array<{ id: string; label: string; lat: number; lng: number }>;
  distanceScale: number;
}): CampusRoadGraph {
  const { campusId, gateName, gateLat, gateLng, hubRestaurants, distanceScale } = params;
  const gateNodeId = `gate-${campusId}`;
  const midLat = (12.995 + gateLat) / 2;
  const midLng = (80.195 + gateLng) / 2;

  const nodes: RoadGraphNode[] = [
    ...hubRestaurants.map((r) => ({
      id: r.id,
      label: r.label,
      type: 'RESTAURANT' as const,
      lat: r.lat,
      lng: r.lng,
    })),
    {
      id: `j-${campusId}-hub`,
      label: 'City Food Hub Junction',
      type: 'JUNCTION',
      lat: 12.996,
      lng: 80.198,
    },
    {
      id: `j-${campusId}-express`,
      label: 'NH Express Junction',
      type: 'JUNCTION',
      lat: Number((midLat + 0.006).toFixed(5)),
      lng: Number((midLng + 0.004).toFixed(5)),
    },
    {
      id: `j-${campusId}-bypass`,
      label: 'Outer Ring Bypass',
      type: 'JUNCTION',
      lat: Number((midLat - 0.028).toFixed(5)),
      lng: Number((midLng + 0.032).toFixed(5)),
    },
    {
      id: `j-${campusId}-alt2`,
      label: 'Lake Road Detour',
      type: 'JUNCTION',
      lat: Number((gateLat + 0.018).toFixed(5)),
      lng: Number((gateLng + 0.024).toFixed(5)),
    },
    {
      id: `j-${campusId}-approach`,
      label: 'Campus Approach Circle',
      type: 'JUNCTION',
      lat: Number((gateLat + 0.006).toFixed(5)),
      lng: Number((gateLng + 0.007).toFixed(5)),
    },
    {
      id: gateNodeId,
      label: gateName,
      type: 'GATE',
      lat: gateLat,
      lng: gateLng,
    },
  ];

  const s = (km: number) => Number((km * distanceScale).toFixed(2));
  const t = (km: number, slow = false) =>
    Number((((km * distanceScale) / (slow ? 22 : 30)) * 60).toFixed(1));

  const edges: RoadGraphEdge[] = [
    // Connect restaurants tightly inside the city food hub
    ...hubRestaurants.map((r, idx) => ({
      from: r.id,
      to: `j-${campusId}-hub`,
      distanceKm: Number((0.6 + (idx % 4) * 0.35).toFixed(2)),
      timeMin: Number((1.8 + (idx % 4) * 0.9).toFixed(1)),
    })),
    // Inter-restaurant links for multi-pickup tours
    ...hubRestaurants.slice(0, -1).map((r, idx) => ({
      from: r.id,
      to: hubRestaurants[idx + 1].id,
      distanceKm: Number((0.8 + (idx % 3) * 0.3).toFixed(2)),
      timeMin: Number((2.2 + (idx % 3) * 0.8).toFixed(1)),
    })),
    // Primary shortest corridor: Hub -> NH Express -> Approach -> Main Gate
    { from: `j-${campusId}-hub`, to: `j-${campusId}-express`, distanceKm: s(8.2), timeMin: t(8.2) },
    { from: `j-${campusId}-express`, to: `j-${campusId}-approach`, distanceKm: s(7.6), timeMin: t(7.6) },
    { from: `j-${campusId}-approach`, to: gateNodeId, distanceKm: s(1.4), timeMin: t(1.4) },

    // Alternative longer corridor: Hub -> Outer Ring Bypass -> Lake Road Detour -> Main Gate
    {
      from: `j-${campusId}-hub`,
      to: `j-${campusId}-bypass`,
      distanceKm: s(11.4),
      timeMin: t(11.4, true),
      isAlternative: true,
    },
    {
      from: `j-${campusId}-bypass`,
      to: `j-${campusId}-alt2`,
      distanceKm: s(9.8),
      timeMin: t(9.8, true),
      isAlternative: true,
    },
    {
      from: `j-${campusId}-alt2`,
      to: gateNodeId,
      distanceKm: s(3.9),
      timeMin: t(3.9, true),
      isAlternative: true,
    },

    // Cross-links for realistic routing choices
    { from: `j-${campusId}-express`, to: `j-${campusId}-alt2`, distanceKm: s(8.8), timeMin: t(8.8, true) },
    { from: `j-${campusId}-bypass`, to: `j-${campusId}-approach`, distanceKm: s(9.5), timeMin: t(9.5, true) },
  ];

  return { campusId, gateNodeId, nodes, edges };
}

export function buildAllCampusRoadGraphs(
  campuses: Array<{ id: string; mainGateName: string; lat: number; lng: number; distanceKm: number }>,
  restaurants: Array<{ id: string; name: string; lat: number; lng: number; citySet: string }>,
): CampusRoadGraph[] {
  const chennaiRestaurants = restaurants
    .filter((r) => r.citySet === 'chennai')
    .map((r) => ({ id: r.id, label: r.name, lat: r.lat, lng: r.lng }));

  return campuses.map((c) =>
    buildCampusGraph({
      campusId: c.id,
      gateName: c.mainGateName,
      gateLat: c.lat,
      gateLng: c.lng,
      hubRestaurants: chennaiRestaurants,
      distanceScale: Number((c.distanceKm / 17.5).toFixed(2)),
    }),
  );
}
