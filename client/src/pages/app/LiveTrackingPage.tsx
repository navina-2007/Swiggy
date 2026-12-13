import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Check,
  Clock,
  MapPin,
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
  ARRIVED: 'Arrived at campus',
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
    { sender: 'Rider', text: 'Namaste! Heading along the campus route shortly.' },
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

  useEffect(() => {
    if (!id) return;
    const es = new EventSource(`/api/orders/${id}/stream`, { withCredentials: true });
    es.addEventListener('tracking', (ev) => {
      try {
        const payload = JSON.parse((ev as MessageEvent).data) as TrackingStreamPayload;
        setStreamData(payload);
        if (payload.status !== data?.order?.status) {
          qc.invalidateQueries({ queryKey: ['order', id] });
        }
      } catch {
        // ignore
      }
    });
    return () => es.close();
  }, [id, data?.order?.status, qc]);

  const order = data?.order;
  const activeStatus = streamData?.status ?? order?.status ?? 'PLACED';
  const batchOrderCount = streamData?.batchOrderCount ?? order?.batch?.orderCount ?? 1;
  const batchCapacity = streamData?.batchCapacity ?? order?.batch?.capacity ?? 10;
  const closesAt = streamData?.closesAt ?? order?.batch?.closesAt ?? null;
  const stops = streamData?.stops?.length ? streamData.stops : order?.route?.stops || [];
  const polyline = streamData?.polyline?.length ? streamData.polyline : order?.route?.polyline || [];
  const riderPosition = streamData?.riderPosition ?? (order?.rider?.currentLat && order?.rider?.currentLng ? [order.rider.currentLat, order.rider.currentLng] : null);
  const etaMinutes = streamData?.etaMinutes ?? (order?.route?.etaMinutes?.[order.id] ?? 18);
  const stopsBeforeYours = streamData?.stopsBeforeYours ?? 0;
  const distRemaining = streamData?.distanceRemainingKm ?? order?.route?.distanceKm ?? 0;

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
        title: res.locked ? 'Batch filled & locked!' : `+${res.added} peers joined!`,
        description: res.locked ? 'Rider assigned and route calculated.' : 'Delivery fee tier updated.',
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
        <Skeleton className="h-72" />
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
            {order.mode === 'SOLO' ? 'Solo Priority Trip' : `${order.batch?.slotTime || ''} Pooled Batch`}
          </p>
          <h1 className="font-display text-2xl font-extrabold mt-0.5">
            {activeStatus === 'CANCELLED'
              ? 'Order Cancelled'
              : activeStatus === 'DELIVERED'
                ? 'Delivered to Drop Point!'
                : activeStatus === 'PLACED'
                  ? `Waiting for batch lock (${closesAt ? formatCountdown(closesAt, nowMs) : 'soon'})`
                  : `Arriving in ~${etaMinutes} mins`}
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            {activeStatus === 'EN_ROUTE' || activeStatus === 'PICKED_UP'
              ? `${stopsBeforeYours} stops before yours • ${distRemaining} km remaining`
              : `Drop Point: ${order.dropPointName || 'Hostel Door'} • Saved ${formatINR(order.moneySaved)} vs solo`}
          </p>
        </div>

        {order.batch?.status === 'OPEN' && (
          <Button onClick={handleSimulateJoin} disabled={simulating}>
            <Users className="h-4 w-4" />
            Simulate Peers Joining (+3)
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
                      done
                        ? 'bg-primary border-primary text-white'
                        : 'bg-surface border-border text-muted-foreground',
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
          {stops.length > 0 ? (
            <TrackingMap
              stops={stops}
              polyline={polyline}
              riderPosition={riderPosition}
              highlightOrderId={order.id}
              fallbackCenter={campus ? [campus.lat, campus.lng] : undefined}
            />
          ) : (
            <Card className="p-8 text-center space-y-3">
              <MapPin className="h-10 w-10 text-primary mx-auto" />
              <h2 className="font-display font-bold text-lg">Route computes as soon as the batch locks!</h2>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Click &ldquo;Simulate Peers Joining (+3)&rdquo; above or switch Demo Speed to 60x in the sidebar to lock this batch immediately and watch the simulated rider animate on the map.
              </p>
              <SteppedFeeTierBar orderCount={batchOrderCount} capacity={batchCapacity} hasDropPoint={Boolean(order.dropPointId)} />
            </Card>
          )}
        </div>

        <div className="lg:col-span-4 space-y-4">
          {/* Simulated Rider Card */}
          <Card className="p-5 space-y-4">
            <h2 className="font-display font-bold text-sm uppercase tracking-wider text-muted-foreground">
              Assigned Virtual Rider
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
                        description: `Masked student line: ${order.rider?.phone}`,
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
                Best nearby rider will be assigned automatically when batch locks.
              </div>
            )}
          </Card>

          {/* Batch Savings Card */}
          <Card className="p-5 space-y-3">
            <h2 className="font-display font-bold text-sm uppercase tracking-wider text-muted-foreground">
              Batch Impact
            </h2>
            <div className="flex items-center justify-between text-sm">
              <span>Students in batch</span>
              <span className="font-bold">
                {batchOrderCount} / {batchCapacity}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span>Your delivery fee</span>
              <span className="font-bold text-success">{formatINR(order.deliveryFee)}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span>Saved vs Solo</span>
              <span className="font-bold text-success">{formatINR(order.moneySaved)}</span>
            </div>
            <div className="rounded-xl bg-success/10 p-2.5 text-[11px] font-semibold text-success flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              Veg & Non-Veg orders packed in separate thermal bags.
            </div>
          </Card>

          {activeStatus === 'DELIVERED' && !order.review && (
            <Button className="w-full" onClick={() => navigate('/app/orders')}>
              <Star className="h-4 w-4" /> Rate Food & Rider (+20 pts)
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
                { sender: 'Rider', text: 'Got it! I will wait near the campus drop point.' },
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
