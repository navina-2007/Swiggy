import { ALGO_CONSTANTS, FEE_TIERS } from '@shared/constants';
import type { Batch } from '@shared/types';
import { Bike, Flame, ShieldCheck, Sparkles, Users } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { CircularProgressRing } from '@/components/motion/MotionPrimitives';
import { Badge, Button, Card } from '@/components/ui/Primitives';
import { cn, formatCountdown, formatINR } from '@/lib/utils';

export const SteppedFeeTierBar: React.FC<{
  orderCount: number;
  capacity?: number;
  hasDropPoint?: boolean;
}> = ({ orderCount, capacity = ALGO_CONSTANTS.BATCH_CAPACITY, hasDropPoint = true }) => {
  const ratio = Math.min(1, orderCount / Math.max(1, capacity));
  const activeIdx = FEE_TIERS.findIndex((t) => ratio >= t.minRatio && ratio < t.maxRatio);
  const currentIdx = activeIdx === -1 ? FEE_TIERS.length - 1 : activeIdx;
  const currentTier = FEE_TIERS[currentIdx];
  const nextTier = FEE_TIERS[currentIdx + 1];
  const needed = nextTier ? Math.max(1, Math.ceil(nextTier.minRatio * capacity) - orderCount) : 0;

  return (
    <div className="rounded-2xl border border-border bg-primary/5 dark:bg-primary/10 p-4">
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5" />
          Dynamic Pool Fee Tier
        </span>
        <span className="text-xs font-semibold text-muted-foreground">
          {orderCount} orders, 1 rider, 1 trip
        </span>
      </div>

      <div className="grid grid-cols-5 gap-1.5">
        {FEE_TIERS.map((tier, idx) => {
          const isCurrent = idx === currentIdx;
          const isUnlocked = idx <= currentIdx;
          return (
            <div
              key={tier.fee}
              className={cn(
                'relative flex flex-col items-center rounded-xl py-2 px-1 text-center border transition-all',
                isCurrent
                  ? 'bg-primary text-white border-primary shadow-sm scale-[1.03]'
                  : isUnlocked
                    ? 'bg-success/12 text-success border-success/30'
                    : 'bg-surface text-muted-foreground border-border',
              )}
            >
              <span className="font-display text-sm font-extrabold">₹{tier.fee}</span>
              <span className="text-[10px] opacity-80">{tier.label}</span>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        {nextTier ? (
          <p className="font-medium text-charcoal dark:text-zinc-200">
            <span className="font-bold text-primary">
              {needed} more {needed === 1 ? 'order' : 'orders'}
            </span>{' '}
            to unlock <span className="font-bold">₹{nextTier.fee}</span> delivery!
          </p>
        ) : (
          <p className="font-semibold text-success">
            Lowest ₹{currentTier.fee} tier unlocked!
          </p>
        )}
        {hasDropPoint && (
          <Badge variant="success">-₹5 Main Gate Discount</Badge>
        )}
      </div>
    </div>
  );
};

export const LiveBatchCard: React.FC<{
  batch: Batch;
  onJoin?: (batch: Batch) => void;
  onSimulateJoin?: (batchId: string) => void;
  simulating?: boolean;
  isSelected?: boolean;
}> = ({ batch, onJoin, onSimulateJoin, simulating = false, isSelected = false }) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const countdown = formatCountdown(batch.closesAt, nowMs);
  const restNames = batch.restaurants.length
    ? batch.restaurants.slice(0, 3).map((r) => r.name).join(' • ')
    : 'Open for nearby Chennai kitchens';
  const savingsVsSolo = Math.max(0, 78 - Math.max(0, batch.feeTier - 5));

  return (
    <Card
      className={cn(
        'p-4 flex flex-col justify-between gap-3 transition-all',
        isSelected && 'ring-2 ring-primary border-primary',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant={batch.status === 'OPEN' ? 'orange' : 'success'}>
              <Flame className="h-3 w-3" />
              {batch.slotDate === 'tomorrow' ? 'Tomorrow • ' : ''}
              {batch.slotTime}
            </Badge>
            <span
              aria-live="polite"
              className="text-xs font-semibold text-muted-foreground tabular-nums"
            >
              locks in <span className="text-primary font-bold">{countdown}</span>
            </span>
          </div>
          <p className="mt-2 font-display font-bold text-sm truncate" title={restNames}>
            {restNames}
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-1 text-xs">
            <span className="font-bold text-success text-sm">₹{batch.feeTier}</span>
            <span className="line-through text-muted-foreground opacity-70">₹78 solo</span>
            <Badge variant="success">Save ₹{savingsVsSolo}</Badge>
          </div>
          <p className="text-[11px] font-semibold text-muted-foreground mt-1 flex items-center gap-1.5">
            <Bike className="h-3.5 w-3.5 text-primary" />
            {batch.orderCount} orders, 1 rider, 1 trip
            {batch.estimatedRiderEarnings ? ` • Rider earns ${formatINR(batch.estimatedRiderEarnings)}` : ''}
          </p>
        </div>

        <CircularProgressRing current={batch.orderCount} total={batch.capacity} size={56} />
      </div>

      {/* Anonymised "Same trip" labels only — never student names */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/70">
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          <ShieldCheck className="h-3.5 w-3.5 text-success shrink-0" />
          <span className="text-[11px] text-muted-foreground truncate">
            {batch.participants.slice(0, 3).map((p) => (p.isSelf ? `${p.label} (You)` : p.label)).join(', ')}
            {batch.participants.length > 3 ? ` +${batch.participants.length - 3}` : ''}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onSimulateJoin && batch.status === 'OPEN' && (
            <Button
              size="sm"
              variant="outline"
              disabled={simulating}
              onClick={() => onSimulateJoin(batch.id)}
              title="Simulate more orders from your same college joining"
            >
              <Users className="h-3.5 w-3.5" />
              +2
            </Button>
          )}
          {onJoin && (
            <Button size="sm" onClick={() => onJoin(batch)}>
              {isSelected ? 'Selected' : 'Join Batch'}
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
};
