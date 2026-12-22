import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { MenuItem } from '@shared/types';

export interface CartItem {
  key: string;
  menuItemId: string;
  restaurantId: string;
  restaurantName: string;
  region?: string;
  name: string;
  isVeg: boolean;
  imageUrl: string;
  unitPrice: number;
  qty: number;
  options: Record<string, string[]>;
}

interface CartState {
  items: CartItem[];
  notes: string;
  voucherCode: string | null;
  redeemPoints: number;
  comboId: string | null;
  addItem: (item: MenuItem, qty: number, options: Record<string, string[]>, unitPrice: number) => void;
  updateQty: (key: string, delta: number) => void;
  removeItem: (key: string) => void;
  setNotes: (notes: string) => void;
  setVoucherCode: (code: string | null) => void;
  setCouponCode: (code: string | null) => void;
  setRedeemPoints: (pts: number) => void;
  setComboId: (id: string | null) => void;
  clearCart: () => void;
  setItemsDirectly: (items: CartItem[]) => void;
}

export function makeCartKey(menuItemId: string, options: Record<string, string[]>): string {
  const sortedEntries = Object.entries(options)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}:${[...v].sort().join(',')}`);
  return `${menuItemId}__${sortedEntries.join('|')}`;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      notes: '',
      voucherCode: null,
      redeemPoints: 0,
      comboId: null,

      addItem: (menuItem, qty, options, unitPrice) => {
        const key = makeCartKey(menuItem.id, options);
        const existing = get().items.find((i) => i.key === key);
        if (existing) {
          set({
            items: get().items.map((i) => (i.key === key ? { ...i, qty: i.qty + qty } : i)),
          });
        } else {
          set({
            items: [
              ...get().items,
              {
                key,
                menuItemId: menuItem.id,
                restaurantId: menuItem.restaurantId,
                restaurantName: menuItem.restaurantName || 'Campus Kitchen',
                region: menuItem.region,
                name: menuItem.name,
                isVeg: menuItem.isVeg,
                imageUrl: menuItem.imageUrl,
                unitPrice,
                qty,
                options,
              },
            ],
          });
        }
      },

      updateQty: (key, delta) => {
        const next = get()
          .items.map((i) => (i.key === key ? { ...i, qty: i.qty + delta } : i))
          .filter((i) => i.qty > 0);
        set({ items: next });
      },

      removeItem: (key) => set({ items: get().items.filter((i) => i.key !== key) }),
      setNotes: (notes) => set({ notes }),
      setVoucherCode: (voucherCode) => set({ voucherCode }),
      setCouponCode: (voucherCode) => set({ voucherCode }),
      setRedeemPoints: (redeemPoints) => set({ redeemPoints }),
      setComboId: (comboId) => set({ comboId }),
      clearCart: () => set({ items: [], notes: '', voucherCode: null, redeemPoints: 0, comboId: null }),
      setItemsDirectly: (items) => set({ items }),
    }),
    {
      name: 'campus-pool-cart',
    },
  ),
);
