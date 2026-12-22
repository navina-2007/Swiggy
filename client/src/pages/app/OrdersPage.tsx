import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit3, FileText, Printer, RotateCcw, Star, XCircle } from 'lucide-react';
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SLOT_TIMES } from '@shared/constants';
import type { Order } from '@shared/types';
import { CampusPoolLogo, EmptyIllustration } from '@/components/illustrations/CampusPoolArt';
import { PageTransition } from '@/components/motion/MotionPrimitives';
import { Badge, Button, Card, Input, Modal, Skeleton } from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/api';
import { cn, formatINR } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { useCartStore } from '@/store/useCartStore';

const REVIEW_TAGS = ['Hot food', 'On-time', 'Great savings', 'Spill-proof', 'Friendly rider', 'Generous portion'];

export const OrdersPage: React.FC = () => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { pushToast } = useAppStore();
  const setCartItems = useCartStore((s) => s.setItemsDirectly);

  const [tab, setTab] = useState<'active' | 'past'>('active');
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [ratingOrder, setRatingOrder] = useState<Order | null>(null);
  const [editOrder, setEditOrder] = useState<Order | null>(null);
  const [editSlotDate, setEditSlotDate] = useState<'today' | 'tomorrow'>('today');
  const [editSlotTime, setEditSlotTime] = useState<'12:30 PM' | '7:00 PM'>('7:00 PM');
  const [editNotes, setEditNotes] = useState('');
  const [foodRating, setFoodRating] = useState(5);
  const [riderRating, setRiderRating] = useState(5);
  const [tags, setTags] = useState<string[]>(['Hot food', 'Great savings']);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['orders'],
    queryFn: () => apiFetch<{ orders: Order[] }>('/api/orders'),
  });

  const allOrders = data?.orders || [];
  const activeOrders = allOrders.filter((o) => !['DELIVERED', 'CANCELLED'].includes(o.status));
  const pastOrders = allOrders.filter((o) => ['DELIVERED', 'CANCELLED'].includes(o.status));
  const list = tab === 'active' ? activeOrders : pastOrders;

  const handleReorder = (order: Order) => {
    setCartItems(
      order.items.map((it) => ({
        key: `${it.menuItemId}__reorder`,
        menuItemId: it.menuItemId,
        restaurantId: it.restaurantId,
        restaurantName: it.restaurantName,
        name: it.name,
        isVeg: it.isVeg,
        imageUrl: '/images/dishes/ambur-biryani.webp',
        unitPrice: it.unitPrice,
        qty: it.qty,
        options: it.options,
      })),
    );
    pushToast({ title: 'Added items to cart!', variant: 'success' });
    navigate('/app/cart');
  };

  const handleSavePreorderEdit = async () => {
    if (!editOrder) return;
    try {
      await apiFetch(`/api/orders/${editOrder.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ slotDate: editSlotDate, slotTime: editSlotTime, notes: editNotes }),
      });
      qc.invalidateQueries({ queryKey: ['orders'] });
      pushToast({ title: 'Preorder updated!', variant: 'success' });
      setEditOrder(null);
    } catch (err) {
      pushToast({ title: 'Cannot edit preorder', description: err instanceof Error ? err.message : '', variant: 'danger' });
    }
  };

  const handleCancelBeforeCutoff = async (orderId: string) => {
    try {
      await apiFetch(`/api/orders/${orderId}/cancel`, { method: 'POST' });
      qc.invalidateQueries({ queryKey: ['orders'] });
      pushToast({ title: 'Preorder cancelled & refunded', variant: 'warning' });
    } catch (err) {
      pushToast({ title: 'Cannot cancel', description: err instanceof Error ? err.message : '', variant: 'danger' });
    }
  };

  const handleSubmitReview = async () => {
    if (!ratingOrder) return;
    setSubmittingReview(true);
    try {
      await apiFetch(`/api/orders/${ratingOrder.id}/review`, {
        method: 'POST',
        body: JSON.stringify({ foodRating, riderRating, tags, comment }),
      });
      qc.invalidateQueries({ queryKey: ['orders'] });
      qc.invalidateQueries({ queryKey: ['rewards'] });
      pushToast({ title: 'Thanks for rating! +20 points added', variant: 'success' });
      setRatingOrder(null);
      setComment('');
    } catch (err) {
      pushToast({ title: 'Could not submit review', description: err instanceof Error ? err.message : '', variant: 'danger' });
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <PageTransition className="space-y-5 pb-10">
      <h1 className="font-display text-2xl font-extrabold">Your Orders &amp; Preorders</h1>

      <div className="flex gap-2 border-b border-border">
        <button
          onClick={() => setTab('active')}
          className={cn(
            'px-4 py-2.5 text-sm font-bold border-b-2 cursor-pointer',
            tab === 'active' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground',
          )}
        >
          Active ({activeOrders.length})
        </button>
        <button
          onClick={() => setTab('past')}
          className={cn(
            'px-4 py-2.5 text-sm font-bold border-b-2 cursor-pointer',
            tab === 'past' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground',
          )}
        >
          Past ({pastOrders.length})
        </button>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
        </div>
      ) : list.length === 0 ? (
        <Card className="p-8 text-center space-y-3">
          <EmptyIllustration icon="orders" />
          <p className="font-display font-bold">
            {tab === 'active' ? 'No active orders right now' : 'No past orders yet'}
          </p>
          <Button size="sm" onClick={() => navigate('/app')}>Browse Food</Button>
        </Card>
      ) : (
        <div className="space-y-4">
          {list.map((order) => (
            <Card key={order.id} className="p-5 space-y-3.5">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant={order.status === 'DELIVERED' ? 'success' : order.status === 'CANCELLED' ? 'danger' : 'orange'}>
                      {order.status.replace('_', ' ')}
                    </Badge>
                    <Badge variant="neutral">
                      {order.slotDate === 'tomorrow' ? 'Tomorrow' : 'Today'} • {order.slotTime}
                    </Badge>
                    {order.voucherCode && <Badge variant="success">{order.voucherCode}</Badge>}
                  </div>
                  <h2 className="font-display font-bold text-base mt-1.5">
                    {order.items.map((i) => `${i.qty}x ${i.name}`).join(', ')}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {order.items[0]?.restaurantName} • {order.dropPointName || 'Campus Main Gate'}
                  </p>
                </div>

                <div className="text-right">
                  <p className="font-display font-extrabold text-lg">{formatINR(order.total)}</p>
                  {order.moneySaved > 0 && (
                    <p className="text-xs font-semibold text-success">Saved {formatINR(order.moneySaved)}</p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/70">
                {!['DELIVERED', 'CANCELLED'].includes(order.status) && (
                  <Button size="sm" onClick={() => navigate(`/app/orders/${order.id}/track`)}>
                    Track Live Batch
                  </Button>
                )}
                {order.canEditBeforeCutoff && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditOrder(order);
                        setEditSlotDate(order.slotDate === 'tomorrow' ? 'tomorrow' : 'today');
                        setEditSlotTime(order.slotTime === '12:30 PM' ? '12:30 PM' : '7:00 PM');
                        setEditNotes(order.notes || '');
                      }}
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit Preorder
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => handleCancelBeforeCutoff(order.id)}>
                      <XCircle className="h-3.5 w-3.5" /> Cancel
                    </Button>
                  </>
                )}
                <Button size="sm" variant="outline" onClick={() => setReceiptOrder(order)}>
                  <FileText className="h-3.5 w-3.5" /> Receipt
                </Button>
                <Button size="sm" variant="secondary" onClick={() => handleReorder(order)}>
                  <RotateCcw className="h-3.5 w-3.5" /> Reorder
                </Button>
                {order.status === 'DELIVERED' && !order.review && (
                  <Button size="sm" variant="outline" onClick={() => setRatingOrder(order)}>
                    <Star className="h-3.5 w-3.5 text-warning" /> Rate
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Edit Preorder Modal */}
      <Modal
        open={Boolean(editOrder)}
        onOpenChange={(o) => !o && setEditOrder(null)}
        title="Edit Preorder Before Cutoff"
        description="Change slot day, time, or Main Gate pickup note."
      >
        <div className="space-y-4">
          <div className="flex gap-2">
            {(['today', 'tomorrow'] as const).map((dt) => (
              <button
                key={dt}
                onClick={() => setEditSlotDate(dt)}
                className={cn('rounded-full border px-3.5 py-1.5 text-xs font-bold capitalize cursor-pointer', editSlotDate === dt ? 'bg-charcoal text-white border-charcoal' : 'border-border')}
              >
                {dt}
              </button>
            ))}
            {SLOT_TIMES.map((s) => (
              <button
                key={s}
                onClick={() => setEditSlotTime(s)}
                className={cn('rounded-full border px-3.5 py-1.5 text-xs font-bold cursor-pointer', editSlotTime === s ? 'bg-primary text-white border-primary' : 'border-border')}
              >
                {s}
              </button>
            ))}
          </div>
          <Input value={editNotes} onChange={(e) => setEditNotes(e.target.value)} placeholder="Main Gate note..." />
          <Button className="w-full" onClick={handleSavePreorderEdit}>Save Preorder Changes</Button>
        </div>
      </Modal>

      {/* Receipt Modal */}
      <Modal open={Boolean(receiptOrder)} onOpenChange={(o) => !o && setReceiptOrder(null)} title="Campus Pool Order Receipt">
        {receiptOrder && (
          <div className="space-y-4">
            <div className="print-receipt space-y-4 p-2">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <CampusPoolLogo size={28} />
                <span className="text-xs font-mono text-muted-foreground">{receiptOrder.id}</span>
              </div>
              <div className="text-xs space-y-1">
                <p><strong>Slot:</strong> {receiptOrder.slotDate} {receiptOrder.slotTime}</p>
                <p><strong>Drop Point:</strong> {receiptOrder.dropPointName || 'Campus Main Gate'}</p>
              </div>
              <div className="border-t border-b border-border py-2.5 space-y-1.5 text-xs">
                {receiptOrder.items.map((it) => (
                  <div key={it.id} className="flex justify-between">
                    <span>{it.qty}x {it.name}</span>
                    <span className="font-semibold">{formatINR(it.lineTotal)}</span>
                  </div>
                ))}
              </div>
              <div className="space-y-1 text-xs">
                <div className="flex justify-between"><span>Subtotal</span><span>{formatINR(receiptOrder.subtotal)}</span></div>
                <div className="flex justify-between"><span>Taxes (5%)</span><span>{formatINR(receiptOrder.tax)}</span></div>
                <div className="flex justify-between"><span>Delivery Fee</span><span>{formatINR(receiptOrder.deliveryFee)}</span></div>
                {receiptOrder.discount > 0 && (
                  <div className="flex justify-between text-success"><span>Discounts</span><span>-{formatINR(receiptOrder.discount)}</span></div>
                )}
                <div className="flex justify-between font-display font-bold text-sm pt-2 border-t border-border">
                  <span>Total Paid ({receiptOrder.payment?.method})</span>
                  <span>{formatINR(receiptOrder.total)}</span>
                </div>
              </div>
            </div>
            <Button className="w-full no-print" onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> Print / Save as PDF
            </Button>
          </div>
        )}
      </Modal>

      {/* Rating Modal */}
      <Modal open={Boolean(ratingOrder)} onOpenChange={(o) => !o && setRatingOrder(null)} title="Rate Your Meal & Rider">
        <div className="space-y-4">
          <div className="flex gap-1.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} onClick={() => setFoodRating(n)} className="p-1 cursor-pointer">
                <Star className={cn('h-7 w-7', n <= foodRating ? 'fill-warning text-warning' : 'text-border')} />
              </button>
            ))}
          </div>
          <div className="flex gap-1.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} onClick={() => setRiderRating(n)} className="p-1 cursor-pointer">
                <Star className={cn('h-7 w-7', n <= riderRating ? 'fill-warning text-warning' : 'text-border')} />
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {REVIEW_TAGS.map((t) => {
              const active = tags.includes(t);
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTags(active ? tags.filter((x) => x !== t) : [...tags, t])}
                  className={cn('rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer', active ? 'bg-primary text-white border-primary' : 'border-border')}
                >
                  {t}
                </button>
              );
            })}
          </div>
          <textarea
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Share a quick note..."
            className="w-full rounded-xl border border-border bg-background p-3 text-sm"
          />
          <Button className="w-full" disabled={submittingReview} onClick={handleSubmitReview}>
            Submit Rating (+20 Points)
          </Button>
        </div>
      </Modal>
    </PageTransition>
  );
};
