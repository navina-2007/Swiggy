import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Bike,
  Check,
  Clock,
  Fuel,
  MessageSquare,
  Phone,
  ShieldCheck,
  Star,
  Users,
  XCircle,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ORDER_STATUSES } from '@shared/constants';
import type { Order, TrackingStreamPayload } from '@shared/types';
import { SteppedFeeTierBar } from '@/components/batch/BatchWidgets';
import { TrackingMap } from '@/components/map/TrackingMap';
import { PageTransition } from '@/components/motion/MotionPrimitives';
import { Badge, Button, Card, Input, Modal, Skeleton } from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/api';
import { cn, formatCountdown, formatINR } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';

const TIMELINE_LABELS: Record<string, string> = {
  PLACED: 'Placed',
  BATCH_LOCKED: 'Batch locked',
  PREPARING: 'Preparing',
  PICKED_UP: 'Picked up',
  EN_ROUTE: 'On the way',
  ARRIVED: 'Main Gate',
  DELIVERED: 'Delivered',
};

export const LiveTrackingPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { campus, pushToast } = useAppStore();

  const [streamData, setStreamData] = useState<TrackingStreamPayload | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [simulating, setSimulating] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<Array<{ sender: string; text: string }>>([
    { sender: 'Rider', text: 'Vanakkam! Taking the Dijkstra shortest path straight to your Main Gate.' },
  ]);
  const [chatInput, setChatInput] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['order', id],
    queryFn: () => apiFetch<{ order: Order }>(`/api/orders/${id}`),
    enabled: Boolean(id),
    refetchInterval: 6000,
  });

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // SSE subscription with automatic reconnect recovery
  useEffect(() => {
    if (!id) return;
    let es: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let closed = false;

    const connect = () => {
      if (closed) return;
      es = new EventSource(`/api/orders/${id}/stream`, { withCredentials: true });
      es.addEventListener('tracking', (ev) => {
        try {
          const payload = JSON.parse((ev as MessageEvent).data) as TrackingStreamPayload;
          setStreamData(payload);
          qc.invalidateQueries({ queryKey: ['order', id] });
        } catch {
          // ignore parse errors
        }
      });
      es.onerror = () => {
        es?.close();
        if (!closed) {
          retryTimer = setTimeout(connect, 3500);
        }
      };
    };

    connect();
    return () => {
      closed = true;
      if (retryTimer) clearTimeout(retryTimer);
      es?.close();
    };
  }, [id, qc]);

  const order = data?.order;
  const activeStatus = streamData?.status ?? order?.status ?? 'PLACED';
  const batchOrderCount = streamData?.batchOrderCount ?? order?.batch?.orderCount ?? 1;
  const batchCapacity = streamData?.batchCapacity ?? order?.batch?.capacity ?? 10;
  const closesAt = streamData?.closesAt ?? order?.batch?.closesAt ?? null;
  const stops = streamData?.stops?.length ? streamData.stops : order?.route?.stops || [];
  const polyline = streamData?.polyline?.length ? streamData.polyline : order?.route?.polyline || [];
  const alternativePolyline = streamData?.alternativePolyline?.length
    ? streamData.alternativePolyline
    : order?.route?.alternativePolyline || [];
  const comparison = streamData?.comparison ?? order?.route?.comparison ?? null;
  const isPlannedRoute =
    streamData?.isPlannedRoute ??
    (activeStatus === 'PLACED' || activeStatus === 'BATCH_LOCKED' || activeStatus === 'PREPARING');
  const riderPosition =
    streamData?.riderPosition ??
    (order?.rider?.currentLat && order?.rider?.currentLng
      ? [order.rider.currentLat, order.rider.currentLng]
      : null);
  const etaMinutes = streamData?.etaMinutes ?? (order?.route?.etaMinutes?.[order?.id ?? ''] ?? comparison?.optimisedDurationMin ?? 25);
  const distRemaining = streamData?.distanceRemainingKm ?? order?.route?.distanceKm ?? comparison?.optimisedDistanceKm ?? 0;

  const canCancel = activeStatus === 'PLACED' && order?.batch?.status === 'OPEN';

  const handleSimulateJoin = async () => {
    if (!order?.batch?.id) return;
    setSimulating(true);
    try {
      const res = await apiFetch<{ added: number; locked: boolean }>(
        `/api/batches/${order.batch.id}/simulate-join`,
        { method: 'POST', body: JSON.stringify({ count: 3 }) },
      );
      qc.invalidateQueries({ queryKey: ['order', id] });
      pushToast({
        title: res.locked ? 'Batch filled & locked!' : `+${res.added} orders joined!`,
        description: res.locked ? 'Rider assigned and shortest path calculated.' : 'Delivery fee tier updated.',
        variant: 'success',
      });
    } finally {
      setSimulating(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!order) return;
    setCancelling(true);
    try {
      await apiFetch(`/api/orders/${order.id}/cancel`, { method: 'POST' });
      qc.invalidateQueries({ queryKey: ['order', id] });
      qc.invalidateQueries({ queryKey: ['orders'] });
      pushToast({ title: 'Order cancelled', description: 'Full refund initiated.', variant: 'warning' });
    } catch (err) {
      pushToast({
        title: 'Cannot cancel',
        description: err instanceof Error ? err.message : 'Batch already locked',
        variant: 'danger',
      });
    } finally {
      setCancelling(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-80" />
        <Skeleton className="h-44" />
      </div>
    );
  }

  if (!order) {
    return (
      <Card className="p-8 text-center space-y-3">
        <p className="font-display font-bold">Order not found</p>
        <Button onClick={() => navigate('/app/orders')}>Back to Orders</Button>
      </Card>
    );
  }

  const timelineSteps = ORDER_STATUSES.filter((s) => s !== 'CANCELLED');
  const currentStepIndex = timelineSteps.indexOf(activeStatus as any);

  return (
    <PageTransition className="space-y-6 pb-10">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <button
          onClick={() => navigate('/app/orders')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-muted-foreground hover:text-primary cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" /> All Orders
        </button>
        <div className="flex items-center gap-2">
          <Badge variant={activeStatus === 'DELIVERED' ? 'success' : activeStatus === 'CANCELLED' ? 'danger' : 'orange'}>
            {TIMELINE_LABELS[activeStatus] || activeStatus}
          </Badge>
          {canCancel && (
            <Button size="sm" variant="danger" disabled={cancelling} onClick={handleCancelOrder}>
              <XCircle className="h-3.5 w-3.5" />
              Cancel Before Lock
            </Button>
          )}
        </div>
      </div>

      {/* Live ETA & Status Banner */}
      <Card className="p-5 hero-gradient border-primary/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            {order.mode === 'SOLO'
              ? 'Solo Priority Trip'
              : `${order.slotDate === 'tomorrow' ? 'Tomorrow' : 'Today'} • ${order.slotTime} Batch • ${batchOrderCount} orders, 1 rider, 1 trip`}
          </p>
          <h1 className="font-display text-2xl font-extrabold mt-0.5">
            {activeStatus === 'CANCELLED'
              ? 'Order Cancelled'
              : activeStatus === 'DELIVERED'
                ? 'Delivered to Main Gate!'
                : activeStatus === 'PLACED'
                  ? `Waiting for batch lock (${closesAt ? formatCountdown(closesAt, nowMs) : 'soon'})`
                  : `Arriving at Main Gate in ~${etaMinutes} mins`}
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            {distRemaining > 0 ? `${distRemaining} km remaining • ` : ''}
            Drop Point: {order.dropPointName || campus?.mainGateName || 'Campus Main Gate'} • Saved {formatINR(order.moneySaved)} vs solo
          </p>
        </div>

        {order.batch?.status === 'OPEN' && (
          <Button onClick={handleSimulateJoin} disabled={simulating}>
            <Users className="h-4 w-4" />
            Simulate Peers (+3)
          </Button>
        )}
      </Card>

      {/* 7-Stage Progress Timeline */}
      {activeStatus !== 'CANCELLED' && (
        <Card className="p-5 overflow-x-auto">
          <div className="flex items-center justify-between min-w-[540px] gap-2">
            {timelineSteps.map((st, idx) => {
              const done = idx <= currentStepIndex;
              const current = idx === currentStepIndex;
              return (
                <div key={st} className="flex-1 flex flex-col items-center text-center relative">
                  <div
                    className={cn(
                      'w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border-2 z-10 transition-colors',
                      done ? 'bg-primary border-primary text-white' : 'bg-surface border-border text-muted-foreground',
                      current && 'ring-4 ring-primary/20',
                    )}
                  >
                    {done ? <Check className="h-4 w-4" /> : idx + 1}
                  </div>
                  <span className={cn('text-[11px] font-semibold mt-1.5', done ? 'text-current' : 'text-muted-foreground')}>
                    {TIMELINE_LABELS[st]}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Map + Rider / Batch Cards */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-4">
          <TrackingMap
            stops={stops}
            polyline={polyline}
            alternativePolyline={alternativePolyline}
            riderPosition={riderPosition}
            comparison={comparison}
            isPlannedRoute={isPlannedRoute}
            highlightOrderId={order.id}
            fallbackCenter={campus ? [campus.lat, campus.lng] : undefined}
          />

          {activeStatus === 'PLACED' && (
            <SteppedFeeTierBar orderCount={batchOrderCount} capacity={batchCapacity} hasDropPoint />
          )}
        </div>

        <div className="lg:col-span-4 space-y-4">
          {/* Assigned Rider Card */}
          <Card className="p-5 space-y-4">
            <h2 className="font-display font-bold text-sm uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Bike className="h-4 w-4 text-primary" /> Assigned Delivery Partner
            </h2>
            {order.rider ? (
              <>
                <div className="flex items-center gap-3">
                  <img
                    src={order.rider.avatarUrl}
                    alt={order.rider.name}
                    className="w-12 h-12 rounded-full border border-border"
                  />
                  <div>
                    <p className="font-display font-bold text-base">{order.rider.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {order.rider.vehicle} • ★ {order.rider.rating}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      pushToast({
                        title: `Calling ${order.rider?.name}...`,
                        description: `Masked relay: ${order.rider?.phone}`,
                      })
                    }
                  >
                    <Phone className="h-3.5 w-3.5" /> Call
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => setChatOpen(true)}>
                    <MessageSquare className="h-3.5 w-3.5" /> Chat
                  </Button>
                </div>
              </>
            ) : (
              <div className="text-xs text-muted-foreground flex items-center gap-2">
                <Clock className="h-4 w-4 text-primary shrink-0" />
                One nearby partner is assigned automatically when the batch locks (or click Simulate Peers above).
              </div>
            )}
          </Card>

          {/* Route Fuel & Cost Savings Card */}
          {comparison && (
            <Card className="p-5 space-y-2.5 border-success/30 bg-success/5">
              <h2 className="font-display font-bold text-sm uppercase tracking-wider text-success flex items-center gap-1.5">
                <Fuel className="h-4 w-4" /> Shortest-Path Efficiency
              </h2>
              <div className="flex justify-between text-xs">
                <span>Optimised trip (Dijkstra)</span>
                <span className="font-bold">{comparison.optimisedDistanceKm} km</span>
              </div>
              <div className="flex justify-between text-xs">
                <span>Naive solo trips total</span>
                <span className="text-muted-foreground line-through">{comparison.naiveSoloDistanceKm} km</span>
              </div>
              <div className="flex justify-between text-xs">
                <span>Distance saved</span>
                <span className="font-bold text-success">{comparison.kmSaved} km</span>
              </div>
              <div className="flex justify-between text-xs">
                <span>Fuel saved (~40 km/l @ ₹{comparison.petrolPricePerLitre}/L)</span>
                <span className="font-bold text-success">{comparison.fuelSavedLitres} L (₹{comparison.fuelSavedRupees})</span>
              </div>
            </Card>
          )}

          {/* Batch Same-Trip Privacy Card */}
          <Card className="p-5 space-y-3">
            <h2 className="font-display font-bold text-sm uppercase tracking-wider text-muted-foreground">
              Same Trip (Anonymised)
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {(order.batch?.participants || [{ label: 'Order #1', orderNumber: 1, isSelf: true }]).map((p) => (
                <Badge key={p.label} variant={p.isSelf ? 'orange' : 'neutral'}>
                  {p.isSelf ? `${p.label} (You)` : p.label}
                </Badge>
              ))}
            </div>
            <div className="rounded-xl bg-success/10 p-2.5 text-[11px] font-semibold text-success flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              No other student&apos;s name, phone or college ID is ever shown.
            </div>
          </Card>

          {activeStatus === 'DELIVERED' && !order.review && (
            <Button className="w-full" onClick={() => navigate('/app/orders')}>
              <Star className="h-4 w-4" /> Rate Food &amp; Rider (+20 pts)
            </Button>
          )}
        </div>
      </div>

      {/* Mock Rider Chat Modal */}
      <Modal open={chatOpen} onOpenChange={setChatOpen} title={`Chat with ${order.rider?.name || 'Rider'}`}>
        <div className="space-y-3">
          <div className="space-y-2 max-h-56 overflow-y-auto rounded-xl bg-background p-3 border border-border">
            {chatMessages.map((m, idx) => (
              <div key={idx} className={cn('text-xs', m.sender === 'You' ? 'text-right' : 'text-left')}>
                <span className="font-bold text-primary">{m.sender}: </span>
                <span>{m.text}</span>
              </div>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!chatInput.trim()) return;
              const msg = chatInput.trim();
              setChatMessages((prev) => [
                ...prev,
                { sender: 'You', text: msg },
                { sender: 'Rider', text: 'Got it! I will wait near the campus Main Gate arch.' },
              ]);
              setChatInput('');
            }}
            className="flex gap-2"
          >
            <Input value={chatInput} onChange={(e) => setChatInput(e.target.value)} placeholder="Type message..." />
            <Button type="submit">Send</Button>
          </form>
        </div>
      </Modal>
    </PageTransition>
  );
};
