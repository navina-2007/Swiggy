import type Database from 'better-sqlite3';
import type {
  Batch,
  Campus,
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
import { getDynamicFee, getNextTierInfo } from '../algorithms/pricing';
import { haversineKm } from '../algorithms/clustering';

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
    cuisines: JSON.parse(row.cuisines_json || '[]'),
    rating: row.rating,
    reviewCount: row.review_count,
    lat: row.lat,
    lng: row.lng,
    prepTimeMin: row.prep_time_min,
    coverUrl: row.cover_url,
    isVeg: Boolean(row.is_veg),
    distanceKm,
    batchAvailable: true,
  };
}

export function mapMenuItem(row: any): MenuItem {
  return {
    id: row.id,
    restaurantId: row.restaurant_id,
    restaurantName: row.restaurant_name,
    category: row.category,
    name: row.name,
    description: row.description,
    price: row.price,
    isVeg: Boolean(row.is_veg),
    imageUrl: row.image_url,
    options: JSON.parse(row.options_json || '[]'),
    isPopular: Boolean(row.is_popular),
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
    distanceKm: row.distance_km,
    etaMinutes: JSON.parse(row.eta_json || '{}'),
  };
}

export function hydrateBatch(db: Database.Database, row: any): Batch {
  const orders = db
    .prepare(
      `SELECT o.id, o.user_id, u.name, u.avatar_url, sp.hostel
       FROM orders o
       JOIN users u ON u.id = o.user_id
       LEFT JOIN student_profiles sp ON sp.user_id = o.user_id
       WHERE o.batch_id = ? AND o.status != 'CANCELLED'`,
    )
    .all(row.id) as any[];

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

  // Deduplicate participants by userId
  const seenUsers = new Set<string>();
  const participants = [];
  for (const o of orders) {
    if (!seenUsers.has(o.user_id)) {
      seenUsers.add(o.user_id);
      participants.push({
        userId: o.user_id,
        name: o.name,
        avatarUrl: o.avatar_url ?? null,
        hostel: o.hostel || 'Campus Hostel',
      });
    }
  }

  return {
    id: row.id,
    campusId: row.campus_id,
    slotTime: row.slot_time,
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
  };
}

export function hydrateOrder(db: Database.Database, row: any): Order {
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
  const batch = batchRow ? hydrateBatch(db, batchRow) : null;

  const routeRow =
    batchRow?.route_id
      ? (db.prepare('SELECT * FROM routes WHERE id = ?').get(batchRow.route_id) as any)
      : null;
  const riderRow =
    batchRow?.rider_id
      ? (db.prepare('SELECT * FROM simulated_riders WHERE id = ?').get(batchRow.rider_id) as any)
      : null;
  const revRow = db.prepare('SELECT * FROM reviews WHERE order_id = ?').get(row.id) as any;

  const soloComparisonFee = 78;
  const moneySaved = Math.max(0, soloComparisonFee - row.delivery_fee);

  return {
    id: row.id,
    userId: row.user_id,
    batchId: row.batch_id ?? null,
    mode: row.mode,
    status: row.status,
    subtotal: row.subtotal,
    tax: row.tax,
    deliveryFee: row.delivery_fee,
    discount: row.discount,
    total: row.total,
    dropPointId: row.drop_point_id ?? null,
    dropPointName: dpRow?.name ?? null,
    notes: row.notes ?? null,
    createdAt: row.created_at,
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

export function hydrateGroupCart(db: Database.Database, row: any): GroupCart {
  const host = db.prepare('SELECT name FROM users WHERE id = ?').get(row.host_id) as { name: string } | undefined;
  const itemRows = db
    .prepare(
      `SELECT gci.*, u.name as user_name, m.name as menu_item_name, m.price, m.is_veg, m.restaurant_id, r.name as restaurant_name
       FROM group_cart_items gci
       JOIN users u ON u.id = gci.user_id
       JOIN menu_items m ON m.id = gci.menu_item_id
       JOIN restaurants r ON r.id = m.restaurant_id
       WHERE gci.group_cart_id = ?`,
    )
    .all(row.id) as any[];

  return {
    id: row.id,
    hostId: row.host_id,
    hostName: host?.name ?? 'Student Host',
    campusId: row.campus_id,
    title: row.title,
    occasion: row.occasion,
    slotTime: row.slot_time,
    inviteCode: row.invite_code,
    status: row.status,
    orderId: row.order_id ?? null,
    createdAt: row.created_at,
    items: itemRows.map((i) => ({
      id: i.id,
      groupCartId: i.group_cart_id,
      userId: i.user_id,
      userName: i.user_name,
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
