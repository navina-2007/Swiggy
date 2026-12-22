import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  Bell,
  Bike,
  ChevronRight,
  Home,
  MapPin,
  Moon,
  Package,
  Search,
  ShoppingBag,
  Sun,
  Tag,
  User as UserIcon,
  Users,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { FICTIONAL_COLLEGE_DISCLAIMER } from '@shared/constants';
import type { Campus, NotificationItem } from '@shared/types';
import { CampusPoolLogo } from '@/components/illustrations/CampusPoolArt';
import { Badge, Button, Modal } from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/api';
import { cn, formatINR } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { useCartStore } from '@/store/useCartStore';

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { theme, toggleTheme, user, profile, campus, setAuth, pushToast } = useAppStore();
  const cartItems = useCartStore((s) => s.items);
  const totalCartItems = cartItems.reduce((a, b) => a + b.qty, 0);
  const cartSubtotal = cartItems.reduce((a, b) => a + b.unitPrice * b.qty, 0);

  const [campusModalOpen, setCampusModalOpen] = useState(false);

  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiFetch<{ notifications: NotificationItem[]; unreadCount: number }>('/api/notifications'),
    enabled: Boolean(user),
  });

  const { data: campusesData } = useQuery({
    queryKey: ['campuses'],
    queryFn: () => apiFetch<{ campuses: Campus[] }>('/api/campuses'),
  });

  // Subscribe to SSE notifications with automatic reconnect backoff
  useEffect(() => {
    if (!user) return;
    let es: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let closed = false;

    const connect = () => {
      if (closed) return;
      es = new EventSource('/api/notifications/stream', { withCredentials: true });
      es.addEventListener('notification', (ev) => {
        try {
          const n = JSON.parse((ev as MessageEvent).data) as NotificationItem;
          pushToast({ title: n.title, description: n.body, variant: 'success' });
          qc.invalidateQueries({ queryKey: ['notifications'] });
          qc.invalidateQueries({ queryKey: ['batches'] });
          qc.invalidateQueries({ queryKey: ['orders'] });
        } catch {
          // ignore parse errors
        }
      });
      es.onerror = () => {
        es?.close();
        if (!closed) {
          retryTimer = setTimeout(connect, 4000);
        }
      };
    };

    connect();
    return () => {
      closed = true;
      if (retryTimer) clearTimeout(retryTimer);
      es?.close();
    };
  }, [user, pushToast, qc]);

  const handleSelectCampus = async (c: Campus) => {
    try {
      const updated = await apiFetch<any>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ campusId: c.id }),
      });
      setAuth({ user: updated.user, profile: updated.profile, campus: updated.campus });
      setCampusModalOpen(false);
      qc.invalidateQueries({ queryKey: ['batches'] });
      qc.invalidateQueries({ queryKey: ['campus-slots'] });
      qc.invalidateQueries({ queryKey: ['restaurants'] });
      qc.invalidateQueries({ queryKey: ['vouchers'] });
      pushToast({
        title: `Switched to ${c.shortName}`,
        description: `Drop point: ${c.mainGateName}`,
        variant: 'success',
      });
    } catch {
      pushToast({ title: 'Failed to switch campus', variant: 'danger' });
    }
  };

  const unreadCount = notifData?.unreadCount ?? 0;

  const navLinks = [
    { to: '/app', label: 'Home', icon: Home, end: true },
    { to: '/app/search', label: 'Search', icon: Search },
    { to: '/app/offers', label: 'Offers & Vouchers', icon: Tag },
    { to: '/app/orders', label: 'Orders', icon: Package },
    { to: '/app/groups', label: 'Group / Bulk', icon: Users },
    { to: '/app/rider', label: 'Rider Panel', icon: Bike },
    { to: '/app/rewards', label: 'Rewards', icon: Award },
    { to: '/app/profile', label: 'Profile', icon: UserIcon },
  ];

  const mobileTabs = [
    { to: '/app', label: 'Home', icon: Home, end: true },
    { to: '/app/search', label: 'Search', icon: Search },
    { to: '/app/offers', label: 'Offers', icon: Tag },
    { to: '/app/orders', label: 'Orders', icon: Package },
    { to: '/app/profile', label: 'Profile', icon: UserIcon },
  ];

  const showStickyCartBar = totalCartItems > 0 && !location.pathname.startsWith('/app/cart');

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-background text-current">
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex md:w-64 shrink-0 flex-col border-r border-border bg-surface sticky top-0 h-screen p-4 justify-between no-print">
        <div className="space-y-5">
          <Link to="/app" className="block px-2 pt-1">
            <CampusPoolLogo />
          </Link>

          <button
            onClick={() => setCampusModalOpen(true)}
            className="w-full flex items-center justify-between gap-2 rounded-2xl border border-border bg-background/70 px-3 py-2.5 text-left hover:border-primary/50 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <MapPin className="h-4 w-4 text-primary shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold truncate">{campus?.shortName || 'Select College'}</p>
                <p className="text-[11px] text-muted-foreground truncate">
                  Main Gate • {profile?.collegeIdNumber || 'Student ID'}
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
          </button>

          <nav className="space-y-1" aria-label="Primary navigation">
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all',
                    isActive
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-muted-foreground hover:bg-primary/8 hover:text-current',
                  )
                }
              >
                <item.icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        {/* Bottom Alerts, Theme & Fictional Note */}
        <div className="space-y-3 pt-4 border-t border-border">
          <div className="flex items-center justify-between gap-2">
            <Link
              to="/app/notifications"
              className="relative flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-border px-3 py-2 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5"
            >
              <Bell className="h-4 w-4" />
              Alerts
              {unreadCount > 0 && (
                <span className="rounded-full bg-primary px-1.5 py-0.2 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </Link>
            <button
              onClick={toggleTheme}
              aria-label="Toggle dark mode"
              className="rounded-xl border border-border p-2 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-warning" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
          <p className="text-[10px] text-muted-foreground text-center px-1 leading-snug">
            {FICTIONAL_COLLEGE_DISCLAIMER}
          </p>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col pb-24 md:pb-8">
        {/* Mobile Top Bar */}
        <header className="md:hidden sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-border bg-surface/95 backdrop-blur px-4 py-2.5 no-print">
          <button
            onClick={() => setCampusModalOpen(true)}
            className="flex items-center gap-2 min-w-0 text-left"
          >
            <CampusPoolLogo size={28} showText={false} />
            <div className="min-w-0">
              <p className="text-xs font-bold truncate flex items-center gap-1">
                {campus?.shortName || 'Select College'}
                <ChevronRight className="h-3.5 w-3.5 text-primary" />
              </p>
              <p className="text-[11px] text-muted-foreground truncate">
                Main Gate • {campus?.distanceFromCityKm ?? 22} km
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1">
            <Link
              to="/app/rider"
              aria-label="Rider Panel"
              className="rounded-full p-2 hover:bg-black/5 dark:hover:bg-white/10"
            >
              <Bike className="h-4 w-4 text-primary" />
            </Link>
            <Link
              to="/app/notifications"
              aria-label="Notifications"
              className="relative rounded-full p-2 hover:bg-black/5 dark:hover:bg-white/10"
            >
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 h-4 min-w-4 rounded-full bg-primary px-1 text-[10px] font-bold text-white flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </Link>
            <button
              onClick={toggleTheme}
              aria-label="Toggle dark mode"
              className="rounded-full p-2 hover:bg-black/5 dark:hover:bg-white/10"
            >
              {theme === 'dark' ? <Sun className="h-5 w-5 text-warning" /> : <Moon className="h-5 w-5" />}
            </button>
          </div>
        </header>

        {/* Page Content + Desktop Optional Right Rail */}
        <div className="flex-1 flex gap-6 max-w-7xl w-full mx-auto px-4 md:px-6 lg:px-8 pt-4 md:pt-6">
          <main className="flex-1 min-w-0">{children}</main>

          {totalCartItems > 0 && !location.pathname.startsWith('/app/cart') && (
            <aside className="hidden xl:block w-80 shrink-0 no-print">
              <div className="sticky top-6 rounded-2xl border border-border bg-surface p-5 shadow-soft space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-base flex items-center gap-2">
                    <ShoppingBag className="h-4 w-4 text-primary" />
                    Your Pool Cart
                  </h3>
                  <Badge variant="orange">{totalCartItems} items</Badge>
                </div>

                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {cartItems.map((it) => (
                    <div key={it.key} className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium">
                        {it.qty}x {it.name}
                      </span>
                      <span className="font-semibold shrink-0">{formatINR(it.unitPrice * it.qty)}</span>
                    </div>
                  ))}
                </div>

                <div className="border-t border-border pt-3 flex items-center justify-between text-sm font-bold">
                  <span>Items Subtotal</span>
                  <span>{formatINR(cartSubtotal)}</span>
                </div>

                <Button className="w-full" onClick={() => navigate('/app/cart')}>
                  Review &amp; Join Batch
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </aside>
          )}
        </div>
      </div>

      {/* Mobile Sticky Cart Bar */}
      {showStickyCartBar && (
        <div className="md:hidden fixed bottom-16 left-3 right-3 z-30 no-print">
          <Link
            to="/app/cart"
            className="flex items-center justify-between rounded-2xl bg-primary text-white px-4 py-3 shadow-lg"
          >
            <div className="flex items-center gap-2.5">
              <ShoppingBag className="h-5 w-5" />
              <div>
                <p className="text-xs font-bold leading-tight">
                  {totalCartItems} {totalCartItems === 1 ? 'item' : 'items'} • {formatINR(cartSubtotal)}
                </p>
                <p className="text-[11px] opacity-90">One trip to Main Gate — save up to ₹69</p>
              </div>
            </div>
            <span className="text-xs font-bold flex items-center gap-1">
              Checkout <ChevronRight className="h-4 w-4" />
            </span>
          </Link>
        </div>
      )}

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 grid grid-cols-5 border-t border-border bg-surface/95 backdrop-blur py-1.5 no-print"
      >
        {mobileTabs.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end={t.end}
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-semibold',
                isActive ? 'text-primary' : 'text-muted-foreground',
              )
            }
          >
            <t.icon className="h-5 w-5" />
            <span>{t.label}</span>
          </NavLink>
        ))}
      </nav>

      {/* Switch Campus Modal */}
      <Modal
        open={campusModalOpen}
        onOpenChange={setCampusModalOpen}
        title="Select Your College"
        description="Batches, slots, and vouchers are isolated to your selected college. Delivery is to the Main Gate only."
      >
        <div className="space-y-2.5">
          {(campusesData?.campuses || []).map((c) => (
            <button
              key={c.id}
              onClick={() => handleSelectCampus(c)}
              className={cn(
                'w-full flex items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-all cursor-pointer',
                c.id === campus?.id
                  ? 'border-primary bg-primary/8'
                  : 'border-border hover:border-primary/40',
              )}
            >
              <div>
                <p className="font-display font-bold text-sm">{c.name}</p>
                <p className="text-xs text-muted-foreground">
                  {c.city} • {c.distanceFromCityKm} km from food hub
                </p>
              </div>
              {c.id === campus?.id && <Badge variant="orange">Active</Badge>}
            </button>
          ))}
          <p className="text-[11px] text-muted-foreground text-center pt-1">{FICTIONAL_COLLEGE_DISCLAIMER}</p>
        </div>
      </Modal>
    </div>
  );
};
