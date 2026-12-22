import { useQuery } from '@tanstack/react-query';
import { Check, Copy, Lock, ShieldCheck, Sparkles, Tag, Ticket } from 'lucide-react';
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { VoucherOffer, VoucherRedemptionSelf } from '@shared/types';
import { PageTransition } from '@/components/motion/MotionPrimitives';
import { Badge, Button, Card, Skeleton } from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/api';
import { cn, formatINR } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { useCartStore } from '@/store/useCartStore';

export const OffersPage: React.FC = () => {
  const navigate = useNavigate();
  const { pushToast } = useAppStore();
  const setVoucherCode = useCartStore((s) => s.setVoucherCode);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['vouchers'],
    queryFn: () =>
      apiFetch<{
        offers: VoucherOffer[];
        redemptions: VoucherRedemptionSelf[];
        totalVoucherSavings: number;
      }>('/api/vouchers'),
  });

  const handleCopy = (code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
    pushToast({ title: `Copied ${code}`, description: 'Apply it at checkout (1 voucher per order).', variant: 'success' });
  };

  const handleUseNow = (code: string) => {
    setVoucherCode(code);
    pushToast({ title: `${code} saved to cart!`, description: 'Validated server-side at checkout.', variant: 'success' });
    navigate('/app/cart');
  };

  const offers = data?.offers || [];
  const redemptions = data?.redemptions || [];

  return (
    <PageTransition className="space-y-6 pb-10">
      <div className="hero-gradient rounded-2xl border border-primary/20 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
            <Ticket className="h-3.5 w-3.5" /> Private Voucher Wallet
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold mt-1">
            Offers &amp; Student Vouchers
          </h1>
          <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-success shrink-0" />
            Private to your account only. One voucher per order, validated on the server.
          </p>
        </div>

        <Card className="px-5 py-3.5 text-center shrink-0">
          <p className="text-[11px] font-bold text-muted-foreground uppercase">Your Voucher Savings</p>
          <p className="font-display text-2xl font-extrabold text-success">
            {formatINR(data?.totalVoucherSavings ?? 0)}
          </p>
        </Card>
      </div>

      {isLoading ? (
        <div className="grid md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-40" />)}
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {offers.map((offer) => (
            <Card
              key={offer.id}
              className={cn(
                'p-5 flex flex-col justify-between gap-4 transition-all',
                offer.eligible ? 'hover:border-primary/50' : 'opacity-70',
              )}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <Badge variant={offer.eligible ? 'orange' : 'neutral'}>
                    <Tag className="h-3 w-3" /> {offer.type.replace('_', ' ')}
                  </Badge>
                  <span className="text-[11px] font-semibold text-muted-foreground">
                    {offer.userRemainingUses} of {offer.usageLimitPerUser} uses left for you
                  </span>
                </div>

                <h2 className="font-display font-bold text-lg">{offer.title}</h2>
                <p className="text-xs text-muted-foreground">{offer.description}</p>

                <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground pt-1">
                  <span>Min order {formatINR(offer.minOrder)}</span>
                  <span>•</span>
                  <span>Valid till {new Date(offer.expiresAt).toLocaleDateString('en-IN')}</span>
                  {offer.regionTag && (
                    <>
                      <span>•</span>
                      <Badge variant="success">{offer.regionTag} / TN</Badge>
                    </>
                  )}
                </div>
                <p className="text-[11px] italic text-muted-foreground">{offer.availabilityHint}</p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => handleCopy(offer.code)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-primary bg-primary/5 px-3 py-1.5 font-mono text-xs font-extrabold text-primary cursor-pointer"
                >
                  {copiedCode === offer.code ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {offer.code}
                </button>
                <Button
                  size="sm"
                  disabled={!offer.eligible}
                  onClick={() => handleUseNow(offer.code)}
                >
                  {offer.eligible ? (
                    <>
                      <Sparkles className="h-3.5 w-3.5" /> Apply at Checkout
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5" /> Not Eligible
                    </>
                  )}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Own Redeemed Voucher History */}
      <Card className="p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-lg">Your Redeemed Vouchers</h2>
          <Badge variant="success">
            <ShieldCheck className="h-3 w-3" /> Private to you
          </Badge>
        </div>

        {redemptions.length === 0 ? (
          <p className="text-xs text-muted-foreground py-3">
            You haven&apos;t redeemed any vouchers yet. Apply one above during checkout!
          </p>
        ) : (
          <div className="divide-y divide-border">
            {redemptions.map((r) => (
              <div key={r.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                <div>
                  <p className="font-bold">
                    {r.voucherCode} <span className="font-normal text-muted-foreground">— {r.voucherTitle}</span>
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Redeemed {new Date(r.redeemedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                  </p>
                </div>
                <span className="font-bold text-success">-{formatINR(r.discountAmount)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </PageTransition>
  );
};
