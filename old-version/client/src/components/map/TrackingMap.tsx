import L from 'leaflet';
import React, { useEffect } from 'react';
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import type { RouteStop } from '@shared/types';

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
      map.fitBounds(points, { padding: [36, 36], maxZoom: 14 });
    } else if (points.length === 1) {
      map.setView(points[0], 13);
    }
  }, [map, points]);
  return null;
};

export const TrackingMap: React.FC<{
  stops: RouteStop[];
  polyline: [number, number][];
  riderPosition: [number, number] | null;
  highlightOrderId?: string;
  fallbackCenter?: [number, number];
  heightClass?: string;
}> = ({
  stops,
  polyline,
  riderPosition,
  highlightOrderId,
  fallbackCenter = [18.525, 73.745],
  heightClass = 'h-72 sm:h-96',
}) => {
  const allPoints: [number, number][] = [
    ...polyline,
    ...stops.map((s) => [s.lat, s.lng] as [number, number]),
    ...(riderPosition ? [riderPosition] : []),
  ];

  const center = allPoints[0] || fallbackCenter;

  return (
    <div className={`w-full rounded-2xl overflow-hidden border border-border ${heightClass}`}>
      <MapContainer center={center} zoom={12} scrollWheelZoom={false} className="w-full h-full">
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBoundsHelper points={allPoints} />

        {polyline.length >= 2 && (
          <Polyline positions={polyline} pathOptions={{ color: '#FC8019', weight: 4.5, opacity: 0.85 }} />
        )}

        {stops.map((stop) => {
          const isMyDrop = Boolean(
            highlightOrderId && stop.type === 'DROP' && stop.orderIds.includes(highlightOrderId),
          );
          const color = isMyDrop ? '#1BA672' : stop.type === 'PICKUP' ? '#FC8019' : '#3B82F6';
          return (
            <Marker
              key={`${stop.type}-${stop.refId}-${stop.seq}`}
              position={[stop.lat, stop.lng]}
              icon={createNumberedIcon(String(stop.seq), color, isMyDrop)}
            >
              <Popup>
                <div className="text-xs font-sans">
                  <p className="font-bold">
                    Stop #{stop.seq}: {stop.name}
                  </p>
                  <p className="text-gray-600">
                    {stop.type === 'PICKUP' ? 'Restaurant Pickup' : isMyDrop ? 'Your Drop Point' : 'Campus Drop'} • ETA ~{stop.etaMin}m
                  </p>
                </div>
              </Popup>
            </Marker>
          );
        })}

        {riderPosition && (
          <Marker position={riderPosition} icon={createRiderIcon()} zIndexOffset={500}>
            <Popup>
              <div className="text-xs font-sans font-bold">Campus Pool Rider (Live)</div>
            </Popup>
          </Marker>
        )}
      </MapContainer>
    </div>
  );
};

export const ClusterOverviewMap: React.FC<{
  clusters: Array<{
    id: string;
    color: string;
    orderCount: number;
    stops: RouteStop[];
    polyline: [number, number][];
    distanceKm: number;
  }>;
  campusCenter: [number, number];
  heightClass?: string;
}> = ({ clusters, campusCenter, heightClass = 'h-80 sm:h-[420px]' }) => {
  const allPoints: [number, number][] = [campusCenter];
  for (const c of clusters) {
    for (const pt of c.polyline) allPoints.push(pt);
    for (const s of c.stops) allPoints.push([s.lat, s.lng]);
  }

  return (
    <div className={`w-full rounded-2xl overflow-hidden border border-border ${heightClass}`}>
      <MapContainer center={campusCenter} zoom={12} scrollWheelZoom={false} className="w-full h-full">
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBoundsHelper points={allPoints} />

        {clusters.map((c) => (
          <React.Fragment key={c.id}>
            {c.polyline.length >= 2 && (
              <Polyline positions={c.polyline} pathOptions={{ color: c.color, weight: 4, opacity: 0.88 }} />
            )}
            {c.stops.map((stop) => (
              <Marker
                key={`${c.id}-${stop.seq}-${stop.refId}`}
                position={[stop.lat, stop.lng]}
                icon={createNumberedIcon(stop.type === 'PICKUP' ? `P${stop.seq}` : `D`, c.color)}
              >
                <Popup>
                  <div className="text-xs font-sans">
                    <p className="font-bold">{stop.name}</p>
                    <p>
                      {c.id} ({c.orderCount} orders • {c.distanceKm} km)
                    </p>
                  </div>
                </Popup>
              </Marker>
            ))}
          </React.Fragment>
        ))}
      </MapContainer>
    </div>
  );
};
