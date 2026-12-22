export const ALGO_CONSTANTS = {
  BATCH_CAPACITY: 10,
  BATCH_WINDOW_MIN: 20,
  SLOT_CUTOFF_MIN: 45,
  MAX_PICKUPS_PER_TRIP: 3,
  MAX_PREP_GAP_MIN: 10,
  MAX_CLUSTER_RADIUS_KM: 8,
  BASE_FEE: 49,
  MIN_FEE: 9,
  COST_PER_KM: 8,
  RIDER_BASE_PAY_PER_ORDER: 18,
  AVG_SPEED_KMPH: 28,
  MIN_BATCH_ORDERS: 2,
  SOLO_MULTIPLIER: 1.6,
  DROP_POINT_DISCOUNT: 5,
  TAX_RATE: 0.05,
  BIKE_KM_PER_LITRE: 40,
  PETROL_PRICE_PER_LITRE: 101,
} as const;

export const SLOT_TIMES = ['12:30 PM', '7:00 PM'] as const;
export type SlotTime = (typeof SLOT_TIMES)[number];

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

export const TN_REGIONS = [
  {
    id: 'Kongu',
    label: 'Kongu',
    subtitle: 'Coimbatore • Erode • Salem',
    accent: '#C2410C',
    highlights: 'Mutton chukka, arisi paruppu sadam, ragi kali, kola urundai',
  },
  {
    id: 'Nellai',
    label: 'Nellai',
    subtitle: 'Tirunelveli',
    accent: '#B45309',
    highlights: 'Tirunelveli halwa, kothu parotta, sothi, idiyappam',
  },
  {
    id: 'Arcot / Ambur',
    label: 'Arcot / Ambur',
    subtitle: 'Ambur • Arcot • Vellore',
    accent: '#9A3412',
    highlights: 'Ambur biryani, makkan peda, dalcha',
  },
  {
    id: 'Chettinad',
    label: 'Chettinad',
    subtitle: 'Karaikudi • Sivaganga',
    accent: '#991B1B',
    highlights: 'Chicken chettinad, mutton kuzhambu, kuzhi paniyaram, pepper chicken',
  },
  {
    id: 'Madurai',
    label: 'Madurai',
    subtitle: 'Temple City Specials',
    accent: '#7C2D12',
    highlights: 'Parotta + salna, jigarthanda, kari dosai',
  },
  {
    id: 'Chennai',
    label: 'Chennai',
    subtitle: 'Street & Classic',
    accent: '#0F766E',
    highlights: 'Filter coffee, idli-vada, meals, sundal',
  },
] as const;

export const MULTI_CUISINE_REGION = 'Multi-cuisine' as const;

export const ALL_REGIONS = [
  'Kongu',
  'Nellai',
  'Arcot / Ambur',
  'Chettinad',
  'Madurai',
  'Chennai',
  'Multi-cuisine',
] as const;

export type RegionTag = (typeof ALL_REGIONS)[number];

export const CUISINE_OPTIONS = [
  'South Indian',
  'Biryani',
  'Parotta & Gravies',
  'Street Food & Tiffin',
  'North Indian',
  'Chinese & Noodles',
  'Cafe & Beverages',
  'Bakery & Desserts',
] as const;

export const BUDGET_TIERS = [99, 149, 199] as const;

export const BULK_DISCOUNT_TIERS = [
  { minItems: 50, pct: 12, label: '50+ items: 12% off', extraPrepMin: 35 },
  { minItems: 25, pct: 8, label: '25+ items: 8% off', extraPrepMin: 20 },
  { minItems: 10, pct: 5, label: '10+ items: 5% off', extraPrepMin: 12 },
] as const;

export const VOUCHER_TYPES = [
  'WELCOME',
  'BATCH_FILL',
  'FESTIVAL',
  'BULK',
  'STUDENT_ID',
  'REFERRAL',
] as const;

export type VoucherType = (typeof VOUCHER_TYPES)[number];

export const FICTIONAL_COLLEGE_DISCLAIMER = 'College names are fictional for demo purposes.';
