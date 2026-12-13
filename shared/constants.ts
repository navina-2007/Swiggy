export const ALGO_CONSTANTS = {
  BATCH_CAPACITY: 10,
  BATCH_WINDOW_MIN: 20,
  MAX_PICKUPS_PER_TRIP: 3,
  MAX_PREP_GAP_MIN: 10,
  MAX_CLUSTER_RADIUS_KM: 3,
  BASE_FEE: 49,
  MIN_FEE: 9,
  COST_PER_KM: 8,
  AVG_SPEED_KMPH: 25,
  MIN_BATCH_ORDERS: 2,
  SOLO_MULTIPLIER: 1.6,
  DROP_POINT_DISCOUNT: 5,
  TAX_RATE: 0.05,
} as const;

export const SLOT_TIMES = ['1:00 PM', '4:30 PM', '8:00 PM', '10:30 PM'] as const;

export const FEE_TIERS = [
  { minRatio: 0, maxRatio: 0.2, fee: 49, label: '<20%', minOrdersFor10: 0 },
  { minRatio: 0.2, maxRatio: 0.4, fee: 39, label: '20-40%', minOrdersFor10: 2 },
  { minRatio: 0.4, maxRatio: 0.6, fee: 29, label: '40-60%', minOrdersFor10: 4 },
  { minRatio: 0.6, maxRatio: 0.8, fee: 19, label: '60-80%', minOrdersFor10: 6 },
  { minRatio: 0.8, maxRatio: 1.01, fee: 9, label: '80-100%', minOrdersFor10: 8 },
] as const;

export const BATCH_STATUSES = [
  'OPEN',
  'LOCKED',
  'PREPARING',
  'PICKED_UP',
  'EN_ROUTE',
  'ARRIVED',
  'DELIVERED',
  'CANCELLED',
] as const;

export type BatchStatus = (typeof BATCH_STATUSES)[number];

export const ORDER_STATUSES = [
  'PLACED',
  'BATCH_LOCKED',
  'PREPARING',
  'PICKED_UP',
  'EN_ROUTE',
  'ARRIVED',
  'DELIVERED',
  'CANCELLED',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type DeliveryMode = 'POOL' | 'NEXT_BATCH' | 'SOLO';
export type DietPreference = 'veg' | 'non-veg' | 'eggetarian' | 'jain';
export type PaymentMethod = 'UPI' | 'CARD' | 'WALLET' | 'COD';
export type RewardTier = 'Bronze' | 'Silver' | 'Gold';

export const CUISINE_OPTIONS = [
  'North Indian',
  'South Indian',
  'Biryani',
  'Chinese & Momos',
  'Rolls & Wraps',
  'Street Food & Chaat',
  'Cafe & Beverages',
  'Desserts & Mithai',
] as const;

export const COUPONS: Record<string, { code: string; discountFlat: number; minSubtotal: number; description: string }> = {
  CAMPUS20: { code: 'CAMPUS20', discountFlat: 20, minSubtotal: 149, description: '₹20 off on orders above ₹149' },
  HOSTEL50: { code: 'HOSTEL50', discountFlat: 50, minSubtotal: 299, description: '₹50 off on group or large orders above ₹299' },
  FIRSTPOOL: { code: 'FIRSTPOOL', discountFlat: 30, minSubtotal: 99, description: '₹30 off your Campus Pool order above ₹99' },
};
