import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  CreditCard,
  Loader2,
  MapPin,
  Minus,
  Plus,
  Sparkles,
  Tag,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ALGO_CONSTANTS, COUPONS, SLOT_TIMES, type DeliveryMode, type PaymentMethod } from '@shared/constants';
import type { Batch, DropPoint } from '@shared/types';
import { LiveBatchCard, SteppedFeeTierBar } from '@/components/batch/BatchWidgets';
import { EmptyIllustration, VegMarker } from '@/components/illustrations/CampusPoolArt';
import { PageTransition } from '@/components/motion/MotionPrimitives';
import { Badge, Button, Card, Input } from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/api';
import { cn, formatINR } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { useCartStore } from '@/store/useCartStore';

export const CartCheckoutPage: React.FC = () => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { campus, profile, selectedSlot, setSelectedSlot, pushToast } = useAppStore();
  const { items, notes, couponCode, redeemPoints, updateQty, removeItem, setNotes, setCouponCode, setRedeemPoints, clearCart } =
    useCartStore();

  const campusId = campus?.id || 'campus-1';

  const [mode, setMode] = useState<DeliveryMode>('POOL');
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [dropPointId, setDropPointId] = useState<string | null>(null);
  const [couponInput, setCouponInput] = useState(couponCode || '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [splitUsernames, setSplitUsernames] = useState<string[]>([]);
  const [splitInput, setSplitInput] = useState('');
  const [simulating, setSimulating] = useState(false);

  const [paying, setPaying] = useState(false);
  const [successOrderId, setSuccessOrderId] = useState<string | null>(null);

  const { data: batchesData } = useQuery({
    queryKey: ['batches', campusId],
    queryFn: () => apiFetch<{ batches: Batch[] }>(`/api/batches?campus=${campusId}`),
    refetchInterval: 4000,
  });

  const { data: dpData } = useQuery({
    queryKey: ['drop-points', campusId],
    queryFn: () => apiFetch<{ dropPoints: DropPoint[] }>(`/api/campuses/${campusId}/drop-points`),
  });

  const dropPoints = dpData?.dropPoints || [];
  const effectiveDropPointId = dropPointId === 'DOOR' ? null : dropPointId ?? dropPoints[0]?.id ?? null;

  const openBatches = (batchesData?.batches || []).filter((b) => b.status === 'OPEN');
  const activeBatch = useMemo(() => {
    if (selectedBatchId) {
      const found = openBatches.find((b) => b.id === selectedBatchId);
      if (found) return found;
    }
    return openBatches.find((b) => b.slotTime === selectedSlot) ?? openBatches[0] ?? null;
  }, [openBatches, selectedBatchId, selectedSlot]);

  const currentBatchCount = activeBatch ? activeBatch.orderCount : 0;
  const projectedCount = mode === 'SOLO' ? 1 : currentBatchCount + 1;
  const projectedTierFee =
    mode === 'SOLO'
      ? Math.round(ALGO_CONSTANTS.BASE_FEE * ALGO_CONSTANTS.SOLO_MULTIPLIER)
      : projectedCount / 10 >= 0.8
        ? 9
        : projectedCount / 10 >= 0.6
          ? 19
          : projectedCount / 10 >= 0.4
            ? 29
            : projectedCount / 10 >= 0.2
              ? 39
              : 49;

  const dropDiscount = mode !== 'SOLO' && effectiveDropPointId ? 5 : 0;
  const deliveryFee = Math.max(0, projectedTierFee - dropDiscount);
  const subtotal = items.reduce((acc, it) => acc + it.unitPrice * it.qty, 0);
  const tax = Math.round(subtotal * ALGO_CONSTANTS.TAX_RATE);

  const couponObj = couponCode ? COUPONS[couponCode.toUpperCase()] : undefined;
  const couponDisc = couponObj && subtotal >= couponObj.minSubtotal ? couponObj.discountFlat : 0;
  const pointsDisc = Math.min(Math.floor(redeemPoints / 10), Math.floor(subtotal * 0.5));
  const totalDiscount = couponDisc + pointsDisc;
  const grandTotal = Math.max(0, subtotal + tax + deliveryFee - totalDiscount);

  const handleSimulatePeers = async (batchId: string) => {
    setSimulating(true);
    try {
      const res = await apiFetch<{ added: number; locked: boolean; batch: Batch }>(
        `/api/batches/${batchId}/simulate-join`,
        { method: 'POST', body: JSON.stringify({ count: 2 }) },
      );
      qc.invalidateQueries({ queryKey: ['batches'] });
      pushToast({
        title: res.locked ? 'Batch filled & locked!' : `+${res.added} peers joined batch!`,
        description: `Delivery tier dropped to ₹${res.batch.feeTier}`,
        variant: 'success',
      });
    } catch {
      // ignore
    } finally {
      setSimulating(false);
    }
  };

  const handleApplyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    const match = COUPONS[code];
    if (!match) {
      pushToast({ title: 'Invalid coupon', description: 'Try CAMPUS20, FIRSTPOOL, or HOSTEL50', variant: 'warning' });
      return;
    }
    if (subtotal < match.minSubtotal) {
      pushToast({ title: `Add ₹${match.minSubtotal - subtotal} more for ${code}`, variant: 'warning' });
      return;
    }
    setCouponCode(code);
    pushToast({ title: `Coupon ${code} applied!`, description: `Saved ₹${match.discountFlat}`, variant: 'success' });
  };

  const handlePlaceOrder = async () => {
    setPaying(true);
    try {
      // Simulate brief payment gateway animation
      await new Promise((r) => setTimeout(r, 950));
      const splitCount = splitUsernames.length + 1;
      const perPerson = Number((grandTotal / splitCount).toFixed(2));
      const splits =
        splitUsernames.length > 0
          ? ['You', ...splitUsernames].map((u) => ({ username: u, amount: perPerson }))
          : [];

      const res = await apiFetch<{ order: { id: string } }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          items: items.map((i) => ({ menuItemId: i.menuItemId, qty: i.qty, options: i.options })),
          campusId,
          slotTime: activeBatch?.slotTime || selectedSlot,
          mode,
          batchId: mode === 'SOLO' ? null : activeBatch?.id ?? null,
          dropPointId: effectiveDropPointId,
          couponCode,
          redeemPoints,
          paymentMethod,
          notes: notes || null,
          splits,
        }),
      });

      clearCart();
      qc.invalidateQueries({ queryKey: ['orders'] });
      qc.invalidateQueries({ queryKey: ['batches'] });
      qc.invalidateQueries({ queryKey: ['profile'] });
      setSuccessOrderId(res.order.id);
      pushToast({ title: 'Order placed!', description: 'Tracking your Campus Pool batch live.', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Checkout failed',
        description: err instanceof Error ? err.message : 'Please check your cart',
        variant: 'danger',
      });
    } finally {
      setPaying(false);
    }
  };

  if (successOrderId) {
    return (
      <PageTransition className="max-w-lg mx-auto py-12 text-center space-y-5">
        <motion.div
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 18 }}
          className="mx-auto h-20 w-20 rounded-full bg-success/15 text-success flex items-center justify-center"
        >
          <CheckCircle2 className="h-11 w-11" />
        </motion.div>
        <h1 className="font-display text-3xl font-extrabold">Order Confirmed!</h1>
        <p className="text-sm text-muted-foreground">
          You saved <strong className="text-success">{formatINR(78 - deliveryFee)}</strong> on delivery by pooling with campus students.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Button size="lg" onClick={() => navigate(`/app/orders/${successOrderId}/track`)}>
            Track Live Batch & Map
          </Button>
          <Button size="lg" variant="outline" onClick={() => navigate('/app')}>
            Back to Home
          </Button>
        </div>
      </PageTransition>
    );
  }

  if (items.length === 0) {
    return (
      <PageTransition className="py-12">
        <Card className="max-w-md mx-auto p-8 text-center space-y-4">
          <EmptyIllustration icon="cart" />
          <h1 className="font-display text-xl font-extrabold">Your Campus Pool cart is empty</h1>
          <p className="text-xs text-muted-foreground">
            Browse restaurants near {campus?.shortName || 'your campus'} and join a batch to unlock ₹9 delivery.
          </p>
          <Button onClick={() => navigate('/app')}>Explore Restaurants</Button>
        </Card>
      </PageTransition>
    );
  }

  return (
    <PageTransition className="space-y-6 pb-10">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="font-display text-2xl font-extrabold">Cart & Pooled Checkout</h1>
        <Button size="sm" variant="ghost" className="text-danger" onClick={clearCart}>
          <Trash2 className="h-4 w-4" /> Clear Cart
        </Button>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left Column: Items, Mode, Batch Picker, Drop Point, Split Bill */}
        <div className="lg:col-span-7 space-y-5">
          {/* Items Review */}
          <Card className="p-5 space-y-3.5">
            <h2 className="font-display font-bold text-base">Order Items ({items.length})</h2>
            <div className="divide-y divide-border">
              {items.map((it) => (
                <div key={it.key} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <VegMarker isVeg={it.isVeg} />
                      <p className="font-semibold text-sm truncate">{it.name}</p>
                    </div>
                    <p className="text-[11px] text-muted-foreground">{it.restaurantName}</p>
                    {Object.values(it.options).flat().length > 0 && (
                      <p className="text-[11px] text-primary mt-0.5">
                        {Object.values(it.options).flat().join(', ')}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="inline-flex items-center gap-2 rounded-full border border-border px-2 py-0.5 text-xs font-bold">
                      <button onClick={() => updateQty(it.key, -1)} aria-label="Decrease" className="p-0.5 cursor-pointer">
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span>{it.qty}</span>
                      <button onClick={() => updateQty(it.key, 1)} aria-label="Increase" className="p-0.5 cursor-pointer">
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <span className="font-bold text-sm w-14 text-right">{formatINR(it.unitPrice * it.qty)}</span>
                    <button onClick={() => removeItem(it.key)} aria-label="Remove item" className="text-muted-foreground hover:text-danger">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <Input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add kitchen or drop-off note (e.g., call at hostel gate)..."
            />
          </Card>

          {/* Delivery Mode Radio Cards */}
          <Card className="p-5 space-y-3.5">
            <h2 className="font-display font-bold text-base">Choose Delivery Mode</h2>
            <div className="grid sm:grid-cols-3 gap-2.5">
              {(
                [
                  { id: 'POOL', title: 'Pool Delivery', sub: `Cheapest • ₹${Math.max(0, projectedTierFee - 5)}`, badge: 'Best Value' },
                  { id: 'NEXT_BATCH', title: 'Next Slot Batch', sub: 'Guaranteed next window', badge: 'Flexible' },
                  { id: 'SOLO', title: 'Solo Priority', sub: 'Direct trip • ₹78', badge: 'No Pooling' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={cn(
                    'rounded-2xl border p-3.5 text-left transition-all cursor-pointer',
                    mode === m.id ? 'border-primary bg-primary/10 ring-1 ring-primary' : 'border-border hover:border-primary/40',
                  )}
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className="font-display font-bold text-sm">{m.title}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">{m.sub}</p>
                </button>
              ))}
            </div>
          </Card>

          {/* Batch Picker & Stepped Fee Tier */}
          {mode !== 'SOLO' && (
            <div className="space-y-4">
              <SteppedFeeTierBar
                orderCount={projectedCount}
                capacity={activeBatch?.capacity ?? 10}
                hasDropPoint={Boolean(effectiveDropPointId)}
              />

              <Card className="p-5 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h2 className="font-display font-bold text-base">Select Slot & Open Batch</h2>
                  <div className="flex gap-1.5">
                    {SLOT_TIMES.map((s) => (
                      <button
                        key={s}
                        onClick={() => setSelectedSlot(s)}
                        className={cn(
                          'rounded-full px-2.5 py-1 text-[11px] font-bold border cursor-pointer',
                          selectedSlot === s ? 'bg-primary text-white border-primary' : 'border-border',
                        )}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                {activeBatch ? (
                  <LiveBatchCard
                    batch={activeBatch}
                    isSelected
                    onSimulateJoin={handleSimulatePeers}
                    simulating={simulating}
                  />
                ) : (
                  <div className="rounded-xl border border-dashed border-primary/40 bg-primary/5 p-4 text-xs">
                    No open batch yet for <strong>{selectedSlot}</strong>. Placing this order will automatically open a fresh batch for your campus!
                  </div>
                )}
              </Card>
            </div>
          )}

          {/* Drop Point Selector */}
          <Card className="p-5 space-y-3">
            <h2 className="font-display font-bold text-base flex items-center gap-2">
              <MapPin className="h-4 w-4 text-primary" />
              Campus Drop Point
            </h2>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {dropPoints.map((dp) => {
                const selected = effectiveDropPointId === dp.id;
                return (
                  <button
                    key={dp.id}
                    type="button"
                    onClick={() => setDropPointId(dp.id)}
                    className={cn(
                      'rounded-xl border p-3 text-left transition-all cursor-pointer',
                      selected ? 'border-primary bg-primary/10' : 'border-border hover:border-primary/40',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-xs">{dp.name}</span>
                      <Badge variant="success">-₹{dp.discount}</Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">{dp.landmark}</p>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setDropPointId('DOOR')}
                className={cn(
                  'rounded-xl border p-3 text-left transition-all cursor-pointer',
                  dropPointId === 'DOOR' ? 'border-primary bg-primary/10' : 'border-border hover:border-primary/40',
                )}
              >
                <span className="font-display font-bold text-xs">Hostel Door Delivery</span>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {profile?.hostel || 'Hostel'} • Rm {profile?.room || '101'} (no drop-point discount)
                </p>
              </button>
            </div>
          </Card>

          {/* Split Bill */}
          <Card className="p-5 space-y-3">
            <h2 className="font-display font-bold text-base flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              Split Bill with Hostel-mates (Optional)
            </h2>
            <div className="flex gap-2">
              <Input
                value={splitInput}
                onChange={(e) => setSplitInput(e.target.value)}
                placeholder="Enter friend's username or name (e.g. priya.nair)"
              />
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  const val = splitInput.trim();
                  if (val && !splitUsernames.includes(val)) {
                    setSplitUsernames([...splitUsernames, val]);
                    setSplitInput('');
                  }
                }}
              >
                Invite
              </Button>
            </div>
            {splitUsernames.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>You (Host)</span>
                  <span className="text-success">
                    {formatINR(grandTotal / (splitUsernames.length + 1))} • Paid
                  </span>
                </div>
                {splitUsernames.map((u) => (
                  <div key={u} className="flex items-center justify-between text-xs">
                    <span>@{u}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-warning font-semibold">
                        {formatINR(grandTotal / (splitUsernames.length + 1))} • Pending
                      </span>
                      <button
                        onClick={() => setSplitUsernames(splitUsernames.filter((x) => x !== u))}
                        className="text-danger text-[11px]"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Right Column: Coupons, Bill Summary, Payment */}
        <div className="lg:col-span-5 space-y-5">
          <Card className="p-5 space-y-4 sticky top-6">
            <h2 className="font-display font-bold text-lg">Bill Summary</h2>

            {/* Coupons */}
            <div className="space-y-2">
              <div className="flex gap-2">
                <Input
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="Promo code (CAMPUS20 / FIRSTPOOL)"
                />
                <Button type="button" variant="outline" onClick={handleApplyCoupon}>
                  Apply
                </Button>
              </div>
              {couponCode && (
                <div className="flex items-center justify-between rounded-xl bg-success/10 px-3 py-1.5 text-xs font-semibold text-success">
                  <span className="flex items-center gap-1">
                    <Tag className="h-3.5 w-3.5" /> {couponCode} applied (-₹{couponDisc})
                  </span>
                  <button onClick={() => { setCouponCode(null); setCouponInput(''); }} className="underline">
                    Remove
                  </button>
                </div>
              )}
            </div>

            {/* Reward Points Toggle */}
            {(profile?.points ?? 0) >= 50 && (
              <label className="flex items-center justify-between rounded-xl border border-border p-3 text-xs cursor-pointer">
                <div>
                  <p className="font-bold flex items-center gap-1">
                    <Sparkles className="h-3.5 w-3.5 text-primary" /> Use Reward Points ({profile?.points} pts)
                  </p>
                  <p className="text-muted-foreground">10 pts = ₹1 off (save up to ₹{Math.floor((profile?.points ?? 0) / 10)})</p>
                </div>
                <input
                  type="checkbox"
                  checked={redeemPoints > 0}
                  onChange={(e) => setRedeemPoints(e.target.checked ? profile?.points ?? 0 : 0)}
                  className="h-4 w-4 accent-[#FC8019]"
                />
              </label>
            )}

            {/* Breakdown */}
            <div className="space-y-2 text-sm border-t border-border pt-3">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Item Subtotal</span>
                <span className="font-semibold">{formatINR(subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Taxes & Packaging (5%)</span>
                <span className="font-semibold">{formatINR(tax)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  Delivery Fee {mode !== 'SOLO' ? '(Pooled)' : '(Solo)'}
                </span>
                <span className="font-semibold">
                  {mode !== 'SOLO' && <span className="line-through text-muted-foreground mr-1.5">₹78</span>}
                  <span className="text-success font-bold">{formatINR(deliveryFee)}</span>
                </span>
              </div>
              {totalDiscount > 0 && (
                <div className="flex justify-between text-success">
                  <span>Coupons & Points</span>
                  <span className="font-bold">-{formatINR(totalDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-display font-extrabold border-t border-border pt-2.5">
                <span>To Pay</span>
                <span>{formatINR(grandTotal)}</span>
              </div>
            </div>

            {/* Payment Method */}
            <div className="space-y-2 pt-2 border-t border-border">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Payment Method</p>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'UPI', label: 'UPI (GPay/PhonePe)', icon: Wallet },
                    { id: 'CARD', label: 'Debit / Credit Card', icon: CreditCard },
                    { id: 'WALLET', label: 'Campus Wallet', icon: Wallet },
                    { id: 'COD', label: 'Cash on Delivery', icon: Wallet },
                  ] as const
                ).map((pm) => (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setPaymentMethod(pm.id)}
                    className={cn(
                      'rounded-xl border p-2.5 text-left text-xs font-semibold flex items-center gap-2 cursor-pointer',
                      paymentMethod === pm.id ? 'border-primary bg-primary/10 text-primary' : 'border-border',
                    )}
                  >
                    <pm.icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{pm.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <Button size="lg" className="w-full" disabled={paying} onClick={handlePlaceOrder}>
              {paying ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Processing Payment...
                </>
              ) : (
                `Pay ${formatINR(grandTotal)} & Join Pool`
              )}
            </Button>
          </Card>
        </div>
      </div>
    </PageTransition>
  );
};
