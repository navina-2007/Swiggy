import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Clock,
  Flame,
  Globe,
  MapPin,
  Plus,
  RotateCcw,
  Sparkles,
  Star,
  Utensils,
} from 'lucide-react';
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BUDGET_TIERS, MULTI_CUISINE_REGION, TN_REGIONS } from '@shared/constants';
import type { Batch, BudgetCombo, Order, Restaurant } from '@shared/types';
import { LiveBatchCard } from '@/components/batch/BatchWidgets';
import { EmptyIllustration, VegMarker } from '@/components/illustrations/CampusPoolArt';
import { CountUpNumber, PageTransition, StaggerItem, StaggerList } from '@/components/motion/MotionPrimitives';
import { FoodImage } from '@/components/ui/FoodImage';
import { Badge, Button, Card, Skeleton } from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/api';
import { cn, formatINR } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { useCartStore } from '@/store/useCartStore';

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const {
    user,
    campus,
    selectedSlot,
    selectedSlotDate,
    setSelectedSlot,
    setSelectedSlotDate,
    pushToast,
  } = useAppStore();
  const { addItem, setComboId, setItemsDirectly } = useCartStore();

  const [activeRegion, setActiveRegion] = useState<string>('All');
  const [citySet, setCitySet] = useState<'chennai' | 'trichy'>('chennai');
  const [comboTier, setComboTier] = useState<99 | 149 | 199>(99);
  const [simulatingBatchId, setSimulatingBatchId] = useState<string | null>(null);

  const campusId = campus?.id || 'campus-1';

  const { data: slotsData, isLoading: slotsLoading } = useQuery({
    queryKey: ['campus-slots', campusId],
    queryFn: () =>
      apiFetch<{
        demoNowIso: string;
        slots: Array<{
          slotDate: 'today' | 'tomorrow';
          slotTime: '12:30 PM' | '7:00 PM';
          cutoffAt: string;
          isOpen: boolean;
          minutesUntilCutoff: number;
          status: 'OPEN' | 'FILLING' | 'CLOSED';
          batch: Batch | null;
        }>;
      }>(`/api/campuses/${campusId}/slots`),
  });

  const { data: batchesData, isLoading: batchesLoading } = useQuery({
    queryKey: ['batches', campusId],
    queryFn: () => apiFetch<{ batches: Batch[] }>(`/api/batches?campus=${campusId}`),
    refetchInterval: 6000,
  });

  const { data: restData, isLoading: restLoading } = useQuery({
    queryKey: ['restaurants', campusId, citySet, activeRegion],
    queryFn: () =>
      apiFetch<{ restaurants: Restaurant[] }>(
        `/api/restaurants?campus=${campusId}&citySet=${citySet}&region=${encodeURIComponent(activeRegion === 'All' ? '' : activeRegion)}`,
      ),
  });

  const { data: combosData } = useQuery({
    queryKey: ['combos', comboTier],
    queryFn: () => apiFetch<{ combos: BudgetCombo[] }>(`/api/restaurants/combos?tier=${comboTier}`),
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

  const regionalRestaurants = (restData?.restaurants || []).filter((r) => r.region !== MULTI_CUISINE_REGION);
  const multiCuisineRestaurants = (restData?.restaurants || []).filter((r) => r.region === MULTI_CUISINE_REGION);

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
        title: res.locked ? 'Batch filled & locked!' : `+${res.added} orders joined!`,
        description: res.locked
          ? 'Rider assigned & Dijkstra shortest path computed.'
          : `${res.batch.orderCount} orders, 1 rider, 1 trip • Fee ₹${res.batch.feeTier}`,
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

  const handleAddCombo = (combo: BudgetCombo) => {
    const firstItem = combo.items[0];
    if (!firstItem) return;
    setComboId(combo.id);
    addItem(
      {
        id: firstItem.menuItemId,
        restaurantId: combo.restaurantId,
        restaurantName: combo.restaurantName,
        category: 'Budget Combo',
        region: combo.region,
        name: `${combo.title} (Combo)`,
        description: combo.description,
        price: combo.price,
        isVeg: combo.isVeg,
        imageUrl: combo.imageUrl,
        options: [],
      },
      1,
      {},
      combo.price,
    );
    pushToast({
      title: `Added ${combo.title}!`,
      description: `Student combo ${formatINR(combo.price)} (save ₹${combo.originalPrice - combo.price})`,
      variant: 'success',
    });
  };

  const handleJoinBatch = (batch: Batch) => {
    setSelectedSlotDate(batch.slotDate === 'tomorrow' ? 'tomorrow' : 'today');
    setSelectedSlot(batch.slotTime === '12:30 PM' ? '12:30 PM' : '7:00 PM');
    pushToast({
      title: `Selected ${batch.slotDate} ${batch.slotTime} slot`,
      description: 'Add dishes and checkout to join the Main Gate trip.',
      variant: 'success',
    });
    navigate('/app/search');
  };

  const handleReorder = (order: Order) => {
    setItemsDirectly(
      order.items.map((it) => ({
        key: `${it.menuItemId}__reorder`,
        menuItemId: it.menuItemId,
        restaurantId: it.restaurantId,
        restaurantName: it.restaurantName,
        name: it.name,
        isVeg: it.isVeg,
        imageUrl: `/images/dishes/ambur-biryani.webp`,
        unitPrice: it.unitPrice,
        qty: it.qty,
        options: it.options,
      })),
    );
    pushToast({ title: 'Items added to cart!', description: 'Ready to join your Main Gate batch.', variant: 'success' });
    navigate('/app/cart');
  };

  const renderRestaurantCard = (r: Restaurant) => (
    <StaggerItem key={r.id}>
      <Link to={`/app/restaurants/${r.id}`} className="block group h-full">
        <Card className="overflow-hidden hover:border-primary/45 transition-all h-full flex flex-col">
          <div className="relative h-36">
            <FoodImage
              src={r.coverUrl}
              alt={r.name}
              containerClassName="w-full h-full"
              className="group-hover:scale-105 transition-transform duration-300"
              overlayGradient
            />
            <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
              <Badge variant="orange" className="bg-surface/95 text-primary backdrop-blur">
                {r.region}
              </Badge>
            </div>
            <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between text-white">
              <span className="text-[11px] font-bold drop-shadow">{r.priceRange}</span>
              <span className="rounded-full bg-black/75 text-white px-2.5 py-0.5 text-xs font-bold flex items-center gap-1">
                <Star className="h-3 w-3 fill-warning text-warning" />
                {r.rating.toFixed(1)}
              </span>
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
                <MapPin className="h-3.5 w-3.5 text-primary" /> {r.distanceKm ?? 20} km
              </span>
            </div>
          </div>
        </Card>
      </Link>
    </StaggerItem>
  );

  const totalSaved = profileData?.stats?.totalSaved ?? 0;

  return (
    <PageTransition className="space-y-8 pb-8">
      {/* Greeting & Main Gate Savings Banner */}
      <div className="hero-gradient rounded-2xl border border-primary/20 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" />
            {campus?.shortName || 'SMIET'} • {campus?.distanceFromCityKm ?? 24} km • Main Gate Delivery Only
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold mt-1">
            Hey {user?.name?.split(' ')[0] || 'Student'}, hungry?
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Many orders, 1 rider, 1 trip. You&apos;ve saved{' '}
            <span className="font-bold text-success">
              <CountUpNumber value={totalSaved} prefix="₹" />
            </span>{' '}
            on delivery so far!
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {activeOrders.length > 0 && (
            <Button size="sm" variant="secondary" onClick={() => navigate(`/app/orders/${activeOrders[0].id}/track`)}>
              Track Live Order
            </Button>
          )}
          <Button size="sm" onClick={() => navigate('/app/groups')}>
            Bulk / Group Order
          </Button>
        </div>
      </div>

      {/* Campus Slots (ONLY 12:30 PM & 7:00 PM — Today & Tomorrow with Cutoff) */}
      <section aria-labelledby="slot-heading" className="space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 id="slot-heading" className="font-display text-lg font-bold flex items-center gap-2">
            <Clock className="h-4 w-4 text-primary" />
            Main Gate Delivery Slots (Cutoff: 45 min prior)
          </h2>
          <Link to="/app/offers" className="text-xs font-bold text-primary hover:underline">
            View My Vouchers →
          </Link>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {slotsLoading
            ? [1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-24" />)
            : (slotsData?.slots || []).map((slot) => {
                const isSelected =
                  selectedSlot === slot.slotTime && selectedSlotDate === slot.slotDate;
                return (
                  <button
                    key={`${slot.slotDate}-${slot.slotTime}`}
                    disabled={!slot.isOpen}
                    onClick={() => {
                      setSelectedSlotDate(slot.slotDate);
                      setSelectedSlot(slot.slotTime);
                    }}
                    className={cn(
                      'rounded-2xl border p-3.5 text-left transition-all',
                      !slot.isOpen
                        ? 'opacity-55 cursor-not-allowed border-border bg-muted/40'
                        : isSelected
                          ? 'border-primary bg-primary/10 ring-1 ring-primary cursor-pointer'
                          : 'border-border bg-surface hover:border-primary/40 cursor-pointer',
                    )}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-display font-bold text-sm">
                        {slot.slotDate === 'today' ? 'Today' : 'Tomorrow'} • {slot.slotTime}
                      </span>
                      <Badge
                        variant={
                          slot.status === 'CLOSED'
                            ? 'danger'
                            : slot.status === 'FILLING'
                              ? 'orange'
                              : 'success'
                        }
                      >
                        {slot.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1.5">
                      {slot.batch
                        ? `${slot.batch.orderCount}/${slot.batch.capacity} in • ₹${slot.batch.feeTier} tier`
                        : slot.isOpen
                          ? 'Start batch at ₹49'
                          : 'Cutoff passed'}
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Cutoff: {new Date(slot.cutoffAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </button>
                );
              })}
        </div>
      </section>

      {/* Live Filling Batches */}
      <section aria-labelledby="live-batches-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="live-batches-heading" className="font-display text-lg font-bold flex items-center gap-2">
            <Flame className="h-4 w-4 text-primary" />
            Live Filling Batches — {campus?.shortName}
          </h2>
          <Link to="/app/rider" className="text-xs font-bold text-primary hover:underline">
            Rider Earnings View →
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
            <p className="font-display font-bold">No batches currently filling for this college</p>
            <p className="text-xs text-muted-foreground">
              Place an order to open the next {selectedSlotDate} {selectedSlot} Main Gate batch!
            </p>
          </Card>
        ) : (
          <div className="flex gap-4 overflow-x-auto pb-2 snap-x">
            {openBatches.map((batch) => (
              <div key={batch.id} className="min-w-[300px] sm:min-w-[360px] flex-1 snap-start">
                <LiveBatchCard
                  batch={batch}
                  onJoin={handleJoinBatch}
                  onSimulateJoin={handleSimulatePeers}
                  simulating={simulatingBatchId === batch.id}
                  isSelected={batch.slotTime === selectedSlot && batch.slotDate === selectedSlotDate}
                />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Student Budget Combos (Under ₹99 / ₹149 / ₹199) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 className="font-display text-lg font-bold">Student Budget Combos</h2>
            <p className="text-xs text-muted-foreground">Server-priced ready meals — tap once to add to cart</p>
          </div>
          <div className="flex gap-1.5">
            {BUDGET_TIERS.map((tier) => (
              <button
                key={tier}
                onClick={() => setComboTier(tier)}
                className={cn(
                  'rounded-full border px-3.5 py-1.5 text-xs font-bold cursor-pointer transition-colors',
                  comboTier === tier
                    ? 'bg-primary text-white border-primary'
                    : 'bg-surface border-border hover:border-primary/40',
                )}
              >
                Under ₹{tier}
              </button>
            ))}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {(combosData?.combos || []).slice(0, 6).map((combo) => (
            <Card key={combo.id} className="p-3.5 flex gap-3 items-center hover:border-primary/45 transition-all">
              <FoodImage
                src={combo.imageUrl}
                alt={combo.title}
                containerClassName="w-24 h-24 rounded-xl shrink-0"
              />
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center gap-1.5">
                  <VegMarker isVeg={combo.isVeg} />
                  <Badge variant="orange" className="text-[10px] py-0">{combo.region}</Badge>
                </div>
                <h3 className="font-display font-bold text-sm truncate">{combo.title}</h3>
                <p className="text-[11px] text-muted-foreground truncate">{combo.restaurantName}</p>
                <div className="flex items-center justify-between pt-1">
                  <div>
                    <span className="font-display font-extrabold text-sm text-primary">{formatINR(combo.price)}</span>
                    <span className="text-[11px] line-through text-muted-foreground ml-1.5">
                      {formatINR(combo.originalPrice)}
                    </span>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => handleAddCombo(combo)}>
                    <Plus className="h-3.5 w-3.5" /> Add
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* Explore by Regional Tamil Nadu Cuisine */}
      <section className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 className="font-display text-lg font-bold">Explore by Region — Tamil Nadu Classics</h2>
            <p className="text-xs text-muted-foreground">Tap a region to filter restaurants and dishes</p>
          </div>
          {activeRegion !== 'All' && (
            <Button size="sm" variant="ghost" onClick={() => setActiveRegion('All')}>
              Clear region ({activeRegion})
            </Button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {TN_REGIONS.map((reg) => {
            const active = activeRegion === reg.id;
            return (
              <button
                key={reg.id}
                onClick={() => setActiveRegion(active ? 'All' : reg.id)}
                className={cn(
                  'rounded-2xl border p-3 text-left transition-all cursor-pointer',
                  active
                    ? 'border-primary bg-primary/10 ring-1 ring-primary'
                    : 'border-border bg-surface hover:border-primary/40',
                )}
              >
                <p className="font-display font-bold text-sm" style={{ color: active ? undefined : reg.accent }}>
                  {reg.label}
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5 line-clamp-1">{reg.subtitle}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Quick Reorder */}
      {pastOrders.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-bold flex items-center gap-2">
            <RotateCcw className="h-4 w-4 text-primary" /> Quick Reorder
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

      {/* Restaurants: Chennai set / Trichy set toggle */}
      <section className="space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <h2 className="font-display text-lg font-bold flex items-center gap-2">
            <Utensils className="h-4 w-4 text-primary" />
            Tamil Nadu Regional Restaurants
          </h2>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCitySet('chennai')}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-xs font-bold border cursor-pointer',
                citySet === 'chennai' ? 'bg-primary text-white border-primary' : 'bg-surface border-border',
              )}
            >
              Chennai Set (10)
            </button>
            <button
              onClick={() => setCitySet('trichy')}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-xs font-bold border cursor-pointer',
                citySet === 'trichy' ? 'bg-primary text-white border-primary' : 'bg-surface border-border',
              )}
            >
              Trichy Set (6)
            </button>
          </div>
        </div>

        {restLoading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => <Skeleton key={i} className="h-60" />)}
          </div>
        ) : regionalRestaurants.length === 0 && activeRegion !== MULTI_CUISINE_REGION ? (
          <Card className="p-6 text-center space-y-2">
            <p className="font-display font-bold">No regional kitchens match &ldquo;{activeRegion}&rdquo;</p>
            <Button size="sm" variant="outline" onClick={() => setActiveRegion('All')}>
              Show all regions
            </Button>
          </Card>
        ) : (
          <StaggerList className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {regionalRestaurants.map(renderRestaurantCard)}
          </StaggerList>
        )}

        {/* Separate Multi-cuisine section (NOT mixed with TN regional ones) */}
        {(multiCuisineRestaurants.length > 0 || activeRegion === 'All' || activeRegion === MULTI_CUISINE_REGION) && (
          <div className="pt-4 border-t border-border space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold flex items-center gap-2">
                  <Globe className="h-4 w-4 text-primary" />
                  Multi-Cuisine, Cafes &amp; Bakeries
                </h2>
                <p className="text-xs text-muted-foreground">
                  North Indian, Chinese, snacks, desserts &amp; bakery — kept separate from TN regional sections
                </p>
              </div>
              <Button
                size="sm"
                variant={activeRegion === MULTI_CUISINE_REGION ? 'primary' : 'outline'}
                onClick={() =>
                  setActiveRegion(activeRegion === MULTI_CUISINE_REGION ? 'All' : MULTI_CUISINE_REGION)
                }
              >
                {activeRegion === MULTI_CUISINE_REGION ? 'Showing Multi-Cuisine' : 'Filter Multi-Cuisine'}
              </Button>
            </div>
            <StaggerList className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {multiCuisineRestaurants.map(renderRestaurantCard)}
            </StaggerList>
          </div>
        )}
      </section>
    </PageTransition>
  );
};
