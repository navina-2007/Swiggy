import type {
  BatchStatus,
  DeliveryMode,
  DietPreference,
  OrderStatus,
  PaymentMethod,
  RegionTag,
  RewardTier,
  VoucherType,
} from './constants';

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
  collegeIdNumber: string;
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
  mainGateName: string;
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
  citySet: 'chennai' | 'trichy';
  region: RegionTag;
  cuisines: string[];
  priceRange: string;
  rating: number;
  reviewCount: number;
  lat: number;
  lng: number;
  prepTimeMin: number;
  coverUrl: string;
  logoUrl: string;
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
  region: RegionTag;
  name: string;
  description: string;
  price: number;
  isVeg: boolean;
  imageUrl: string;
  options: MenuItemOptionGroup[];
  isPopular?: boolean;
}

export interface BudgetCombo {
  id: string;
  restaurantId: string;
  restaurantName: string;
  region: RegionTag;
  title: string;
  description: string;
  price: number;
  originalPrice: number;
  tierCap: 99 | 149 | 199;
  isVeg: boolean;
  imageUrl: string;
  items: { menuItemId: string; name: string; qty: number }[];
}

export interface BatchParticipant {
  label: string;
  orderNumber: number;
  isSelf?: boolean;
}

export interface Batch {
  id: string;
  campusId: string;
  slotTime: string;
  slotDate: string;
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
  estimatedRiderEarnings?: number;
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
  orderLabels?: string[];
}

export interface RouteComparison {
  algorithm: 'dijkstra';
  optimisedDistanceKm: number;
  alternativeDistanceKm: number;
  naiveSoloDistanceKm: number;
  kmSaved: number;
  minutesSaved: number;
  fuelSavedLitres: number;
  fuelSavedRupees: number;
  optimisedDurationMin: number;
  petrolPricePerLitre: number;
  bikeKmPerLitre: number;
}

export interface RouteInfo {
  id: string;
  batchId: string;
  stops: RouteStop[];
  polyline: [number, number][];
  alternativePolyline: [number, number][];
  distanceKm: number;
  etaMinutes: Record<string, number>;
  comparison: RouteComparison | null;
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
  slotDate: string;
  slotTime: string;
  subtotal: number;
  bulkDiscount: number;
  bulkItemCount: number;
  voucherCode: string | null;
  voucherDiscount: number;
  tax: number;
  deliveryFee: number;
  discount: number;
  total: number;
  dropPointId: string | null;
  dropPointName: string | null;
  notes: string | null;
  createdAt: string;
  cutoffAt: string | null;
  canEditBeforeCutoff: boolean;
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
  memberLabel: string;
  isSelf?: boolean;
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
  isHost: boolean;
  campusId: string;
  title: string;
  occasion: string;
  slotDate: string;
  slotTime: string;
  inviteCode: string;
  status: 'OPEN' | 'LOCKED' | 'ORDERED';
  orderId: string | null;
  createdAt: string;
  totalItems: number;
  bulkDiscountPct: number;
  bulkExtraPrepMin: number;
  items: GroupCartItem[];
}

export interface VoucherOffer {
  id: string;
  code: string;
  title: string;
  description: string;
  type: VoucherType;
  discountType: 'FLAT' | 'PERCENT';
  discountValue: number;
  maxDiscount: number;
  minOrder: number;
  expiresAt: string;
  usageLimitPerUser: number;
  campusId: string | null;
  regionTag: RegionTag | null;
  availabilityHint: string;
  // Per-authenticated-user wallet fields only
  userUsedCount: number;
  userRemainingUses: number;
  eligible: boolean;
}

export interface VoucherRedemptionSelf {
  id: string;
  voucherCode: string;
  voucherTitle: string;
  orderId: string;
  discountAmount: number;
  redeemedAt: string;
}

export interface RewardEntry {
  id: string;
  userId: string;
  type: 'EARN' | 'REDEEM' | 'BONUS' | 'REFERRAL';
  points: number;
  note: string;
  createdAt: string;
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
  alternativePolyline: [number, number][];
  comparison: RouteComparison | null;
  isPlannedRoute: boolean;
  simulateRiderEnabled: boolean;
  demoNowIso: string;
}

export interface RiderTripSummary {
  batchId: string;
  campusId: string;
  campusName: string;
  slotDate: string;
  slotTime: string;
  status: BatchStatus;
  rider: SimulatedRider | null;
  ordersCount: number;
  stopsSequence: RouteStop[];
  totalDistanceKm: number;
  naiveSoloDistanceKm: number;
  earningsPerTrip: number;
  soloEquivalentEarnings: number;
  earningsPerKm: number;
  soloEarningsPerKm: number;
  comparison: RouteComparison | null;
}

export interface DemoControlsState {
  demoNowIso: string;
  clockOverrideIso: string | null;
  simulateRider: boolean;
  timeFactor: 1 | 10 | 60;
}

export interface RoadGraphNode {
  id: string;
  label: string;
  type: 'RESTAURANT' | 'JUNCTION' | 'GATE';
  lat: number;
  lng: number;
}

export interface RoadGraphEdge {
  from: string;
  to: string;
  distanceKm: number;
  timeMin: number;
  isAlternative?: boolean;
}

export interface CampusRoadGraph {
  campusId: string;
  gateNodeId: string;
  nodes: RoadGraphNode[];
  edges: RoadGraphEdge[];
}
