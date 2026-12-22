import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, Flame, MapPin, RotateCcw, Sparkles, Star, Utensils } from 'lucide-react';
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CUISINE_OPTIONS } from '@shared/constants';
import type { Batch, Order, Restaurant } from '@shared/types';
import { LiveBatchCard } from '@/components/batch/BatchWidgets';
import { EmptyIllustration, VegMarker } from '@/components/illustrations/CampusPoolArt';
import { CountUpNumber, PageTransition, StaggerItem, StaggerList } from '@/components/motion/MotionPrimitives';
import { Badge, Button, Card, Skeleton } from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/api';
import { cn, formatINR } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { useCartStore } from '@/store/useCartStore';

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user, campus, selectedSlot, setSelectedSlot, pushToast } = useAppStore();
  const setCartItems = useCartStore((s) => s.setItemsDirectly);

  const [activeCuisine, setActiveCuisine] = useState<string>('All');
  const [simulatingBatchId, setSimulatingBatchId] = useState<string | null>(null);

  const campusId = campus?.id || 'campus-1';

  const { data: slotsData, isLoading: slotsLoading } = useQuery({
    queryKey: ['campus-slots', campusId],
    queryFn: () =>
      apiFetch<{
        slots: Array<{ slotTime: string; status: 'OPEN' | 'FILLING' | 'CLOSED'; batch: Batch | null }>;
      }>(`/api/campuses/${campusId}/slots`),
  });

  const { data: batchesData, isLoading: batchesLoading } = useQuery({
    queryKey: ['batches', campusId],
    queryFn: () => apiFetch<{ batches: Batch[] }>(`/api/batches?campus=${campusId}`),
    refetchInterval: 5000,
  });

  const { data: restData, isLoading: restLoading } = useQuery({
    queryKey: ['restaurants', campusId, activeCuisine],
    queryFn: () =>
      apiFetch<{ restaurants: Restaurant[] }>(
        `/api/restaurants?campus=${campusId}&cuisine=${encodeURIComponent(activeCuisine === 'All' ? '' : activeCuisine)}`,
      ),
  });

  const { data: ordersData } = useQuery({
    queryKey: ['orders'],
    queryFn: () => apiFetch<{ orders: Order[] }>('/api/orders'),
    enabled: Boolean(user),
  });

  const { data: profileData } = useQuery({
    queryKey: ['profile'],
    queryFn: () => apiFetch<{ stats: { totalSaved: number; ordersCount: number } }>('/api/profile'),
    enabled: Boolean(user),
  });

  const openBatches = (batchesData?.batches || []).filter((b) => b.status === 'OPEN');
  const pastOrders = (ordersData?.orders || []).filter((o) => o.status === 'DELIVERED').slice(0, 4);
  const activeOrders = (ordersData?.orders || []).filter(
    (o) => !['DELIVERED', 'CANCELLED'].includes(o.status),
  );

  const handleSimulatePeers = async (batchId: string) => {
    setSimulatingBatchId(batchId);
    try {
      const res = await apiFetch<{ added: number; locked: boolean; batch: Batch }>(
        `/api/batches/${batchId}/simulate-join`,
        { method: 'POST', body: JSON.stringify({ count: 2 }) },
      );
      qc.invalidateQueries({ queryKey: ['batches'] });
      qc.invalidateQueries({ queryKey: ['campus-slots'] });
      pushToast({
        title: res.locked ? 'Batch filled & locked!' : `+${res.added} students joined!`,
        description: res.locked
          ? 'Virtual rider assigned and route optimised.'
          : `Fee tier is now ₹${res.batch.feeTier}`,
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Simulation notice',
        description: err instanceof Error ? err.message : 'Batch already locked',
        variant: 'warning',
      });
    } finally {
      setSimulatingBatchId(null);
    }
  };

  const handleJoinBatch = (batch: Batch) => {
    setSelectedSlot(batch.slotTime);
    pushToast({
      title: `Selected ${batch.slotTime} batch`,
      description: 'Pick your dishes and head to checkout to lock your spot.',
      variant: 'success',
    });
    navigate('/app/search');
  };

  const handleReorder = (order: Order) => {
    setCartItems(
      order.items.map((it) => ({
        key: `${it.menuItemId}__reorder`,
        menuItemId: it.menuItemId,
        restaurantId: it.restaurantId,
        restaurantName: it.restaurantName,
        name: it.name,
        isVeg: it.isVeg,
        imageUrl: `/api/art/dish/${encodeURIComponent(it.name)}.svg`,
        unitPrice: it.unitPrice,
        qty: it.qty,
        options: it.options,
      })),
    );
    pushToast({ title: 'Items added to cart!', description: 'Ready to join a live batch.', variant: 'success' });
    navigate('/app/cart');
  };

  const totalSaved = profileData?.stats?.totalSaved ?? 340;

  return (
    <PageTransition className="space-y-7 pb-6">
      {/* Greeting & Savings Banner */}
      <div className="hero-gradient rounded-2xl border border-primary/20 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" />
            {campus?.shortName || 'Campus'} • {campus?.distanceFromCityKm ?? 24} km from city
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold mt-1">
            Hey {user?.name?.split(' ')[0] || 'Student'}, hungry?
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            You&apos;ve saved{' '}
            <span className="font-bold text-success">
              <CountUpNumber value={totalSaved} prefix="₹" />
            </span>{' '}
            with Campus Pool so far!
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {activeOrders.length > 0 && (
            <Button size="sm" variant="secondary" onClick={() => navigate(`/app/orders/${activeOrders[0].id}/track`)}>
              Track Live Order ({activeOrders[0].status.replace('_', ' ')})
            </Button>
          )}
          <Button size="sm" onClick={() => navigate('/app/groups')}>
            Start Group Order
          </Button>
        </div>
      </div>

      {/* Campus Slot Strip */}
      <section aria-labelledby="slot-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="slot-heading" className="font-display text-lg font-bold flex items-center gap-2">
            <Clock className="h-4 w-4 text-primary" />
            Today&apos;s Campus Delivery Slots
          </h2>
          <span className="text-xs text-muted-foreground">Tap to set target slot</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {slotsLoading
            ? [1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-20" />)
            : (slotsData?.slots || []).map((slot) => {
                const isSelected = selectedSlot === slot.slotTime;
                return (
                  <button
                    key={slot.slotTime}
                    onClick={() => setSelectedSlot(slot.slotTime)}
                    className={cn(
                      'rounded-2xl border p-3.5 text-left transition-all cursor-pointer',
                      isSelected
                        ? 'border-primary bg-primary/10 ring-1 ring-primary'
                        : 'border-border bg-surface hover:border-primary/40',
                    )}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-display font-bold text-sm">{slot.slotTime}</span>
                      <Badge variant={slot.status === 'FILLING' ? 'orange' : 'success'}>
                        {slot.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1.5">
                      {slot.batch
                        ? `${slot.batch.orderCount}/${slot.batch.capacity} in • ₹${slot.batch.feeTier} fee`
                        : 'Open • Start pool at ₹49'}
                    </p>
                  </button>
                );
              })}
        </div>
      </section>

      {/* Live Batches Horizontal Carousel */}
      <section aria-labelledby="live-batches-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="live-batches-heading" className="font-display text-lg font-bold flex items-center gap-2">
            <Flame className="h-4 w-4 text-primary" />
            Live Filling Batches
          </h2>
          <Link to="/app/cart" className="text-xs font-bold text-primary hover:underline">
            Go to Checkout →
          </Link>
        </div>

        {batchesLoading ? (
          <div className="grid md:grid-cols-2 gap-4">
            <Skeleton className="h-44" />
            <Skeleton className="h-44" />
          </div>
        ) : openBatches.length === 0 ? (
          <Card className="p-6 text-center space-y-2">
            <EmptyIllustration icon="orders" />
            <p className="font-display font-bold">No batches currently filling for this campus</p>
            <p className="text-xs text-muted-foreground">
              Add items to your cart and start the next {selectedSlot} batch!
            </p>
          </Card>
        ) : (
          <div className="flex gap-4 overflow-x-auto pb-2 snap-x">
            {openBatches.map((batch) => (
              <div key={batch.id} className="min-w-[300px] sm:min-w-[350px] flex-1 snap-start">
                <LiveBatchCard
                  batch={batch}
                  onJoin={handleJoinBatch}
                  onSimulateJoin={handleSimulatePeers}
                  simulating={simulatingBatchId === batch.id}
                  isSelected={batch.slotTime === selectedSlot}
                />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Reorder Row */}
      {pastOrders.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-bold flex items-center gap-2">
            <RotateCcw className="h-4 w-4 text-primary" />
            Quick Reorder
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {pastOrders.map((o) => (
              <Card key={o.id} className="p-3.5 flex flex-col justify-between gap-3">
                <div>
                  <p className="font-display font-bold text-sm truncate">
                    {o.items[0]?.restaurantName || 'Campus Kitchen'}
                  </p>
                  <p className="text-xs text-muted-foreground truncate mt-0.5">
                    {o.items.map((i) => `${i.qty}x ${i.name}`).join(', ')}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-border/70">
                  <span className="text-xs font-bold">{formatINR(o.total)}</span>
                  <Button size="sm" variant="secondary" onClick={() => handleReorder(o)}>
                    Reorder
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Cuisine Category Chips & Restaurants near Campus */}
      <section className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="font-display text-lg font-bold flex items-center gap-2">
            <Utensils className="h-4 w-4 text-primary" />
            Restaurants Serving {campus?.shortName || 'Your Campus'}
          </h2>
          <Link to="/app/search" className="text-xs font-bold text-primary hover:underline">
            Search all dishes →
          </Link>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {['All', ...CUISINE_OPTIONS].map((c) => (
            <button
              key={c}
              onClick={() => setActiveCuisine(c)}
              className={cn(
                'shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                activeCuisine === c
                  ? 'bg-primary text-white border-primary'
                  : 'bg-surface border-border hover:border-primary/40',
              )}
            >
              {c}
            </button>
          ))}
        </div>

        {restLoading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Skeleton key={i} className="h-60" />
            ))}
          </div>
        ) : (restData?.restaurants || []).length === 0 ? (
          <Card className="p-8 text-center space-y-2">
            <EmptyIllustration icon="search" />
            <p className="font-display font-bold">No restaurants match &ldquo;{activeCuisine}&rdquo;</p>
            <Button size="sm" variant="outline" onClick={() => setActiveCuisine('All')}>
              Show all cuisines
            </Button>
          </Card>
        ) : (
          <StaggerList className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(restData?.restaurants || []).map((r) => (
              <StaggerItem key={r.id}>
                <Link to={`/app/restaurants/${r.id}`} className="block group">
                  <Card className="overflow-hidden hover:border-primary/45 transition-all h-full flex flex-col">
                    <div className="relative h-36 overflow-hidden bg-muted">
                      <img
                        src={r.coverUrl}
                        alt={r.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute top-2.5 left-2.5">
                        <Badge variant="success" className="bg-surface/95 backdrop-blur">
                          Batch Available
                        </Badge>
                      </div>
                      <div className="absolute bottom-2.5 right-2.5 rounded-full bg-charcoal/85 text-white px-2.5 py-0.5 text-xs font-bold flex items-center gap-1">
                        <Star className="h-3 w-3 fill-warning text-warning" />
                        {r.rating.toFixed(1)}
                      </div>
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display font-bold text-base truncate">{r.name}</h3>
                          <VegMarker isVeg={r.isVeg} />
                        </div>
                        <p className="text-xs text-muted-foreground truncate mt-0.5">
                          {r.cuisines.join(' • ')}
                        </p>
                      </div>
                      <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t border-border/60">
                        <span className="flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-primary" /> {r.prepTimeMin} min prep
                        </span>
                        <span className="flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-primary" /> {r.distanceKm ?? 9.5} km
                        </span>
                      </div>
                    </div>
                  </Card>
                </Link>
              </StaggerItem>
            ))}
          </StaggerList>
        )}
      </section>
    </PageTransition>
  );
};
