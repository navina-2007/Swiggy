import { useQuery } from '@tanstack/react-query';
import { Award, Copy, Flame, Gift, Trophy } from 'lucide-react';
import React from 'react';
import type { LeaderboardEntry, RewardEntry } from '@shared/types';
import { CountUpNumber, PageTransition } from '@/components/motion/MotionPrimitives';
import { Badge, Button, Card, Skeleton } from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/api';
import { cn, formatINR } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';

export const RewardsPage: React.FC = () => {
  const { campus, user, pushToast } = useAppStore();

  const { data: rewData, isLoading: rewLoading } = useQuery({
    queryKey: ['rewards'],
    queryFn: () =>
      apiFetch<{
        points: number;
        tier: string;
        nextTier: string | null;
        pointsToNext: number;
        referralCode: string;
        totalSaved: number;
        weeklyStreak: number;
        history: RewardEntry[];
      }>('/api/rewards'),
  });

  const { data: lbData, isLoading: lbLoading } = useQuery({
    queryKey: ['leaderboard', campus?.id],
    queryFn: () =>
      apiFetch<{ leaderboard: LeaderboardEntry[] }>(`/api/leaderboard?campus=${campus?.id || ''}`),
  });

  const points = rewData?.points ?? 0;
  const maxForBar = rewData?.tier === 'Bronze' ? 300 : 750;
  const progressPct = rewData?.tier === 'Gold' ? 100 : Math.min(100, Math.round((points / maxForBar) * 100));

  const copyReferral = () => {
    const code = rewData?.referralCode || 'POOL100';
    navigator.clipboard?.writeText(code);
    pushToast({ title: `Copied ${code}`, description: 'Share with hostel-mates for +50 points each!', variant: 'success' });
  };

  return (
    <PageTransition className="space-y-6 pb-10">
      <h1 className="font-display text-2xl font-extrabold">Rewards & Campus Leaderboard</h1>

      {rewLoading ? (
        <Skeleton className="h-48" />
      ) : (
        <div className="grid md:grid-cols-12 gap-5">
          {/* Points & Tier Card */}
          <Card className="md:col-span-7 p-6 hero-gradient border-primary/20 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <Badge variant="orange" className="mb-2">
                  <Award className="h-3.5 w-3.5" /> {rewData?.tier || 'Bronze'} Tier
                </Badge>
                <p className="font-display text-4xl font-extrabold">
                  <CountUpNumber value={points} /> <span className="text-base font-bold text-muted-foreground">pts</span>
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Worth <strong className="text-success">{formatINR(Math.floor(points / 10))}</strong> off on checkout (10 pts = ₹1)
                </p>
              </div>
              <div className="rounded-2xl bg-surface border border-border px-4 py-2.5 text-center">
                <p className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
                  <Flame className="h-3.5 w-3.5 text-primary" /> Weekly Streak
                </p>
                <p className="font-display text-xl font-extrabold text-primary">
                  {rewData?.weeklyStreak || 1}d
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-semibold">
                <span>Tier Progress</span>
                <span>
                  {rewData?.nextTier
                    ? `${rewData.pointsToNext} pts to ${rewData.nextTier}`
                    : 'Highest Gold Tier Unlocked!'}
                </span>
              </div>
              <div className="h-3 w-full rounded-full bg-surface border border-border overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </Card>

          {/* Referral Card */}
          <Card className="md:col-span-5 p-6 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                <Gift className="h-4 w-4" /> Refer Hostel-mates
              </p>
              <h2 className="font-display font-bold text-lg">Earn 50 pts per friend</h2>
              <p className="text-xs text-muted-foreground">
                Invite wing-mates to your 8:00 PM batch—faster ₹9 unlocks for everyone!
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1 rounded-xl border border-dashed border-primary bg-primary/5 px-3.5 py-2.5 font-mono font-bold text-sm text-center">
                {rewData?.referralCode || 'POOL100'}
              </div>
              <Button size="sm" onClick={copyReferral}>
                <Copy className="h-3.5 w-3.5" /> Copy
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Campus Leaderboard */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold flex items-center gap-2">
            <Trophy className="h-5 w-5 text-warning" />
            {campus?.shortName || 'Campus'} Top Pool Savers
          </h2>
          <Badge variant="neutral">Live Standings</Badge>
        </div>

        {lbLoading ? (
          <Skeleton className="h-48" />
        ) : (
          <div className="divide-y divide-border">
            {(lbData?.leaderboard || []).map((entry) => {
              const isMe = entry.userId === user?.id;
              return (
                <div
                  key={entry.userId}
                  className={cn(
                    'py-3 px-2 flex items-center justify-between gap-3 rounded-xl',
                    isMe && 'bg-primary/8',
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={cn(
                        'w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0',
                        entry.rank === 1
                          ? 'bg-warning text-white'
                          : entry.rank === 2
                            ? 'bg-zinc-400 text-white'
                            : entry.rank === 3
                              ? 'bg-amber-700 text-white'
                              : 'bg-muted text-muted-foreground',
                      )}
                    >
                      {entry.rank}
                    </span>
                    <img
                      src={entry.avatarUrl || `/api/art/avatar/${encodeURIComponent(entry.name)}.svg`}
                      alt={entry.name}
                      className="w-9 h-9 rounded-full shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="font-display font-bold text-sm truncate">
                        {entry.name} {isMe && <span className="text-primary">(You)</span>}
                      </p>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {entry.hostel} • {entry.tier}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-display font-bold text-sm text-primary">{entry.points} pts</p>
                    <p className="text-[11px] text-success font-semibold">Saved {formatINR(entry.totalSaved)}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Points History */}
      <Card className="p-5 space-y-3">
        <h2 className="font-display text-lg font-bold">Points Ledger</h2>
        {(rewData?.history || []).length === 0 ? (
          <p className="text-xs text-muted-foreground">No reward transactions yet.</p>
        ) : (
          <div className="divide-y divide-border">
            {rewData?.history.map((h) => (
              <div key={h.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                <div>
                  <p className="font-medium">{h.note}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {new Date(h.createdAt).toLocaleDateString('en-IN')}
                  </p>
                </div>
                <span className={cn('font-bold', h.points >= 0 ? 'text-success' : 'text-danger')}>
                  {h.points >= 0 ? `+${h.points}` : h.points} pts
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </PageTransition>
  );
};
