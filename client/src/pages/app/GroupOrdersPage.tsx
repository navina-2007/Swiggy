import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Copy, Lock, PartyPopper, Plus, Share2, Trash2, Users } from 'lucide-react';
import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BULK_DISCOUNT_TIERS, SLOT_TIMES } from '@shared/constants';
import type { GroupCart, MenuItem, Restaurant } from '@shared/types';
import { EmptyIllustration, VegMarker } from '@/components/illustrations/CampusPoolArt';
import { PageTransition } from '@/components/motion/MotionPrimitives';
import { Badge, Button, Card, Input, Modal, Skeleton } from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/api';
import { formatINR } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { useCartStore } from '@/store/useCartStore';

const OCCASIONS = ['Hostel Room Feast', 'Department Event', 'Club Meeting', 'Exam Night', 'Birthday'];

export const GroupOrdersPage: React.FC = () => {
  const { code } = useParams<{ code?: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { campus, pushToast, setSelectedSlot, setSelectedSlotDate } = useAppStore();
  const setCartItems = useCartStore((s) => s.setItemsDirectly);

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [occasion, setOccasion] = useState('Hostel Room Feast');
  const [slotDate, setSlotDate] = useState<'today' | 'tomorrow'>('today');
  const [slotTime, setSlotTime] = useState<'12:30 PM' | '7:00 PM'>('7:00 PM');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [addDishOpen, setAddDishOpen] = useState(false);
  const [dishSearch, setDishSearch] = useState('');

  const { data: listData, isLoading: listLoading } = useQuery({
    queryKey: ['group-carts'],
    queryFn: () => apiFetch<{ groupCarts: GroupCart[] }>('/api/group-carts'),
    enabled: !code,
  });

  const { data: detailData, isLoading: detailLoading } = useQuery({
    queryKey: ['group-cart', code],
    queryFn: () => apiFetch<{ groupCart: GroupCart }>(`/api/group-carts/${code}`),
    enabled: Boolean(code),
    refetchInterval: 4000,
  });

  const { data: menuSearch } = useQuery({
    queryKey: ['group-dish-search', dishSearch],
    queryFn: () =>
      apiFetch<{ dishes: MenuItem[]; restaurants: Restaurant[] }>(
        `/api/search?q=${encodeURIComponent(dishSearch)}`,
      ),
    enabled: addDishOpen,
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ groupCart: GroupCart }>('/api/group-carts', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim() || `${occasion}`,
          occasion,
          slotDate,
          slotTime,
          campusId: campus?.id || 'campus-1',
        }),
      });
      setCreateOpen(false);
      setTitle('');
      qc.invalidateQueries({ queryKey: ['group-carts'] });
      pushToast({ title: 'Group/Bulk order created!', description: `Invite code: ${res.groupCart.inviteCode}`, variant: 'success' });
      navigate(`/app/groups/${res.groupCart.inviteCode}`);
    } catch (err) {
      pushToast({ title: 'Error', description: err instanceof Error ? err.message : 'Failed', variant: 'danger' });
    }
  };

  const handleAddItem = async (dish: MenuItem, qty = 1) => {
    if (!code) return;
    try {
      await apiFetch(`/api/group-carts/${code}/items`, {
        method: 'POST',
        body: JSON.stringify({ menuItemId: dish.id, qty, options: {} }),
      });
      qc.invalidateQueries({ queryKey: ['group-cart', code] });
      pushToast({ title: `Added ${qty}x ${dish.name}`, variant: 'success' });
      setAddDishOpen(false);
    } catch (err) {
      pushToast({ title: 'Cannot add item', description: err instanceof Error ? err.message : '', variant: 'warning' });
    }
  };

  const handleRemoveItem = async (itemId: string) => {
    if (!code) return;
    await apiFetch(`/api/group-carts/${code}/items/${itemId}`, { method: 'DELETE' });
    qc.invalidateQueries({ queryKey: ['group-cart', code] });
  };

  const handleLockAndCheckout = async (gc: GroupCart) => {
    try {
      if (gc.status === 'OPEN') {
        await apiFetch(`/api/group-carts/${gc.id}/lock`, { method: 'POST' });
      }
      setSelectedSlotDate(gc.slotDate === 'tomorrow' ? 'tomorrow' : 'today');
      setSelectedSlot(gc.slotTime === '12:30 PM' ? '12:30 PM' : '7:00 PM');
      setCartItems(
        gc.items.map((it) => ({
          key: `${it.menuItemId}__gc_${it.id}`,
          menuItemId: it.menuItemId,
          restaurantId: it.restaurantId,
          restaurantName: it.restaurantName,
          name: `${it.menuItemName} (${it.memberLabel})`,
          isVeg: it.isVeg,
          imageUrl: '/images/dishes/ambur-biryani.webp',
          unitPrice: it.unitPrice,
          qty: it.qty,
          options: it.options,
        })),
      );
      pushToast({ title: 'Group cart locked & loaded into checkout!', variant: 'success' });
      navigate('/app/cart');
    } catch (err) {
      pushToast({ title: 'Could not lock group cart', description: err instanceof Error ? err.message : '', variant: 'danger' });
    }
  };

  if (code) {
    const gc = detailData?.groupCart;
    if (detailLoading) return <Skeleton className="h-64" />;
    if (!gc) {
      return (
        <Card className="p-8 text-center space-y-3">
          <p className="font-display font-bold">Group order &ldquo;{code}&rdquo; not found</p>
          <Button onClick={() => navigate('/app/groups')}>Back to Group / Bulk Orders</Button>
        </Card>
      );
    }

    const total = gc.items.reduce((a, b) => a + b.unitPrice * b.qty, 0);
    const bulkDiscountAmt = Math.round((total * gc.bulkDiscountPct) / 100);
    const shareUrl = `${window.location.origin}/app/groups/${gc.inviteCode}`;

    return (
      <PageTransition className="space-y-5 pb-10">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <button
            onClick={() => navigate('/app/groups')}
            className="text-xs font-bold text-muted-foreground hover:text-primary cursor-pointer"
          >
            ← All Group / Bulk Orders
          </button>
          <Badge variant={gc.status === 'OPEN' ? 'orange' : 'success'}>{gc.status}</Badge>
        </div>

        <Card className="p-6 hero-gradient border-primary/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <Badge variant="orange" className="mb-2">
              <PartyPopper className="h-3.5 w-3.5" /> {gc.occasion} • {gc.slotDate} {gc.slotTime}
            </Badge>
            <h1 className="font-display text-2xl font-extrabold">{gc.title}</h1>
            <p className="text-xs text-muted-foreground mt-1">
              Invite Code: <span className="font-mono font-bold text-primary">{gc.inviteCode}</span> • Counts as 1 batch entry, shares the same rider &amp; trip
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                navigator.clipboard?.writeText(shareUrl);
                pushToast({ title: 'Invite link copied!', variant: 'success' });
              }}
            >
              <Share2 className="h-3.5 w-3.5" /> Copy Invite
            </Button>
            {gc.status === 'OPEN' && (
              <Button size="sm" onClick={() => setAddDishOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Add Items
              </Button>
            )}
          </div>
        </Card>

        {gc.bulkDiscountPct > 0 && (
          <div className="rounded-2xl border border-success/40 bg-success/10 p-4 flex items-start gap-3 text-xs">
            <AlertTriangle className="h-5 w-5 text-success shrink-0" />
            <div>
              <p className="font-bold text-success">
                Bulk Tier Active: {gc.bulkDiscountPct}% off ({gc.totalItems} items = -{formatINR(bulkDiscountAmt)})
              </p>
              <p className="text-muted-foreground mt-0.5">
                Larger prep-time warning: expect +{gc.bulkExtraPrepMin} min extra kitchen preparation.
              </p>
            </div>
          </div>
        )}

        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-lg">Shared Cart ({gc.totalItems} total items)</h2>
            <div className="text-right">
              <span className="font-display font-extrabold text-xl text-primary">
                {formatINR(total - bulkDiscountAmt)}
              </span>
              {bulkDiscountAmt > 0 && (
                <p className="text-[11px] line-through text-muted-foreground">{formatINR(total)}</p>
              )}
            </div>
          </div>

          {gc.items.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4 text-center">No dishes added yet.</p>
          ) : (
            <div className="divide-y divide-border">
              {gc.items.map((it) => (
                <div key={it.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <VegMarker isVeg={it.isVeg} />
                      <span className="font-semibold text-sm">
                        {it.qty}x {it.menuItemName}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Added by <strong>{it.memberLabel}</strong> • {it.restaurantName}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-sm">{formatINR(it.unitPrice * it.qty)}</span>
                    {gc.status === 'OPEN' && (gc.isHost || it.isSelf) && (
                      <button onClick={() => handleRemoveItem(it.id)} aria-label="Remove" className="text-danger">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {gc.isHost && gc.items.length > 0 && gc.status !== 'ORDERED' && (
            <Button size="lg" className="w-full" onClick={() => handleLockAndCheckout(gc)}>
              <Lock className="h-4 w-4" />
              Lock &amp; Checkout as 1 Bulk Batch Entry
            </Button>
          )}
        </Card>

        <Modal open={addDishOpen} onOpenChange={setAddDishOpen} title="Add Dish (Single or Bulk)">
          <div className="space-y-4">
            <Input
              value={dishSearch}
              onChange={(e) => setDishSearch(e.target.value)}
              placeholder="Search Ambur biryani, parotta, puffs..."
            />
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {(menuSearch?.dishes || []).slice(0, 12).map((d) => (
                <div key={d.id} className="flex items-center justify-between gap-2 rounded-xl border border-border p-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">{d.name}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {d.restaurantName} • {formatINR(d.price)}
                    </p>
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <Button size="sm" variant="outline" onClick={() => handleAddItem(d, 10)}>+10</Button>
                    <Button size="sm" variant="secondary" onClick={() => handleAddItem(d, 1)}>+1</Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Modal>
      </PageTransition>
    );
  }

  return (
    <PageTransition className="space-y-6 pb-10">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold">Group &amp; Bulk Orders</h1>
          <p className="text-xs text-muted-foreground">
            Hostel rooms, clubs &amp; department events. Bulk discounts: 10+ (5%), 25+ (8%), 50+ (12%).
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" /> New Group / Bulk Cart
        </Button>
      </div>

      <div className="grid sm:grid-cols-3 gap-2.5">
        {BULK_DISCOUNT_TIERS.slice().reverse().map((tier) => (
          <Card key={tier.minItems} className="p-3.5 text-center border-primary/25 bg-primary/5">
            <p className="font-display font-extrabold text-primary">{tier.pct}% OFF</p>
            <p className="text-xs text-muted-foreground">{tier.minItems}+ items • +{tier.extraPrepMin}m prep</p>
          </Card>
        ))}
      </div>

      <Card className="p-4 flex flex-col sm:flex-row items-center gap-3">
        <Users className="h-5 w-5 text-primary shrink-0" />
        <Input
          value={joinCodeInput}
          onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
          placeholder="Have an invite code? (Try EXAM700)"
          className="flex-1"
        />
        <Button
          variant="secondary"
          onClick={() => {
            if (joinCodeInput.trim()) navigate(`/app/groups/${joinCodeInput.trim()}`);
          }}
        >
          Open Group Cart
        </Button>
      </Card>

      {listLoading ? (
        <Skeleton className="h-40" />
      ) : (listData?.groupCarts || []).length === 0 ? (
        <Card className="p-8 text-center space-y-3">
          <EmptyIllustration icon="cart" />
          <p className="font-display font-bold">No group or bulk orders yet</p>
          <Button size="sm" onClick={() => setCreateOpen(true)}>Create Your First Group Order</Button>
        </Card>
      ) : (
        <div className="grid sm:grid-cols-2 gap-4">
          {listData?.groupCarts.map((gc) => {
            const total = gc.items.reduce((a, b) => a + b.unitPrice * b.qty, 0);
            return (
              <Card key={gc.id} className="p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="orange">{gc.occasion}</Badge>
                    <Badge variant={gc.status === 'OPEN' ? 'success' : 'neutral'}>{gc.status}</Badge>
                  </div>
                  <h2 className="font-display font-bold text-lg mt-2">{gc.title}</h2>
                  <p className="text-xs text-muted-foreground">
                    {gc.slotDate} {gc.slotTime} • Code: <span className="font-mono font-bold">{gc.inviteCode}</span>
                  </p>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-border">
                  <span className="text-sm font-bold">
                    {gc.totalItems} items • {formatINR(total)}
                    {gc.bulkDiscountPct > 0 && <span className="text-success ml-1">(-{gc.bulkDiscountPct}%)</span>}
                  </span>
                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        navigator.clipboard?.writeText(`${window.location.origin}/app/groups/${gc.inviteCode}`);
                        pushToast({ title: 'Link copied!', variant: 'success' });
                      }}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="sm" onClick={() => navigate(`/app/groups/${gc.inviteCode}`)}>Open</Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={createOpen} onOpenChange={setCreateOpen} title="Create Group / Bulk Order">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label htmlFor="gc-title" className="block text-xs font-bold mb-1.5">Title</label>
            <Input
              id="gc-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="ECE Dept Seminar Biryani Order"
              required
            />
          </div>
          <div>
            <p className="text-xs font-bold mb-1.5">Occasion</p>
            <div className="flex flex-wrap gap-1.5">
              {OCCASIONS.map((o) => (
                <button
                  type="button"
                  key={o}
                  onClick={() => setOccasion(o)}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer ${
                    occasion === o ? 'bg-primary text-white border-primary' : 'border-border'
                  }`}
                >
                  {o}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-xs font-bold mb-1.5">Day</p>
              <div className="grid grid-cols-2 gap-1.5">
                {(['today', 'tomorrow'] as const).map((dt) => (
                  <button
                    type="button"
                    key={dt}
                    onClick={() => setSlotDate(dt)}
                    className={`rounded-xl border py-2 text-xs font-bold capitalize cursor-pointer ${
                      slotDate === dt ? 'bg-charcoal text-white border-charcoal' : 'border-border'
                    }`}
                  >
                    {dt}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-bold mb-1.5">Slot</p>
              <div className="grid grid-cols-2 gap-1.5">
                {SLOT_TIMES.map((s) => (
                  <button
                    type="button"
                    key={s}
                    onClick={() => setSlotTime(s)}
                    className={`rounded-xl border py-2 text-xs font-bold cursor-pointer ${
                      slotTime === s ? 'bg-primary text-white border-primary' : 'border-border'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <Button type="submit" className="w-full">Create &amp; Get Invite Link</Button>
        </form>
      </Modal>
    </PageTransition>
  );
};
