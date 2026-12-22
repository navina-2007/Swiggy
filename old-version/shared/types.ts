import type { BatchStatus, DeliveryMode, DietPreference, OrderStatus, PaymentMethod, RewardTier } from './constants';

export interface ApiErrorShape {
  error: {
    code: string;
    message: string;
    fields?: Record<string, string>;
  };
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  avatarUrl: string | null;
  createdAt: string;
}

export interface StudentProfile {
  userId: string;
  campusId: string;
  hostel: string;
  room: string;
  diet: DietPreference;
  budgetMin: number;
  budgetMax: number;
  cuisines: string[];
  points: number;
  tier: RewardTier;
  onboarded: boolean;
  notifyBatchClosing: boolean;
  notifyFeeDrop: boolean;
  notifyRiderUpdates: boolean;
  referralCode: string;
}

export interface AuthMeResponse {
  user: User;
  profile: StudentProfile | null;
  campus: Campus | null;
}

export interface Campus {
  id: string;
  name: string;
  shortName: string;
  city: string;
  distanceFromCityKm: number;
  lat: number;
  lng: number;
  slotTimes: string[];
  batchCapacity: number;
  batchWindowMin: number;
}

export interface DropPoint {
  id: string;
  campusId: string;
  name: string;
  landmark: string;
  lat: number;
  lng: number;
  discount: number;
}

export interface Restaurant {
  id: string;
  name: string;
  cuisines: string[];
  rating: number;
  reviewCount: number;
  lat: number;
  lng: number;
  prepTimeMin: number;
  coverUrl: string;
  isVeg: boolean;
  distanceKm?: number;
  batchAvailable?: boolean;
}

export interface MenuItemOptionChoice {
  label: string;
  priceDelta: number;
}

export interface MenuItemOptionGroup {
  name: string;
  required: boolean;
  multiSelect: boolean;
  choices: MenuItemOptionChoice[];
}

export interface MenuItem {
  id: string;
  restaurantId: string;
  restaurantName?: string;
  category: string;
  name: string;
  description: string;
  price: number;
  isVeg: boolean;
  imageUrl: string;
  options: MenuItemOptionGroup[];
  isPopular?: boolean;
}

export interface BatchParticipant {
  userId: string;
  name: string;
  avatarUrl: string | null;
  hostel: string;
}

export interface Batch {
  id: string;
  campusId: string;
  slotTime: string;
  status: BatchStatus;
  capacity: number;
  orderCount: number;
  closesAt: string;
  feeTier: number;
  routeId: string | null;
  riderId: string | null;
  restaurants: { id: string; name: string }[];
  participants: BatchParticipant[];
  nextTierNeeded: number | null;
  nextTierFee: number | null;
}

export interface RouteStop {
  seq: number;
  type: 'PICKUP' | 'DROP';
  refId: string;
  name: string;
  lat: number;
  lng: number;
  etaMin: number;
  orderIds: string[];
}

export interface RouteInfo {
  id: string;
  batchId: string;
  stops: RouteStop[];
  polyline: [number, number][];
  distanceKm: number;
  etaMinutes: Record<string, number>;
}

export interface SimulatedRider {
  id: string;
  name: string;
  rating: number;
  vehicle: string;
  avatarUrl: string;
  phone: string;
  status: 'IDLE' | 'ASSIGNED' | 'EN_ROUTE';
  currentLat?: number;
  currentLng?: number;
}

export interface OrderItem {
  id: string;
  orderId: string;
  menuItemId: string;
  name: string;
  restaurantId: string;
  restaurantName: string;
  isVeg: boolean;
  qty: number;
  options: Record<string, string[]>;
  unitPrice: number;
  lineTotal: number;
}

export interface SplitParticipant {
  username: string;
  name: string;
  amount: number;
  paid: boolean;
}

export interface Payment {
  id: string;
  orderId: string;
  method: PaymentMethod;
  status: 'PAID' | 'PENDING' | 'REFUNDED';
  amount: number;
  splits: SplitParticipant[];
}

export interface Order {
  id: string;
  userId: string;
  batchId: string | null;
  mode: DeliveryMode;
  status: OrderStatus;
  subtotal: number;
  tax: number;
  deliveryFee: number;
  discount: number;
  total: number;
  dropPointId: string | null;
  dropPointName: string | null;
  notes: string | null;
  createdAt: string;
  items: OrderItem[];
  payment: Payment | null;
  batch: Batch | null;
  route: RouteInfo | null;
  rider: SimulatedRider | null;
  review: Review | null;
  soloComparisonFee: number;
  moneySaved: number;
}

export interface GroupCartItem {
  id: string;
  groupCartId: string;
  userId: string;
  userName: string;
  menuItemId: string;
  menuItemName: string;
  restaurantId: string;
  restaurantName: string;
  isVeg: boolean;
  qty: number;
  unitPrice: number;
  options: Record<string, string[]>;
}

export interface GroupCart {
  id: string;
  hostId: string;
  hostName: string;
  campusId: string;
  title: string;
  occasion: string;
  slotTime: string;
  inviteCode: string;
  status: 'OPEN' | 'LOCKED' | 'ORDERED';
  orderId: string | null;
  createdAt: string;
  items: GroupCartItem[];
}

export interface RewardEntry {
  id: string;
  userId: string;
  type: 'EARN' | 'REDEEM' | 'BONUS' | 'REFERRAL';
  points: number;
  note: string;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  avatarUrl: string | null;
  hostel: string;
  points: number;
  tier: RewardTier;
  totalSaved: number;
  ordersCount: number;
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface Review {
  id: string;
  orderId: string;
  foodRating: number;
  riderRating: number;
  tags: string[];
  comment: string;
  createdAt: string;
}

export interface TrackingStreamPayload {
  orderId: string;
  status: OrderStatus;
  batchStatus: BatchStatus | null;
  batchOrderCount: number;
  batchCapacity: number;
  feeTier: number;
  closesAt: string | null;
  riderPosition: [number, number] | null;
  riderProgress: number;
  etaMinutes: number | null;
  stopsBeforeYours: number;
  distanceRemainingKm: number;
  stops: RouteStop[];
  polyline: [number, number][];
}

export interface DemoSimulationStep {
  stepIndex: number;
  phase: 'ARRIVAL' | 'BUCKET' | 'CLUSTER' | 'ROUTE_NN' | 'ROUTE_2OPT' | 'DONE';
  title: string;
  description: string;
  clusters: {
    id: string;
    color: string;
    orderCount: number;
    restaurants: string[];
    stops: RouteStop[];
    polyline: [number, number][];
    distanceKm: number;
  }[];
}

export interface DemoSimulationMetrics {
  totalDistanceKm: number;
  numTrips: number;
  totalDeliveryCost: number;
  fuelLiters: number;
  co2Kg: number;
  avgDeliveryTimeMin: number;
  avgOrdersPerTrip: number;
}

export interface DemoSimulationResult {
  campus: Campus;
  orderCount: number;
  capacity: number;
  windowMin: number;
  baseline: DemoSimulationMetrics;
  pooled: DemoSimulationMetrics;
  savings: {
    distancePct: number;
    tripsPct: number;
    costPct: number;
    fuelPct: number;
    timeDiffMin: number;
  };
  clusters: {
    id: string;
    color: string;
    orderCount: number;
    restaurants: { id: string; name: string; lat: number; lng: number }[];
    stops: RouteStop[];
    polyline: [number, number][];
    distanceKm: number;
    estimatedDurationMin: number;
  }[];
  steps: DemoSimulationStep[];
}
