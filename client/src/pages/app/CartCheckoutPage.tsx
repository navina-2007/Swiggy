import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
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
import { Link, useNavigate } from 'react-router-dom';
import {
  ALGO_CONSTANTS,
  BULK_DISCOUNT_TIERS,
  SLOT_TIMES,
  type DeliveryMode,
  type PaymentMethod,
} from '@shared/constants';
import type { Batch, DropPoint } from '@shared/types';
import { LiveBatchCard, SteppedFeeTierBar } from '@/components/batch/BatchWidgets';
import { EmptyIllustration, VegMarker } from '@/components/illustrations/CampusPoolArt';
import { PageTransition } from '@/components/motion/MotionPrimitives';
import { Badge, Button, Card, Input } from '@/components/ui/Primitives';
import { apiFetch, ApiClientError } from '@/lib/api';
import { cn, formatINR } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { useCartStore } from '@/store/useCartStore';

export const CartCheckoutPage: React.FC = () => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const {
    campus,
    profile,
    selectedSlot,
    selectedSlotDate,
    setSelectedSlot,
    setSelectedSlotDate,
    pushToast,
  } = useAppStore();
  const {
    items,
    notes,
    voucherCode,
    redeemPoints,
    comboId,
    updateQty,
    removeItem,
    setNotes,
    setVoucherCode,
    setRedeemPoints,
    clearCart,
  } = useCartStore();

  const campusId = campus?.id || 'campus-1';

  const [mode, setMode] = useState<DeliveryMode>('POOL');
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [voucherInput, setVoucherInput] = useState(voucherCode || '');
  const [appliedVoucherDiscount, setAppliedVoucherDiscount] = useState<number>(0);
  const [validatingVoucher, setValidatingVoucher] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [splitUsernames, setSplitUsernames] = useState<string[]>([]);
  const [splitInput, setSplitInput] = useState('');
  const [simulating, setSimulating] = useState(false);
  const [paying, setPaying] = useState(false);
  const [successOrderId, setSuccessOrderId] = useState<string | null>(null);

  const { data: batchesData } = useQuery({
    queryKey: ['batches', campusId],
    queryFn: () => apiFetch<{ batches: Batch[] }>(`/api/batches?campus=${campusId}`),
    refetchInterval: 5000,
  });

  const { data: dpData } = useQuery({
    queryKey: ['drop-points', campusId],
    queryFn: () => apiFetch<{ dropPoints: DropPoint[] }>(`/api/campuses/${campusId}/drop-points`),
  });

  const { data: slotsData } = useQuery({
    queryKey: ['campus-slots', campusId],
    queryFn: () =>
      apiFetch<{
        slots: Array<{
          slotDate: 'today' | 'tomorrow';
          slotTime: '12:30 PM' | '7:00 PM';
          cutoffAt: string;
          isOpen: boolean;
        }>;
      }>(`/api/campuses/${campusId}/slots`),
  });

  const mainGateDrop = dpData?.dropPoints?.[0] ?? null;
  const slotMeta = (slotsData?.slots || []).find(
    (s) => s.slotDate === selectedSlotDate && s.slotTime === selectedSlot,
  );

  const openBatches = (batchesData?.batches || []).filter((b) => b.status === 'OPEN');
  const activeBatch = useMemo(() => {
    if (selectedBatchId) {
      const found = openBatches.find((b) => b.id === selectedBatchId);
      if (found) return found;
    }
    return (
      openBatches.find((b) => b.slotTime === selectedSlot && b.slotDate === selectedSlotDate) ??
      null
    );
  }, [openBatches, selectedBatchId, selectedSlot, selectedSlotDate]);

  const totalItemQty = items.reduce((acc, it) => acc + it.qty, 0);
  const subtotal = items.reduce((acc, it) => acc + it.unitPrice * it.qty, 0);
  const bulkTier = BULK_DISCOUNT_TIERS.find((t) => totalItemQty >= t.minItems) || null;
  const bulkDiscount = bulkTier ? Math.round((subtotal * bulkTier.pct) / 100) : 0;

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

  const dropDiscount = mode !== 'SOLO' ? ALGO_CONSTANTS.DROP_POINT_DISCOUNT : 0;
  const deliveryFee = Math.max(0, projectedTierFee - dropDiscount);
  const tax = Math.round(Math.max(0, subtotal - bulkDiscount) * ALGO_CONSTANTS.TAX_RATE);
  const pointsDisc = Math.min(Math.floor(redeemPoints / 10), Math.floor(subtotal * 0.5));
  const totalDiscount = bulkDiscount + (voucherCode ? appliedVoucherDiscount : 0) + pointsDisc;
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
        title: res.locked ? 'Batch filled & locked!' : `+${res.added} orders joined!`,
        description: `Fee tier is now ₹${res.batch.feeTier}`,
        variant: 'success',
      });
    } finally {
      setSimulating(false);
    }
  };

  const handleApplyVoucher = async () => {
    const code = voucherInput.trim().toUpperCase();
    if (!code) return;
    setValidatingVoucher(true);
    try {
      const regions = [...new Set(items.map((i) => i.region).filter(Boolean) as string[])];
      const res = await apiFetch<{ code: string; discountAmount: number; title?: string }>(
        '/api/vouchers/validate',
        {
          method: 'POST',
          body: JSON.stringify({
            code,
            subtotal: Math.max(0, subtotal - bulkDiscount),
            campusId,
            totalItems: totalItemQty,
            regions,
          }),
        },
      );
      setVoucherCode(res.code);
      setAppliedVoucherDiscount(res.discountAmount);
      pushToast({
        title: `${res.code} applied!`,
        description: `Saved ${formatINR(res.discountAmount)} (validated server-side)`,
        variant: 'success',
      });
    } catch (err) {
      setVoucherCode(null);
      setAppliedVoucherDiscount(0);
      pushToast({
        title: 'Voucher not applicable',
        description: err instanceof ApiClientError ? err.message : 'Check voucher eligibility',
        variant: 'warning',
      });
    } finally {
      setValidatingVoucher(false);
    }
  };

  const handlePlaceOrder = async () => {
    setPaying(true);
    try {
      await new Promise((r) => setTimeout(r, 700));
      const splitCount = splitUsernames.length + 1;
      const perPerson = Number((grandTotal / splitCount).toFixed(2));
      const splits =
        splitUsernames.length > 0
          ? ['You', ...splitUsernames].map((u) => ({ username: u, amount: perPerson }))
          : [];

      const res = await apiFetch<{ order: { id: string; deliveryFee: number } }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          items: items.map((i) => ({ menuItemId: i.menuItemId, qty: i.qty, options: i.options })),
          campusId,
          slotDate: selectedSlotDate,
          slotTime: selectedSlot,
          mode,
          batchId: mode === 'SOLO' ? null : activeBatch?.id ?? null,
          dropPointId: mainGateDrop?.id ?? null,
          voucherCode: voucherCode || null,
          redeemPoints,
          paymentMethod,
          notes: notes || null,
          splits,
          comboId,
        }),
      });

      clearCart();
      setAppliedVoucherDiscount(0);
      qc.invalidateQueries({ queryKey: ['orders'] });
      qc.invalidateQueries({ queryKey: ['batches'] });
      qc.invalidateQueries({ queryKey: ['vouchers'] });
      qc.invalidateQueries({ queryKey: ['profile'] });
      setSuccessOrderId(res.order.id);
      pushToast({ title: 'Order confirmed!', description: 'Tracking your Main Gate batch live.', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Checkout failed',
        description: err instanceof Error ? err.message : 'Please check your cart or slot cutoff',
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
          Scheduled for <strong>{selectedSlotDate} {selectedSlot}</strong> at your college&apos;s Main Gate.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Button size="lg" onClick={() => navigate(`/app/orders/${successOrderId}/track`)}>
            Track Dijkstra Route &amp; Rider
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
            Browse Tamil Nadu regional kitchens or student budget combos and join your {selectedSlot} batch.
          </p>
          <Button onClick={() => navigate('/app')}>Explore Food</Button>
        </Card>
      </PageTransition>
    );
  }

  return (
    <PageTransition className="space-y-6 pb-10">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="font-display text-2xl font-extrabold">Cart &amp; Pooled Checkout</h1>
        <Button size="sm" variant="ghost" className="text-danger" onClick={clearCart}>
          <Trash2 className="h-4 w-4" /> Clear Cart
        </Button>
      </div>

      {/* Bulk discount & prep-time warning */}
      {bulkTier && (
        <div className="rounded-2xl border border-success/40 bg-success/10 p-4 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-success shrink-0 mt-0.5" />
          <div className="text-xs">
            <p className="font-bold text-success">
              Bulk Order Discount Unlocked: {bulkTier.pct}% off ({totalItemQty} items • -{formatINR(bulkDiscount)})
            </p>
            <p className="text-muted-foreground mt-0.5">
              Larger prep-time warning: please allow ~{bulkTier.extraPrepMin} min extra kitchen prep time. Your bulk order counts as <strong>1 entry</strong> in the batch and shares the same rider &amp; trip.
            </p>
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-5">
          {/* Items */}
          <Card className="p-5 space-y-3.5">
            <h2 className="font-display font-bold text-base">Order Items ({totalItemQty} total)</h2>
            <div className="divide-y divide-border">
              {items.map((it) => (
                <div key={it.key} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <VegMarker isVeg={it.isVeg} />
                      <p className="font-semibold text-sm truncate">{it.name}</p>
                    </div>
                    <p className="text-[11px] text-muted-foreground">{it.restaurantName}</p>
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
              placeholder="Kitchen or Main Gate pickup note..."
            />
          </Card>

          {/* Delivery Mode */}
          <Card className="p-5 space-y-3.5">
            <h2 className="font-display font-bold text-base">Choose Delivery Mode</h2>
            <div className="grid sm:grid-cols-3 gap-2.5">
              {(
                [
                  { id: 'POOL', title: 'Pool Delivery', sub: `Cheapest • ₹${Math.max(0, projectedTierFee - 5)}` },
                  { id: 'NEXT_BATCH', title: 'Preorder Slot', sub: 'Today / Tomorrow slot' },
                  { id: 'SOLO', title: 'Solo Priority', sub: 'Direct trip • ₹78' },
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
                  <p className="font-display font-bold text-sm">{m.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{m.sub}</p>
                </button>
              ))}
            </div>
          </Card>

          {/* Preorder Slot Picker (12:30 PM & 7:00 PM ONLY — Today / Tomorrow) */}
          {mode !== 'SOLO' && (
            <div className="space-y-4">
              <SteppedFeeTierBar orderCount={projectedCount} capacity={activeBatch?.capacity ?? 10} hasDropPoint />

              <Card className="p-5 space-y-3">
                <h2 className="font-display font-bold text-base">Select Slot (Cutoff: 45 min prior)</h2>
                <div className="flex flex-wrap gap-2">
                  {(['today', 'tomorrow'] as const).map((dt) => (
                    <button
                      key={dt}
                      type="button"
                      onClick={() => {
                        setSelectedSlotDate(dt);
                        setSelectedBatchId(null);
                      }}
                      className={cn(
                        'rounded-full px-3.5 py-1.5 text-xs font-bold border capitalize cursor-pointer',
                        selectedSlotDate === dt ? 'bg-charcoal text-white border-charcoal' : 'border-border',
                      )}
                    >
                      {dt}
                    </button>
                  ))}
                  {SLOT_TIMES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        setSelectedSlot(s);
                        setSelectedBatchId(null);
                      }}
                      className={cn(
                        'rounded-full px-3.5 py-1.5 text-xs font-bold border cursor-pointer',
                        selectedSlot === s ? 'bg-primary text-white border-primary' : 'border-border',
                      )}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                {slotMeta && (
                  <p className={cn('text-xs font-semibold', slotMeta.isOpen ? 'text-success' : 'text-danger')}>
                    {slotMeta.isOpen
                      ? `Open — edit/cancel allowed before ${new Date(slotMeta.cutoffAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`
                      : 'Cutoff passed for this slot! Choose tomorrow or the 7:00 PM slot.'}
                  </p>
                )}

                {activeBatch ? (
                  <LiveBatchCard
                    batch={activeBatch}
                    isSelected
                    onSimulateJoin={handleSimulatePeers}
                    simulating={simulating}
                  />
                ) : (
                  <div className="rounded-xl border border-dashed border-primary/40 bg-primary/5 p-4 text-xs">
                    No open batch yet for <strong>{selectedSlotDate} {selectedSlot}</strong>. Placing this order opens a fresh batch exclusively for {campus?.shortName}!
                  </div>
                )}
              </Card>
            </div>
          )}

          {/* Single Campus Main Gate Delivery Point */}
          <Card className="p-5 space-y-2.5">
            <h2 className="font-display font-bold text-base flex items-center gap-2">
              <MapPin className="h-4 w-4 text-primary" />
              Single Campus Delivery Point
            </h2>
            <div className="rounded-xl border border-primary bg-primary/8 p-3.5 flex items-center justify-between gap-2">
              <div>
                <p className="font-display font-bold text-sm">
                  {mainGateDrop?.name || campus?.mainGateName || 'Campus Main Gate'}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Main-gate-only delivery keeps trips fast &amp; affordable for everyone.
                </p>
              </div>
              {mode !== 'SOLO' && <Badge variant="success">-₹5 Off</Badge>}
            </div>
          </Card>

          {/* Split Bill */}
          <Card className="p-5 space-y-3">
            <h2 className="font-display font-bold text-base flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" /> Split Bill (Optional)
            </h2>
            <div className="flex gap-2">
              <Input
                value={splitInput}
                onChange={(e) => setSplitInput(e.target.value)}
                placeholder="Friend's tag (e.g. hostel-mate-1)"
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
                Add
              </Button>
            </div>
            {splitUsernames.length > 0 && (
              <div className="space-y-1 text-xs">
                <div className="flex justify-between font-semibold">
                  <span>You (Host)</span>
                  <span className="text-success">{formatINR(grandTotal / (splitUsernames.length + 1))}</span>
                </div>
                {splitUsernames.map((u) => (
                  <div key={u} className="flex justify-between">
                    <span>@{u}</span>
                    <button
                      className="text-danger"
                      onClick={() => setSplitUsernames(splitUsernames.filter((x) => x !== u))}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Bill Summary */}
        <div className="lg:col-span-5">
          <Card className="p-5 space-y-4 sticky top-6">
            <h2 className="font-display font-bold text-lg">Bill Summary</h2>

            {/* Single Voucher Validation */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold">Apply Voucher (1 per order)</span>
                <Link to="/app/offers" className="text-primary font-semibold hover:underline">
                  View Wallet
                </Link>
              </div>
              <div className="flex gap-2">
                <Input
                  value={voucherInput}
                  onChange={(e) => setVoucherInput(e.target.value)}
                  placeholder="WELCOME50 / STUDENTID20"
                />
                <Button type="button" variant="outline" disabled={validatingVoucher} onClick={handleApplyVoucher}>
                  Apply
                </Button>
              </div>
              {voucherCode && (
                <div className="flex items-center justify-between rounded-xl bg-success/10 px-3 py-1.5 text-xs font-semibold text-success">
                  <span className="flex items-center gap-1">
                    <Tag className="h-3.5 w-3.5" /> {voucherCode} applied (-{formatINR(appliedVoucherDiscount)})
                  </span>
                  <button
                    onClick={() => {
                      setVoucherCode(null);
                      setAppliedVoucherDiscount(0);
                      setVoucherInput('');
                    }}
                    className="underline"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>

            {(profile?.points ?? 0) >= 50 && (
              <label className="flex items-center justify-between rounded-xl border border-border p-3 text-xs cursor-pointer">
                <div>
                  <p className="font-bold flex items-center gap-1">
                    <Sparkles className="h-3.5 w-3.5 text-primary" /> Use Points ({profile?.points} pts)
                  </p>
                  <p className="text-muted-foreground">10 pts = ₹1 off</p>
                </div>
                <input
                  type="checkbox"
                  checked={redeemPoints > 0}
                  onChange={(e) => setRedeemPoints(e.target.checked ? profile?.points ?? 0 : 0)}
                  className="h-4 w-4 accent-[#FC8019]"
                />
              </label>
            )}

            <div className="space-y-2 text-sm border-t border-border pt-3">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Item Subtotal</span>
                <span className="font-semibold">{formatINR(subtotal)}</span>
              </div>
              {bulkDiscount > 0 && (
                <div className="flex justify-between text-success">
                  <span>Bulk Discount ({bulkTier?.pct}%)</span>
                  <span className="font-bold">-{formatINR(bulkDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted-foreground">Taxes &amp; Packaging (5%)</span>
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
              {(appliedVoucherDiscount + pointsDisc) > 0 && (
                <div className="flex justify-between text-success">
                  <span>Voucher &amp; Points</span>
                  <span className="font-bold">-{formatINR(appliedVoucherDiscount + pointsDisc)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-display font-extrabold border-t border-border pt-2.5">
                <span>To Pay</span>
                <span>{formatINR(grandTotal)}</span>
              </div>
            </div>

            {/* Payment Method */}
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border">
              {(
                [
                  { id: 'UPI', label: 'UPI', icon: Wallet },
                  { id: 'CARD', label: 'Card', icon: CreditCard },
                  { id: 'WALLET', label: 'Wallet', icon: Wallet },
                  { id: 'COD', label: 'Cash', icon: Wallet },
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
                  <span>{pm.label}</span>
                </button>
              ))}
            </div>

            <Button
              size="lg"
              className="w-full"
              disabled={paying || (mode !== 'SOLO' && slotMeta && !slotMeta.isOpen)}
              onClick={handlePlaceOrder}
            >
              {paying ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Processing...
                </>
              ) : (
                `Pay ${formatINR(grandTotal)} & Join Trip`
              )}
            </Button>
          </Card>
        </div>
      </div>
    </PageTransition>
  );
};
