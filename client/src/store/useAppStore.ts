import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Campus, StudentProfile, User } from '@shared/types';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: 'default' | 'success' | 'warning' | 'danger';
}

interface AppState {
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  setTheme: (t: 'light' | 'dark') => void;

  user: User | null;
  profile: StudentProfile | null;
  campus: Campus | null;
  authChecked: boolean;
  setAuth: (data: { user: User | null; profile: StudentProfile | null; campus: Campus | null }) => void;
  setAuthChecked: (v: boolean) => void;
  clearAuth: () => void;

  selectedSlotDate: 'today' | 'tomorrow';
  setSelectedSlotDate: (d: 'today' | 'tomorrow') => void;

  selectedSlot: '12:30 PM' | '7:00 PM';
  setSelectedSlot: (slot: '12:30 PM' | '7:00 PM') => void;

  selectedDropPointId: string | null;
  setSelectedDropPointId: (id: string | null) => void;

  timeFactor: 1 | 10 | 60;
  setTimeFactor: (f: 1 | 10 | 60) => void;

  simulateRider: boolean;
  setSimulateRider: (v: boolean) => void;

  toasts: ToastMessage[];
  pushToast: (t: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;

  flyCartPulse: number;
  triggerFlyCart: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      theme: 'light',
      toggleTheme: () => {
        const next = get().theme === 'light' ? 'dark' : 'light';
        document.documentElement.classList.toggle('dark', next === 'dark');
        set({ theme: next });
      },
      setTheme: (t) => {
        document.documentElement.classList.toggle('dark', t === 'dark');
        set({ theme: t });
      },

      user: null,
      profile: null,
      campus: null,
      authChecked: false,
      setAuth: ({ user, profile, campus }) => set({ user, profile, campus, authChecked: true }),
      setAuthChecked: (v) => set({ authChecked: v }),
      clearAuth: () => set({ user: null, profile: null, campus: null, authChecked: true }),

      selectedSlotDate: 'today',
      setSelectedSlotDate: (selectedSlotDate) => set({ selectedSlotDate }),

      selectedSlot: '7:00 PM',
      setSelectedSlot: (selectedSlot) => set({ selectedSlot }),

      selectedDropPointId: null,
      setSelectedDropPointId: (id) => set({ selectedDropPointId: id }),

      timeFactor: 1,
      setTimeFactor: (f) => set({ timeFactor: f }),

      simulateRider: true,
      setSimulateRider: (simulateRider) => set({ simulateRider }),

      toasts: [],
      pushToast: (t) => {
        const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
        set((s) => ({ toasts: [...s.toasts.slice(-3), { ...t, id }] }));
        setTimeout(() => {
          set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) }));
        }, 3800);
      },
      dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),

      flyCartPulse: 0,
      triggerFlyCart: () => set((s) => ({ flyCartPulse: s.flyCartPulse + 1 })),
    }),
    {
      name: 'campus-pool-app',
      partialize: (state) => ({
        theme: state.theme,
        selectedSlotDate: state.selectedSlotDate,
        selectedSlot: state.selectedSlot,
        selectedDropPointId: state.selectedDropPointId,
      }),
    },
  ),
);
