import { useQuery } from '@tanstack/react-query';
import { Bike, Fuel, MapPin, Navigation, Route, TrendingUp } from 'lucide-react';
import React from 'react';
import type { RiderTripSummary } from '@shared/types';
import { PageTransition } from '@/components/motion/MotionPrimitives';
import { Badge, Card, Skeleton } from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/api';
import { formatINR } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';

export const RiderPanelPage: React.FC = () => {
  const { campus } = useAppStore();

  const { data, isLoading } = useQuery({
    queryKey: ['rider-trips', campus?.id],
    queryFn: () =>
      apiFetch<{ trips: RiderTripSummary[] }>(`/api/rider/trips?campus=${campus?.id || ''}`),
    refetchInterval: 8000,
  });

  const trips = data?.trips || [];

  return (
    <PageTransition className="space-y-6 pb-10">
      <div className="hero-gradient rounded-2xl border border-primary/20 p-5 sm:p-6">
        <p className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
          <Bike className="h-3.5 w-3.5" /> Delivery Partner View
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold mt-1">
          Rider Trip &amp; Earnings Panel
        </h1>
        <p className="text-xs text-muted-foreground mt-1 max-w-2xl">
          Grouping orders from the same college and slot into one trip means riders earn dramatically more per km with fewer wasted round trips to remote campuses.
        </p>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      ) : trips.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          No trips scheduled for your campus yet.
        </Card>
      ) : (
        <div className="space-y-4">
          {trips.map((trip) => (
            <Card key={trip.batchId} className="p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant={trip.status === 'OPEN' ? 'orange' : 'success'}>
                      {trip.status.replace('_', ' ')}
                    </Badge>
                    <Badge variant="neutral">
                      {trip.slotDate === 'tomorrow' ? 'Tomorrow' : 'Today'} • {trip.slotTime}
                    </Badge>
                    <span className="text-xs font-bold text-primary">
                      {trip.ordersCount} orders, 1 rider, 1 trip
                    </span>
                  </div>
                  <h2 className="font-display font-bold text-lg mt-1.5">{trip.campusName}</h2>
                  {trip.rider && (
                    <p className="text-xs text-muted-foreground">
                      Partner: <strong>{trip.rider.name}</strong> ({trip.rider.vehicle} • ★ {trip.rider.rating})
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-right shrink-0">
                  <div className="rounded-xl bg-success/10 px-3.5 py-2">
                    <p className="text-[10px] font-bold uppercase text-success">Pooled Trip</p>
                    <p className="font-display text-lg font-extrabold text-success">
                      {formatINR(trip.earningsPerTrip)}
                    </p>
                    <p className="text-[11px] font-semibold text-success">₹{trip.earningsPerKm}/km</p>
                  </div>
                  <div className="rounded-xl bg-muted/60 px-3.5 py-2">
                    <p className="text-[10px] font-bold uppercase text-muted-foreground">If Solo</p>
                    <p className="font-display text-lg font-extrabold">
                      {formatINR(trip.soloEquivalentEarnings)}
                    </p>
                    <p className="text-[11px] text-muted-foreground">₹{trip.soloEarningsPerKm}/km</p>
                  </div>
                </div>
              </div>

              {/* Route Efficiency Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl border border-border p-3">
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                    <Route className="h-3.5 w-3.5 text-primary" /> Total Km
                  </p>
                  <p className="font-display font-bold text-base">{trip.totalDistanceKm} km</p>
                </div>
                <div className="rounded-xl border border-border p-3">
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                    <Navigation className="h-3.5 w-3.5 text-muted-foreground" /> Naive Solo Km
                  </p>
                  <p className="font-display font-bold text-base">{trip.naiveSoloDistanceKm} km</p>
                </div>
                <div className="rounded-xl border border-border p-3">
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                    <TrendingUp className="h-3.5 w-3.5 text-success" /> Km Saved
                  </p>
                  <p className="font-display font-bold text-base text-success">
                    {trip.comparison ? `${trip.comparison.kmSaved} km` : `${Math.max(0, Math.round(trip.naiveSoloDistanceKm - trip.totalDistanceKm))} km`}
                  </p>
                </div>
                <div className="rounded-xl border border-border p-3">
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                    <Fuel className="h-3.5 w-3.5 text-success" /> Fuel Saved
                  </p>
                  <p className="font-display font-bold text-base text-success">
                    {trip.comparison ? `${trip.comparison.fuelSavedLitres} L (₹${trip.comparison.fuelSavedRupees})` : '—'}
                  </p>
                </div>
              </div>

              {/* Stop sequence */}
              {trip.stopsSequence.length > 0 && (
                <div className="pt-2 border-t border-border/70">
                  <p className="text-xs font-bold text-muted-foreground mb-2 uppercase tracking-wider">
                    Optimised Stops Sequence (Dijkstra Shortest Path)
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {trip.stopsSequence.map((stop, idx) => (
                      <div key={`${trip.batchId}-${stop.seq}`} className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border ${
                            stop.type === 'DROP'
                              ? 'bg-success/10 border-success/40 text-success'
                              : 'bg-primary/10 border-primary/40 text-primary'
                          }`}
                        >
                          <MapPin className="h-3 w-3" />
                          {stop.seq}. {stop.name} (~{stop.etaMin}m)
                        </span>
                        {idx < trip.stopsSequence.length - 1 && (
                          <span className="text-xs text-muted-foreground">→</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </PageTransition>
  );
};
