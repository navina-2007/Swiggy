import type Database from 'better-sqlite3';
import type {
  Batch,
  BudgetCombo,
  Campus,
  CampusRoadGraph,
  DropPoint,
  GroupCart,
  MenuItem,
  NotificationItem,
  Order,
  Restaurant,
  RouteInfo,
  SimulatedRider,
  StudentProfile,
  User,
} from '../../../shared/types';
import { ALGO_CONSTANTS } from '../../../shared/constants';
import { haversineKm } from '../algorithms/clustering';
import { calculateBulkDiscount, calculateRiderEarnings, getDynamicFee, getNextTierInfo } from '../algorithms/pricing';
import { getSlotCutoffAt, isSlotOpen, type SlotDateOption } from '../algorithms/slots';

export function getDemoNow(db: Database.Database): Date {
  const row = db
    .prepare(`SELECT value FROM sim_state WHERE key = 'demo_clock_iso'`)
    .get() as { value: string } | undefined;
  if (row?.value) {
    const parsed = new Date(row.value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

export function getSimulateRiderEnabled(db: Database.Database): boolean {
  const row = db
    .prepare(`SELECT value FROM sim_state WHERE key = 'simulate_rider'`)
    .get() as { value: string } | undefined;
  return row ? row.value !== '0' : true;
}

export function mapUser(row: any): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    avatarUrl: row.avatar_url ?? null,
    createdAt: row.created_at,
  };
}

export function mapProfile(row: any): StudentProfile {
  return {
    userId: row.user_id,
    campusId: row.campus_id ?? '',
    collegeIdNumber: row.college_id_number || '',
    hostel: row.hostel,
    room: row.room,
    diet: row.diet,
    budgetMin: row.budget_min,
    budgetMax: row.budget_max,
    cuisines: JSON.parse(row.cuisines_json || '[]'),
    points: row.points,
    tier: row.tier,
    onboarded: Boolean(row.onboarded),
    notifyBatchClosing: Boolean(row.notify_batch_closing),
    notifyFeeDrop: Boolean(row.notify_fee_drop),
    notifyRiderUpdates: Boolean(row.notify_rider_updates),
    referralCode: row.referral_code || '',
  };
}

export function mapCampus(row: any): Campus {
  return {
    id: row.id,
    name: row.name,
    shortName: row.short_name,
    city: row.city,
    distanceFromCityKm: row.distance_from_city_km,
    lat: row.lat,
    lng: row.lng,
    slotTimes: JSON.parse(row.slot_times_json || '[]'),
    batchCapacity: row.batch_capacity,
    batchWindowMin: row.batch_window_min,
    mainGateName: row.main_gate_name || `${row.name} Main Gate`,
  };
}

export function mapDropPoint(row: any): DropPoint {
  return {
    id: row.id,
    campusId: row.campus_id,
    name: row.name,
    landmark: row.landmark,
    lat: row.lat,
    lng: row.lng,
    discount: row.discount,
  };
}

export function mapRestaurant(row: any, campus?: Campus | null): Restaurant {
  const distanceKm = campus
    ? Number(haversineKm(row.lat, row.lng, campus.lat, campus.lng).toFixed(1))
    : undefined;
  return {
    id: row.id,
    name: row.name,
    citySet: row.city_set === 'trichy' ? 'trichy' : 'chennai',
    region: row.region || 'Chennai',
    cuisines: JSON.parse(row.cuisines_json || '[]'),
    priceRange: row.price_range || '₹₹',
    rating: row.rating,
    reviewCount: row.review_count,
    lat: row.lat,
    lng: row.lng,
    prepTimeMin: row.prep_time_min,
    coverUrl: row.cover_url,
    logoUrl: row.logo_url || row.cover_url,
    isVeg: Boolean(row.is_veg),
    distanceKm,
    batchAvailable: row.city_set !== 'trichy',
  };
}

export function mapMenuItem(row: any): MenuItem {
  return {
    id: row.id,
    restaurantId: row.restaurant_id,
    restaurantName: row.restaurant_name,
    category: row.category,
    region: row.region || row.rest_region || 'Chennai',
    name: row.name,
    description: row.description,
    price: row.price,
    isVeg: Boolean(row.is_veg),
    imageUrl: row.image_url,
    options: JSON.parse(row.options_json || '[]'),
    isPopular: Boolean(row.is_popular),
  };
}

export function mapCombo(row: any): BudgetCombo {
  return {
    id: row.id,
    restaurantId: row.restaurant_id,
    restaurantName: row.restaurant_name || 'Campus Kitchen',
    region: row.region || 'Chennai',
    title: row.title,
    description: row.description,
    price: row.price,
    originalPrice: row.original_price,
    tierCap: row.tier_cap as 99 | 149 | 199,
    isVeg: Boolean(row.is_veg),
    imageUrl: row.image_url,
    items: JSON.parse(row.items_json || '[]'),
  };
}

export function mapRider(row: any): SimulatedRider {
  return {
    id: row.id,
    name: row.name,
    rating: row.rating,
    vehicle: row.vehicle,
    avatarUrl: row.avatar_url,
    phone: row.phone,
    status: row.status,
    currentLat: row.current_lat ?? undefined,
    currentLng: row.current_lng ?? undefined,
  };
}

export function mapRoute(row: any): RouteInfo {
  return {
    id: row.id,
    batchId: row.batch_id,
    stops: JSON.parse(row.stops_json || '[]'),
    polyline: JSON.parse(row.polyline_json || '[]'),
    alternativePolyline: JSON.parse(row.alternative_polyline_json || '[]'),
    distanceKm: row.distance_km,
    etaMinutes: JSON.parse(row.eta_json || '{}'),
    comparison: row.comparison_json ? JSON.parse(row.comparison_json) : null,
  };
}

export function loadRoadGraph(db: Database.Database, campusId: string): CampusRoadGraph | null {
  const row = db
    .prepare('SELECT * FROM road_graphs WHERE campus_id = ?')
    .get(campusId) as any;
  if (!row) return null;
  return {
    campusId: row.campus_id,
    gateNodeId: row.gate_node_id,
    nodes: JSON.parse(row.nodes_json || '[]'),
    edges: JSON.parse(row.edges_json || '[]'),
  };
}

/**
 * Hydrates a batch strictly enforcing privacy:
 * NO other student's userId, name, avatar, phone, college ID or hostel is ever returned.
 * Only anonymised labels ("Order #1", "Order #2", ...) are exposed.
 */
export function hydrateBatch(db: Database.Database, row: any, viewerUserId?: string): Batch {
  const orders = db
    .prepare(
      `SELECT o.id, o.user_id
       FROM orders o
       WHERE o.batch_id = ? AND o.status != 'CANCELLED'
       ORDER BY o.created_at ASC, o.id ASC`,
    )
    .all(row.id) as { id: string; user_id: string }[];

  const restaurants = db
    .prepare(
      `SELECT DISTINCT r.id, r.name
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       JOIN menu_items m ON m.id = oi.menu_item_id
       JOIN restaurants r ON r.id = m.restaurant_id
       WHERE o.batch_id = ? AND o.status != 'CANCELLED'`,
    )
    .all(row.id) as { id: string; name: string }[];

  const orderCount = orders.length;
  const feeTier = getDynamicFee(orderCount, row.capacity);
  const next = getNextTierInfo(orderCount, row.capacity);

  const participants = orders.map((o, idx) => ({
    label: `Order #${idx + 1}`,
    orderNumber: idx + 1,
    isSelf: viewerUserId ? o.user_id === viewerUserId : false,
  }));

  const campusRow = db
    .prepare('SELECT distance_from_city_km FROM campuses WHERE id = ?')
    .get(row.campus_id) as { distance_from_city_km: number } | undefined;
  const approxDist = campusRow?.distance_from_city_km ?? 22;
  const est = calculateRiderEarnings({
    ordersCount: Math.max(1, orderCount),
    pooledDistanceKm: approxDist,
    naiveSoloDistanceKm: approxDist * 2 * Math.max(1, orderCount),
  });

  return {
    id: row.id,
    campusId: row.campus_id,
    slotTime: row.slot_time,
    slotDate: row.slot_date || 'today',
    status: row.status,
    capacity: row.capacity,
    orderCount,
    closesAt: row.closes_at,
    feeTier,
    routeId: row.route_id ?? null,
    riderId: row.rider_id ?? null,
    restaurants,
    participants,
    nextTierNeeded: next.needed,
    nextTierFee: next.nextFee,
    estimatedRiderEarnings: est.earningsPerTrip,
  };
}

export function hydrateOrder(db: Database.Database, row: any, viewerUserId?: string): Order {
  const itemRows = db
    .prepare(
      `SELECT oi.*, m.name, m.is_veg, m.restaurant_id, r.name as restaurant_name
       FROM order_items oi
       JOIN menu_items m ON m.id = oi.menu_item_id
       JOIN restaurants r ON r.id = m.restaurant_id
       WHERE oi.order_id = ?`,
    )
    .all(row.id) as any[];

  const items = itemRows.map((i) => ({
    id: i.id,
    orderId: i.order_id,
    menuItemId: i.menu_item_id,
    name: i.name,
    restaurantId: i.restaurant_id,
    restaurantName: i.restaurant_name,
    isVeg: Boolean(i.is_veg),
    qty: i.qty,
    options: JSON.parse(i.options_json || '{}'),
    unitPrice: i.price,
    lineTotal: i.price * i.qty,
  }));

  const payRow = db.prepare('SELECT * FROM payments WHERE order_id = ?').get(row.id) as any;
  const dpRow = row.drop_point_id
    ? (db.prepare('SELECT name FROM drop_points WHERE id = ?').get(row.drop_point_id) as any)
    : null;
  const batchRow = row.batch_id
    ? (db.prepare('SELECT * FROM batches WHERE id = ?').get(row.batch_id) as any)
    : null;
  const batch = batchRow ? hydrateBatch(db, batchRow, viewerUserId ?? row.user_id) : null;

  const routeRow =
    batchRow?.route_id
      ? (db.prepare('SELECT * FROM routes WHERE id = ?').get(batchRow.route_id) as any)
      : null;
  const riderRow =
    batchRow?.rider_id
      ? (db.prepare('SELECT * FROM simulated_riders WHERE id = ?').get(batchRow.rider_id) as any)
      : null;
  const revRow = db.prepare('SELECT * FROM reviews WHERE order_id = ?').get(row.id) as any;

  const soloComparisonFee = Math.round(ALGO_CONSTANTS.BASE_FEE * ALGO_CONSTANTS.SOLO_MULTIPLIER);
  const moneySaved = Math.max(0, soloComparisonFee - row.delivery_fee);
  const demoNow = getDemoNow(db);
  const slotDate = (row.slot_date === 'tomorrow' ? 'tomorrow' : 'today') as SlotDateOption;
  const slotTime = row.slot_time || batchRow?.slot_time || '7:00 PM';
  const cutoffAt = getSlotCutoffAt(slotTime, slotDate, demoNow).toISOString();
  const canEditBeforeCutoff =
    row.status === 'PLACED' &&
    (!batchRow || batchRow.status === 'OPEN') &&
    isSlotOpen(slotTime, slotDate, demoNow);

  return {
    id: row.id,
    userId: row.user_id,
    batchId: row.batch_id ?? null,
    mode: row.mode,
    status: row.status,
    slotDate,
    slotTime,
    subtotal: row.subtotal,
    bulkDiscount: row.bulk_discount ?? 0,
    bulkItemCount: row.bulk_item_count ?? items.reduce((s, i) => s + i.qty, 0),
    voucherCode: row.voucher_code ?? null,
    voucherDiscount: row.voucher_discount ?? 0,
    tax: row.tax,
    deliveryFee: row.delivery_fee,
    discount: row.discount,
    total: row.total,
    dropPointId: row.drop_point_id ?? null,
    dropPointName: dpRow?.name ?? null,
    notes: row.notes ?? null,
    createdAt: row.created_at,
    cutoffAt,
    canEditBeforeCutoff,
    items,
    payment: payRow
      ? {
          id: payRow.id,
          orderId: payRow.order_id,
          method: payRow.method,
          status: payRow.status,
          amount: payRow.amount,
          splits: JSON.parse(payRow.split_json || '[]'),
        }
      : null,
    batch,
    route: routeRow ? mapRoute(routeRow) : null,
    rider: riderRow ? mapRider(riderRow) : null,
    review: revRow
      ? {
          id: revRow.id,
          orderId: revRow.order_id,
          foodRating: revRow.food_rating,
          riderRating: revRow.rider_rating,
          tags: JSON.parse(revRow.tags_json || '[]'),
          comment: revRow.comment,
          createdAt: revRow.created_at,
        }
      : null,
    soloComparisonFee,
    moneySaved,
  };
}

/**
 * Hydrates a group cart using anonymised member labels ("Host", "Member #1", ...)
 * so other students' personal names are never leaked across accounts.
 */
export function hydrateGroupCart(db: Database.Database, row: any, viewerUserId?: string): GroupCart {
  const itemRows = db
    .prepare(
      `SELECT gci.*, m.name as menu_item_name, m.price, m.is_veg, m.restaurant_id, r.name as restaurant_name
       FROM group_cart_items gci
       JOIN menu_items m ON m.id = gci.menu_item_id
       JOIN restaurants r ON r.id = m.restaurant_id
       WHERE gci.group_cart_id = ?
       ORDER BY gci.rowid ASC`,
    )
    .all(row.id) as any[];

  const memberIndex = new Map<string, string>();
  let nextNum = 1;
  const getLabel = (uid: string) => {
    if (viewerUserId && uid === viewerUserId) return 'You';
    if (uid === row.host_id) return 'Host';
    let label = memberIndex.get(uid);
    if (!label) {
      label = `Member #${nextNum++}`;
      memberIndex.set(uid, label);
    }
    return label;
  };

  const subtotal = itemRows.reduce((a, b) => a + b.price * b.qty, 0);
  const totalItems = itemRows.reduce((a, b) => a + b.qty, 0);
  const bulk = calculateBulkDiscount(subtotal, totalItems);

  return {
    id: row.id,
    hostId: row.host_id,
    isHost: viewerUserId ? row.host_id === viewerUserId : false,
    campusId: row.campus_id,
    title: row.title,
    occasion: row.occasion,
    slotDate: row.slot_date || 'today',
    slotTime: row.slot_time,
    inviteCode: row.invite_code,
    status: row.status,
    orderId: row.order_id ?? null,
    createdAt: row.created_at,
    totalItems,
    bulkDiscountPct: bulk.pct,
    bulkExtraPrepMin: bulk.extraPrepMin,
    items: itemRows.map((i) => ({
      id: i.id,
      groupCartId: i.group_cart_id,
      userId: i.user_id === viewerUserId ? i.user_id : 'redacted',
      memberLabel: getLabel(i.user_id),
      isSelf: viewerUserId ? i.user_id === viewerUserId : false,
      menuItemId: i.menu_item_id,
      menuItemName: i.menu_item_name,
      restaurantId: i.restaurant_id,
      restaurantName: i.restaurant_name,
      isVeg: Boolean(i.is_veg),
      qty: i.qty,
      unitPrice: i.price,
      options: JSON.parse(i.options_json || '{}'),
    })),
  };
}

export function mapNotification(row: any): NotificationItem {
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type,
    title: row.title,
    body: row.body,
    read: Boolean(row.read),
    createdAt: row.created_at,
  };
}
