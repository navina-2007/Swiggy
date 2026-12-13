import { useQuery } from '@tanstack/react-query';
import {
  Download,
  FlaskConical,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Campus, DemoSimulationResult } from '@shared/types';
import { ClusterOverviewMap } from '@/components/map/TrackingMap';
import { CountUpNumber, PageTransition } from '@/components/motion/MotionPrimitives';
import { Badge, Button, Card, Skeleton } from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/api';
import { useAppStore } from '@/store/useAppStore';

export const DemoLabPage: React.FC = () => {
  const { user, campus: userCampus, pushToast } = useAppStore();

  const [campusId, setCampusId] = useState(userCampus?.id || 'campus-1');
  const [ordersCount, setOrdersCount] = useState(48);
  const [capacity, setCapacity] = useState(10);
  const [windowMin, setWindowMin] = useState(20);

  const [result, setResult] = useState<DemoSimulationResult | null>(null);
  const [loading, setLoading] = useState(false);

  // Step-through mode state
  const [stepIdx, setStepIdx] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);

  const { data: campusesData } = useQuery({
    queryKey: ['campuses'],
    queryFn: () => apiFetch<{ campuses: Campus[] }>('/api/campuses'),
  });

  const runSimulation = async () => {
    setLoading(true);
    setPlaying(false);
    setStepIdx(null);
    try {
      const res = await apiFetch<DemoSimulationResult>('/api/simulate', {
        method: 'POST',
        body: JSON.stringify({ campusId, orders: ordersCount, capacity, window: windowMin }),
      });
      setResult(res);
    } catch (err) {
      pushToast({
        title: 'Simulation failed',
        description: err instanceof Error ? err.message : 'Please try again',
        variant: 'danger',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runSimulation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-advance step-through animation when playing
  useEffect(() => {
    if (!playing || !result) return;
    const id = setInterval(() => {
      setStepIdx((prev) => {
        const cur = prev ?? 0;
        if (cur >= result.steps.length - 1) {
          setPlaying(false);
          return cur;
        }
        return cur + 1;
      });
    }, 1500);
    return () => clearInterval(id);
  }, [playing, result]);

  const activeStep = result && stepIdx !== null ? result.steps[stepIdx] : null;
  const displayedClusters = activeStep ? activeStep.clusters : result?.clusters || [];

  const chartData = result
    ? [
        { name: 'Distance (km)', Baseline: result.baseline.totalDistanceKm, Pooled: result.pooled.totalDistanceKm },
        { name: 'Rider Trips', Baseline: result.baseline.numTrips, Pooled: result.pooled.numTrips },
        { name: 'Fuel (L × 10)', Baseline: Math.round(result.baseline.fuelLiters * 10), Pooled: Math.round(result.pooled.fuelLiters * 10) },
        { name: 'Cost (₹ ÷ 10)', Baseline: Math.round(result.baseline.totalDeliveryCost / 10), Pooled: Math.round(result.pooled.totalDeliveryCost / 10) },
      ]
    : [];

  const handleDownloadJson = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `campus-pool-sim-${result.campus.id}-${result.orderCount}orders.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ title: 'Downloaded simulation JSON!', variant: 'success' });
  };

  return (
    <PageTransition className="space-y-6 pb-12 max-w-7xl mx-auto px-4 md:px-0 py-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <Badge variant="orange" className="mb-1.5">
            <FlaskConical className="h-3.5 w-3.5" /> Algorithm & Route Optimisation Sandbox
          </Badge>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">
            Campus Pool Demo Lab
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Compare individual trips vs Haversine clustering + Precedence Nearest-Neighbour + 2-Opt routing.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!user && (
            <Link to="/">
              <Button variant="outline" size="sm">← Landing</Button>
            </Link>
          )}
          {result && (
            <Button size="sm" variant="outline" onClick={handleDownloadJson}>
              <Download className="h-4 w-4" /> Download JSON
            </Button>
          )}
        </div>
      </div>

      {/* Simulation Controls */}
      <Card className="p-5 grid sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
        <div>
          <label htmlFor="dl-campus" className="block text-xs font-bold mb-1.5">Target Campus</label>
          <select
            id="dl-campus"
            value={campusId}
            onChange={(e) => setCampusId(e.target.value)}
            className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm"
          >
            {(campusesData?.campuses || []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.shortName} ({c.distanceFromCityKm} km)
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="flex justify-between text-xs font-bold mb-1.5">
            <label htmlFor="dl-orders">Student Orders</label>
            <span className="text-primary">{ordersCount}</span>
          </div>
          <input
            id="dl-orders"
            type="range"
            min={10}
            max={200}
            step={2}
            value={ordersCount}
            onChange={(e) => setOrdersCount(Number(e.target.value))}
            className="w-full accent-[#FC8019]"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs font-bold mb-1.5">
            <label htmlFor="dl-cap">Batch Capacity</label>
            <span className="text-primary">{capacity}</span>
          </div>
          <input
            id="dl-cap"
            type="range"
            min={4}
            max={20}
            value={capacity}
            onChange={(e) => setCapacity(Number(e.target.value))}
            className="w-full accent-[#FC8019]"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs font-bold mb-1.5">
            <label htmlFor="dl-win">Window (min)</label>
            <span className="text-primary">{windowMin}m</span>
          </div>
          <input
            id="dl-win"
            type="range"
            min={10}
            max={40}
            step={5}
            value={windowMin}
            onChange={(e) => setWindowMin(Number(e.target.value))}
            className="w-full accent-[#FC8019]"
          />
        </div>

        <Button onClick={runSimulation} disabled={loading} className="w-full">
          <Sparkles className="h-4 w-4" />
          {loading ? 'Running...' : 'Run Simulation'}
        </Button>
      </Card>

      {loading || !result ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28" />)}
          </div>
          <Skeleton className="h-80" />
        </div>
      ) : (
        <>
          {/* Side-by-side Metrics */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-4 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground font-semibold">Total Distance</span>
                <Badge variant="success">-{result.savings.distancePct}%</Badge>
              </div>
              <p className="font-display text-2xl font-extrabold text-primary">
                <CountUpNumber value={result.pooled.totalDistanceKm} suffix=" km" decimals={1} />
              </p>
              <p className="text-xs text-muted-foreground">
                vs <span className="line-through">{result.baseline.totalDistanceKm} km</span> solo
              </p>
            </Card>

            <Card className="p-4 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground font-semibold">Rider Trips</span>
                <Badge variant="success">-{result.savings.tripsPct}%</Badge>
              </div>
              <p className="font-display text-2xl font-extrabold text-primary">
                <CountUpNumber value={result.pooled.numTrips} /> trips
              </p>
              <p className="text-xs text-muted-foreground">
                vs <span className="line-through">{result.baseline.numTrips}</span> solo ({result.pooled.avgOrdersPerTrip} orders/trip)
              </p>
            </Card>

            <Card className="p-4 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground font-semibold">Delivery Cost</span>
                <Badge variant="success">-{result.savings.costPct}%</Badge>
              </div>
              <p className="font-display text-2xl font-extrabold text-success">
                <CountUpNumber value={result.pooled.totalDeliveryCost} prefix="₹" />
              </p>
              <p className="text-xs text-muted-foreground">
                vs <span className="line-through">₹{result.baseline.totalDeliveryCost.toLocaleString('en-IN')}</span> solo
              </p>
            </Card>

            <Card className="p-4 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground font-semibold">Fuel & Avg ETA</span>
                <Badge variant="info">-{result.savings.fuelPct}% fuel</Badge>
              </div>
              <p className="font-display text-2xl font-extrabold">
                <CountUpNumber value={result.pooled.fuelLiters} suffix=" L" decimals={2} />
              </p>
              <p className="text-xs text-muted-foreground">
                Avg delivery: {result.pooled.avgDeliveryTimeMin}m (baseline {result.baseline.avgDeliveryTimeMin}m)
              </p>
            </Card>
          </div>

          {/* Step-Through Algorithm Mode */}
          <Card className="p-5 space-y-3 border-primary/25 bg-primary/5">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-primary">
                  Step-Through Algorithm Mode
                </p>
                <h2 className="font-display font-bold text-base">
                  {activeStep ? activeStep.title : 'Full Optimised Solution (Click Play to animate steps)'}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {activeStep
                    ? activeStep.description
                    : `${result.clusters.length} optimised multi-stop clusters rendered below.`}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={() => {
                    if (stepIdx === null || stepIdx >= result.steps.length - 1) setStepIdx(0);
                    setPlaying((p) => !p);
                  }}
                >
                  {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {playing ? 'Pause' : 'Play'}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setPlaying(false);
                    setStepIdx((prev) =>
                      prev === null ? 0 : Math.min(result.steps.length - 1, prev + 1),
                    );
                  }}
                >
                  <SkipForward className="h-3.5 w-3.5" /> Next
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setPlaying(false);
                    setStepIdx(null);
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" /> All
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-6 gap-1.5">
              {result.steps.map((s) => (
                <button
                  key={s.stepIndex}
                  onClick={() => {
                    setPlaying(false);
                    setStepIdx(s.stepIndex);
                  }}
                  className={`h-2 rounded-full transition-colors cursor-pointer ${
                    stepIdx !== null && s.stepIndex <= stepIdx ? 'bg-primary' : 'bg-border'
                  }`}
                  title={s.title}
                />
              ))}
            </div>
          </Card>

          {/* Map & Recharts Comparison */}
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-3">
              <h2 className="font-display font-bold text-lg">Multi-Cluster Optimised Routes</h2>
              <ClusterOverviewMap
                clusters={displayedClusters}
                campusCenter={[result.campus.lat, result.campus.lng]}
              />
            </div>

            <div className="lg:col-span-5 space-y-3">
              <h2 className="font-display font-bold text-lg">Baseline vs Pooled Metrics</h2>
              <Card className="p-4 h-80 sm:h-[420px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 12, right: 12, left: -12, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="Baseline" fill="#94A3B8" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Pooled" fill="#FC8019" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Card>
            </div>
          </div>
        </>
      )}
    </PageTransition>
  );
};
