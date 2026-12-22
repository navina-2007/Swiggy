import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { AuthMeResponse } from '@shared/types';
import { AppShell } from '@/components/layout/AppShell';
import { Skeleton, ToastViewport } from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/api';
import { CartCheckoutPage } from '@/pages/app/CartCheckoutPage';
import { GroupOrdersPage } from '@/pages/app/GroupOrdersPage';
import { HomePage } from '@/pages/app/HomePage';
import { LiveTrackingPage } from '@/pages/app/LiveTrackingPage';
import { NotificationsPage } from '@/pages/app/NotificationsPage';
import { OffersPage } from '@/pages/app/OffersPage';
import { OrdersPage } from '@/pages/app/OrdersPage';
import { ProfilePage } from '@/pages/app/ProfilePage';
import { RestaurantPage } from '@/pages/app/RestaurantPage';
import { RewardsPage } from '@/pages/app/RewardsPage';
import { RiderPanelPage } from '@/pages/app/RiderPanelPage';
import { SearchPage } from '@/pages/app/SearchPage';
import { LandingPage } from '@/pages/public/LandingPage';
import { LoginPage } from '@/pages/public/LoginPage';
import { OnboardingPage } from '@/pages/public/OnboardingPage';
import { SignupPage } from '@/pages/public/SignupPage';
import { useAppStore } from '@/store/useAppStore';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: 1,
    },
  },
});

const ProtectedRoute: React.FC<{ children: React.ReactNode; requireOnboarded?: boolean }> = ({
  children,
  requireOnboarded = true,
}) => {
  const { user, profile, authChecked } = useAppStore();

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-3">
          <Skeleton className="h-12" />
          <Skeleton className="h-40" />
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (requireOnboarded && profile && !profile.onboarded) {
    return <Navigate to="/onboarding" replace />;
  }

  return <>{children}</>;
};

const AuthBootstrap: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { theme, setTheme, setAuth, setAuthChecked } = useAppStore();

  useEffect(() => {
    setTheme(theme);
  }, [theme, setTheme]);

  useEffect(() => {
    apiFetch<AuthMeResponse>('/api/auth/me')
      .then((res) => setAuth(res))
      .catch(() => setAuthChecked(true));
  }, [setAuth, setAuthChecked]);

  return <>{children}</>;
};

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthBootstrap>
          <Routes>
            {/* Public routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route
              path="/onboarding"
              element={
                <ProtectedRoute requireOnboarded={false}>
                  <OnboardingPage />
                </ProtectedRoute>
              }
            />

            {/* Student app routes */}
            <Route
              path="/app/*"
              element={
                <ProtectedRoute>
                  <AppShell>
                    <Routes>
                      <Route path="/" element={<HomePage />} />
                      <Route path="search" element={<SearchPage />} />
                      <Route path="offers" element={<OffersPage />} />
                      <Route path="restaurants/:id" element={<RestaurantPage />} />
                      <Route path="cart" element={<CartCheckoutPage />} />
                      <Route path="orders" element={<OrdersPage />} />
                      <Route path="orders/:id/track" element={<LiveTrackingPage />} />
                      <Route path="rider" element={<RiderPanelPage />} />
                      <Route path="rewards" element={<RewardsPage />} />
                      <Route path="groups" element={<GroupOrdersPage />} />
                      <Route path="groups/:code" element={<GroupOrdersPage />} />
                      <Route path="notifications" element={<NotificationsPage />} />
                      <Route path="profile" element={<ProfilePage />} />
                      <Route path="*" element={<Navigate to="/app" replace />} />
                    </Routes>
                  </AppShell>
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <ToastViewport />
        </AuthBootstrap>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
