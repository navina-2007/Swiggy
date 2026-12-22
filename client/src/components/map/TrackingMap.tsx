import L from 'leaflet';
import React, { useEffect } from 'react';
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import type { RouteComparison, RouteStop } from '@shared/types';
import { Fuel, Route as RouteIcon } from 'lucide-react';
import { Badge } from '@/components/ui/Primitives';

function createNumberedIcon(label: string, bg: string, highlight = false) {
  return L.divIcon({
    className: 'cp-map-pin',
    html: `<div style="
      width: ${highlight ? 34 : 28}px;
      height: ${highlight ? 34 : 28}px;
      border-radius: 9999px;
      background: ${bg};
      color: #fff;
      font-weight: 800;
      font-size: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 2.5px solid #fff;
      box-shadow: 0 4px 12px rgba(0,0,0,0.28);
    ">${label}</div>`,
    iconSize: [highlight ? 34 : 28, highlight ? 34 : 28],
    iconAnchor: [highlight ? 17 : 14, highlight ? 17 : 14],
  });
}

function createRiderIcon() {
  return L.divIcon({
    className: 'cp-rider-pin',
    html: `<div style="
      width: 38px;
      height: 38px;
      border-radius: 9999px;
      background: #1B1B1F;
      color: #fff;
      font-size: 19px;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 3px solid #FC8019;
      box-shadow: 0 6px 18px rgba(252,128,25,0.45);
    ">🛵</div>`,
    iconSize: [38, 38],
    iconAnchor: [19, 19],
  });
}

const FitBoundsHelper: React.FC<{ points: [number, number][] }> = ({ points }) => {
  const map = useMap();
  useEffect(() => {
    if (points.length >= 2) {
      map.fitBounds(points, { padding: [36, 36], maxZoom: 13 });
    } else if (points.length === 1) {
      map.setView(points[0], 12);
    }
  }, [map, points]);
  return null;
};

export const TrackingMap: React.FC<{
  stops: RouteStop[];
  polyline: [number, number][];
  alternativePolyline?: [number, number][];
  riderPosition: [number, number] | null;
  comparison?: RouteComparison | null;
  isPlannedRoute?: boolean;
  highlightOrderId?: string;
  fallbackCenter?: [number, number];
  heightClass?: string;
}> = ({
  stops,
  polyline,
  alternativePolyline = [],
  riderPosition,
  comparison,
  isPlannedRoute = false,
  highlightOrderId,
  fallbackCenter = [12.969, 80.08], // Chennai West corridor
  heightClass = 'h-72 sm:h-96',
}) => {
  const allPoints: [number, number][] = [
    ...polyline,
    ...alternativePolyline,
    ...stops.map((s) => [s.lat, s.lng] as [number, number]),
    ...(riderPosition ? [riderPosition] : []),
  ];

  const center = allPoints[0] || fallbackCenter;

  return (
    <div className="space-y-2.5">
      {/* Legend & Shortest-path savings chip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="orange" className="font-bold">
            <RouteIcon className="h-3.5 w-3.5" />
            Shortest path (Dijkstra){isPlannedRoute ? ' — Planned' : ' — Live'}
          </Badge>
          {alternativePolyline.length >= 2 && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
              <span className="inline-block w-5 h-0.5 bg-zinc-400 border-t border-dashed border-zinc-500" />
              Alternative longer route
            </span>
          )}
        </div>

        {comparison && comparison.kmSaved > 0 && (
          <Badge variant="success" className="font-bold">
            <Fuel className="h-3.5 w-3.5" />
            Optimised route saves {comparison.kmSaved} km, {comparison.minutesSaved} min, ₹{comparison.fuelSavedRupees} fuel
          </Badge>
        )}
      </div>

      <div className={`w-full rounded-2xl overflow-hidden border border-border ${heightClass}`}>
        <MapContainer center={center} zoom={11} scrollWheelZoom={false} className="w-full h-full">
          <TileLayer
            attribution="&copy; OpenStreetMap contributors"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <FitBoundsHelper points={allPoints} />

          {/* Faded alternative longer route */}
          {alternativePolyline.length >= 2 && (
            <Polyline
              positions={alternativePolyline}
              pathOptions={{ color: '#64748B', weight: 3.5, opacity: 0.45, dashArray: '8 8' }}
            />
          )}

          {/* Highlighted shortest path (dashed before pickup, solid live) */}
          {polyline.length >= 2 && (
            <Polyline
              positions={polyline}
              pathOptions={{
                color: '#FC8019',
                weight: 5,
                opacity: 0.92,
                dashArray: isPlannedRoute ? '10 8' : undefined,
              }}
            />
          )}

          {stops.map((stop) => {
            const isGate = stop.type === 'DROP';
            const isMyDrop = Boolean(highlightOrderId && isGate);
            const color = isGate ? '#1BA672' : '#FC8019';
            return (
              <Marker
                key={`${stop.type}-${stop.refId}-${stop.seq}`}
                position={[stop.lat, stop.lng]}
                icon={createNumberedIcon(isGate ? 'G' : String(stop.seq), color, isMyDrop || isGate)}
              >
                <Popup>
                  <div className="text-xs font-sans">
                    <p className="font-bold">
                      Stop #{stop.seq}: {stop.name}
                    </p>
                    <p className="text-gray-600">
                      {stop.type === 'PICKUP' ? 'Restaurant Pickup' : 'Campus Main Gate Drop'} • ETA ~{stop.etaMin}m
                    </p>
                  </div>
                </Popup>
              </Marker>
            );
          })}

          {riderPosition && !isPlannedRoute && (
            <Marker position={riderPosition} icon={createRiderIcon()} zIndexOffset={500}>
              <Popup>
                <div className="text-xs font-sans font-bold">Campus Pool Rider (Live on Shortest Path)</div>
              </Popup>
            </Marker>
          )}
        </MapContainer>
      </div>
    </div>
  );
};
