import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import React from 'react';
import type { NotificationItem } from '@shared/types';
import { EmptyIllustration } from '@/components/illustrations/CampusPoolArt';
import { PageTransition } from '@/components/motion/MotionPrimitives';
import { Badge, Button, Card, Skeleton } from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/api';
import { cn, formatRelativeTime } from '@/lib/utils';

export const NotificationsPage: React.FC = () => {
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiFetch<{ notifications: NotificationItem[]; unreadCount: number }>('/api/notifications'),
  });

  const markRead = async (id?: string) => {
    await apiFetch('/api/notifications/read', {
      method: 'POST',
      body: JSON.stringify(id ? { id } : { all: true }),
    });
    qc.invalidateQueries({ queryKey: ['notifications'] });
  };

  const notifications = data?.notifications || [];

  return (
    <PageTransition className="space-y-5 pb-10">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-extrabold flex items-center gap-2">
          <Bell className="h-5 w-5 text-primary" /> Notifications
        </h1>
        {(data?.unreadCount ?? 0) > 0 && (
          <Button size="sm" variant="outline" onClick={() => markRead()}>
            <CheckCheck className="h-4 w-4" /> Mark all read
          </Button>
        )}
      </div>

      {isLoading ? (
        <Skeleton className="h-48" />
      ) : notifications.length === 0 ? (
        <Card className="p-8 text-center space-y-2">
          <EmptyIllustration icon="bell" />
          <p className="font-display font-bold">You&apos;re all caught up!</p>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {notifications.map((n) => (
            <Card
              key={n.id}
              onClick={() => !n.read && markRead(n.id)}
              className={cn(
                'p-4 flex items-start justify-between gap-3 cursor-pointer transition-all',
                !n.read && 'border-primary/40 bg-primary/5',
              )}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {!n.read && <span className="h-2 w-2 rounded-full bg-primary" />}
                  <p className="font-display font-bold text-sm">{n.title}</p>
                  <Badge variant="neutral">{n.type.replace('_', ' ')}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">{n.body}</p>
              </div>
              <span className="text-[11px] text-muted-foreground shrink-0">
                {formatRelativeTime(n.createdAt)}
              </span>
            </Card>
          ))}
        </div>
      )}
    </PageTransition>
  );
};
