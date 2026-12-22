import bcrypt from 'bcrypt';
import type Database from 'better-sqlite3';
import { ALGO_CONSTANTS, SLOT_TIMES } from '../../../shared/constants';
import type { MenuItemOptionGroup } from '../../../shared/types';
import { computeBatchCloseTime } from '../algorithms/batching';
import { getDynamicFee } from '../algorithms/pricing';
import { optimiseRoute } from '../algorithms/routing';
import { buildAllCampusRoadGraphs } from './roadGraphs';
import {
  ADDON_OPTIONS,
  CAMPUS_SEEDS,
  COMBO_SEEDS,
  PORTION_OPTIONS,
  RESTAURANT_SEEDS,
  SPICE_OPTIONS,
} from './seedData';

const STUDENT_NAMES = [
  'Karthik Subramanian',
  'Divya Krishnan',
  'Aravind Narayanan',
  'Priyadharshini S',
  'Surya Prakash',
  'Keerthana R',
  'Vigneshwaran K',
  'Aishwarya Menon',
  'Dinesh Babu',
  'Nivetha Murugan',
  'Harish Raman',
  'Swathi Venkat',
  'Manoj Kumar',
  'Janani Rajendran',
  'Gokul Nath',
  'Deepika Balaji',
  'Saravanan M',
  'Lavanya Sundar',
  'Balaji Natarajan',
  'Shruti Iyer',
  'Naveen Selvam',
  'Roshini Chandran',
  'Praveen Kumar',
  'Meenakshi Devi',
  'Santhosh Raj',
  'Anitha Velu',
  'Ashwin Karthik',
  'Pavithra K',
  'Yuvaraj M',
  'Sindhuja R',
  'Kishore Anand',
  'Gayathri S',
  'Bharathwaj V',
  'Harini Mohan',
  'Senthil Nathan',
  'Soundarya P',
  'Vimal Raj',
  'Monisha T',
  'Raghavan K',
];

const HOSTELS = [
  'Kurinji Boys Hostel A',
  'Mullai Block B',
  'Marutham Hall C',
  'Neithal Girls Hostel',
  'Palai Tower D',
];

export function seedDatabaseIfEmpty(db: Database.Database, force = false): void {
  const existingCount = (db.prepare('SELECT COUNT(*) as c FROM campuses').get() as { c: number }).c;
  if (existingCount > 0 && !force) return;

  if (force) {
    db.exec(`
      DELETE FROM voucher_redemptions;
      DELETE FROM vouchers;
      DELETE FROM combos;
      DELETE FROM road_graphs;
      DELETE FROM saved_searches;
      DELETE FROM reviews;
      DELETE FROM notifications;
      DELETE FROM rewards;
      DELETE FROM group_cart_items;
      DELETE FROM group_carts;
      DELETE FROM payments;
      DELETE FROM order_items;
      DELETE FROM orders;
      DELETE FROM routes;
      DELETE FROM batches;
      DELETE FROM simulated_riders;
      DELETE FROM menu_items;
      DELETE FROM restaurants;
      DELETE FROM student_profiles;
      DELETE FROM drop_points;
      DELETE FROM campuses;
      DELETE FROM users;
      DELETE FROM sim_state;
    `);
  }

  const demoPasswordHash = bcrypt.hashSync('demo1234', 10);
  const now = new Date();
  const futureDays = (days: number) => new Date(now.getTime() + days * 86400_000).toISOString();

  const insertAll = db.transaction(() => {
    // 1. 5 Fictional Chennai-region Campuses — EXACTLY ONE delivery point each: "<Campus name> Main Gate"
    const insertCampus = db.prepare(`
      INSERT INTO campuses (id, name, short_name, city, distance_from_city_km, lat, lng, slot_times_json, batch_capacity, batch_window_min, main_gate_name)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertDrop = db.prepare(`
      INSERT INTO drop_points (id, campus_id, name, landmark, lat, lng, discount)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    for (const c of CAMPUS_SEEDS) {
      insertCampus.run(
        c.id,
        c.name,
        c.shortName,
        c.city,
        c.distanceKm,
        c.lat,
        c.lng,
        JSON.stringify(SLOT_TIMES),
        ALGO_CONSTANTS.BATCH_CAPACITY,
        ALGO_CONSTANTS.BATCH_WINDOW_MIN,
        c.mainGateName,
      );
      insertDrop.run(
        `dp-${c.id}-gate`,
        c.id,
        c.mainGateName,
        'Single campus-wide pickup point (Security Arch)',
        c.lat,
        c.lng,
        ALGO_CONSTANTS.DROP_POINT_DISCOUNT,
      );
    }

    // 2. 10 Chennai + 6 Trichy Fictional Restaurants, Cafes & Bakeries + Dishes
    const insertRest = db.prepare(`
      INSERT INTO restaurants (id, name, city_set, region, cuisines_json, price_range, rating, review_count, lat, lng, prep_time_min, cover_url, logo_url, is_veg)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertMenu = db.prepare(`
      INSERT INTO menu_items (id, restaurant_id, category, region, name, description, price, is_veg, image_url, options_json, is_popular)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const allMenuItems: Array<{
      id: string;
      restaurantId: string;
      citySet: 'chennai' | 'trichy';
      name: string;
      price: number;
      isVeg: number;
      prepTimeMin: number;
      restaurantName: string;
      lat: number;
      lng: number;
    }> = [];

    for (const r of RESTAURANT_SEEDS) {
      insertRest.run(
        r.id,
        r.name,
        r.citySet,
        r.region,
        JSON.stringify(r.cuisines),
        r.priceRange,
        r.rating,
        r.reviewCount,
        r.lat,
        r.lng,
        r.prep,
        `/images/restaurants/${r.id}.webp`,
        `/images/restaurants/${r.id}-logo.webp`,
        r.veg,
      );

      r.dishes.forEach((dish, idx) => {
        const itemId = `${r.id}-item-${idx + 1}`;
        const opts: MenuItemOptionGroup[] = [PORTION_OPTIONS];
        if (
          !dish.cat.includes('Beverage') &&
          !dish.cat.includes('Drink') &&
          !dish.cat.includes('Dessert') &&
          !dish.cat.includes('Sweet')
        ) {
          opts.push(SPICE_OPTIONS, ADDON_OPTIONS);
        }
        insertMenu.run(
          itemId,
          r.id,
          dish.cat,
          dish.region,
          dish.name,
          dish.desc,
          dish.price,
          dish.veg,
          dish.img,
          JSON.stringify(opts),
          dish.pop ? 1 : 0,
        );
        allMenuItems.push({
          id: itemId,
          restaurantId: r.id,
          citySet: r.citySet,
          name: dish.name,
          price: dish.price,
          isVeg: dish.veg,
          prepTimeMin: r.prep,
          restaurantName: r.name,
          lat: r.lat,
          lng: r.lng,
        });
      });
    }

    // 3. Student Budget Combos (Under ₹99 / ₹149 / ₹199)
    const insertCombo = db.prepare(`
      INSERT INTO combos (id, restaurant_id, region, title, description, price, original_price, tier_cap, is_veg, image_url, items_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const c of COMBO_SEEDS) {
      const rest = RESTAURANT_SEEDS.find((r) => r.id === c.restaurantId);
      if (!rest) continue;
      const resolvedItems = c.itemIndices.map((idx) => {
        const dish = rest.dishes[idx] || rest.dishes[0];
        return {
          menuItemId: `${rest.id}-item-${idx + 1}`,
          name: dish.name,
          qty: 1,
        };
      });
      insertCombo.run(
        c.id,
        c.restaurantId,
        c.region,
        c.title,
        c.description,
        c.price,
        c.originalPrice,
        c.tierCap,
        c.isVeg,
        c.img,
        JSON.stringify(resolvedItems),
      );
    }

    // 4. Campus Road Graphs for Dijkstra shortest-path routing
    const graphs = buildAllCampusRoadGraphs(CAMPUS_SEEDS, RESTAURANT_SEEDS);
    const insertGraph = db.prepare(`
      INSERT INTO road_graphs (campus_id, gate_node_id, nodes_json, edges_json)
      VALUES (?, ?, ?, ?)
    `);
    for (const g of graphs) {
      insertGraph.run(g.campusId, g.gateNodeId, JSON.stringify(g.nodes), JSON.stringify(g.edges));
    }

    // 5. Vouchers & Offers (server-validated, per-user privacy enforced)
    const insertVoucher = db.prepare(`
      INSERT INTO vouchers (id, code, title, description, type, discount_type, discount_value, max_discount, min_order, expires_at, usage_limit_per_user, campus_id, region_tag, availability_hint, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);

    insertVoucher.run(
      'vouch-welcome',
      'WELCOME50',
      'Welcome to Campus Pool',
      'Flat ₹50 off on your first pooled campus order above ₹149.',
      'WELCOME',
      'FLAT',
      50,
      50,
      149,
      futureDays(60),
      1,
      null,
      null,
      'Valid for new students • Limited vouchers left',
    );
    insertVoucher.run(
      'vouch-batchfill',
      'BATCHFILL25',
      'Batch Fill Bonus',
      '₹25 off when you join an active campus slot order above ₹120.',
      'BATCH_FILL',
      'FLAT',
      25,
      25,
      120,
      futureDays(30),
      3,
      null,
      null,
      'Available across all 5 campuses',
    );
    insertVoucher.run(
      'vouch-pongal',
      'PONGALFEAST',
      'Pongal & Regional TN Offer',
      '15% off (up to ₹60) on Kongu, Chettinad, Madurai or Nellai regional dishes.',
      'FESTIVAL',
      'PERCENT',
      15,
      60,
      199,
      futureDays(45),
      2,
      null,
      'Chettinad',
      'Limited festival vouchers left',
    );
    insertVoucher.run(
      'vouch-bulk',
      'HOSTELBULK',
      'Bulk & Club Event Voucher',
      'Flat ₹100 off on hostel or club group orders of 10+ items above ₹999.',
      'BULK',
      'FLAT',
      100,
      100,
      999,
      futureDays(45),
      5,
      null,
      null,
      'For bulk & event orders',
    );
    insertVoucher.run(
      'vouch-studentid',
      'STUDENTID20',
      'Verified Student ID Perk',
      '₹20 off every order above ₹99 with your saved college ID number.',
      'STUDENT_ID',
      'FLAT',
      20,
      20,
      99,
      futureDays(90),
      4,
      null,
      null,
      'Student-exclusive campus offer',
    );
    insertVoucher.run(
      'vouch-referral',
      'CAMPUSREF30',
      'Hostel Referral Reward',
      '₹30 off when a batch-mate joins using your referral code.',
      'REFERRAL',
      'FLAT',
      30,
      30,
      149,
      futureDays(60),
      3,
      'campus-1',
      null,
      'Campus-specific offer • Limited left',
    );

    // 6. Demo Student + 39 Fictional Peers
    const insertUser = db.prepare(`
      INSERT INTO users (id, name, email, phone, password_hash, avatar_url, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const insertProfile = db.prepare(`
      INSERT INTO student_profiles (user_id, campus_id, college_id_number, hostel, room, diet, budget_min, budget_max, cuisines_json, points, tier, onboarded, notify_batch_closing, notify_fee_drop, notify_rider_updates, referral_code)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 1, ?)
    `);

    const demoCreatedAt = new Date(now.getTime() - 14 * 86400_000).toISOString();
    insertUser.run(
      'user-demo',
      'Arjun Subramanian',
      'student@demo.com',
      '9840123456',
      demoPasswordHash,
      '/api/art/avatar/arjun-subramanian.svg',
      demoCreatedAt,
    );
    insertProfile.run(
      'user-demo',
      'campus-1',
      'SMIET22CS042',
      'Kurinji Boys Hostel A',
      '304',
      'non-veg',
      80,
      300,
      JSON.stringify(['Biryani', 'Parotta & Gravies', 'Cafe & Beverages']),
      420,
      'Silver',
      1,
      'ARJUN420',
    );

    const peerIds: string[] = [];
    STUDENT_NAMES.forEach((name, idx) => {
      const uid = `user-peer-${idx + 1}`;
      peerIds.push(uid);
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const email = `${slug}@demo-college.edu.in`;
      const phone = `98${String(40000000 + idx * 123457).slice(0, 8)}`;
      const campus = CAMPUS_SEEDS[idx % CAMPUS_SEEDS.length];
      const hostel = HOSTELS[idx % HOSTELS.length];
      const points = 120 + ((idx * 73) % 950);
      const tier = points >= 750 ? 'Gold' : points >= 300 ? 'Silver' : 'Bronze';
      const roll = `${campus.shortName}23IT${String(idx + 1).padStart(3, '0')}`;
      insertUser.run(uid, name, email, phone, demoPasswordHash, `/api/art/avatar/${slug}.svg`, demoCreatedAt);
      insertProfile.run(
        uid,
        campus.id,
        roll,
        hostel,
        String(101 + ((idx * 17) % 300)),
        idx % 3 === 0 ? 'non-veg' : 'veg',
        90,
        280,
        JSON.stringify(['South Indian', 'Biryani', 'Parotta & Gravies']),
        points,
        tier,
        1,
        `POOL${100 + idx}`,
      );
    });

    // 7. 8 Virtual Riders (Chennai hub)
    const riders = [
      { id: 'rider-1', name: 'Senthil Murugan', rating: 4.9, vehicle: 'TN-09 EV 4821', phone: '9840911223', lat: 12.996, lng: 80.197 },
      { id: 'rider-2', name: 'Prakash Rajendran', rating: 4.8, vehicle: 'TN-10 CP 1904', phone: '9840911224', lat: 12.998, lng: 80.201 },
      { id: 'rider-3', name: 'Muthu Kumaran', rating: 4.7, vehicle: 'TN-11 EV 7732', phone: '9840911225', lat: 12.992, lng: 80.195 },
      { id: 'rider-4', name: 'Faisal Ahmed', rating: 4.9, vehicle: 'TN-09 CP 5510', phone: '9840911226', lat: 13.001, lng: 80.199 },
      { id: 'rider-5', name: 'Saravana Vel', rating: 4.6, vehicle: 'TN-22 EV 3098', phone: '9840911227', lat: 12.994, lng: 80.202 },
      { id: 'rider-6', name: 'Ramesh Kannan', rating: 4.8, vehicle: 'TN-10 CP 8842', phone: '9840911228', lat: 12.999, lng: 80.194 },
      { id: 'rider-7', name: 'Sathish Kumar', rating: 4.7, vehicle: 'TN-09 EV 6214', phone: '9840911229', lat: 12.991, lng: 80.198 },
      { id: 'rider-8', name: 'Bala Subramani', rating: 4.9, vehicle: 'TN-11 CP 9103', phone: '9840911230', lat: 12.997, lng: 80.203 },
    ];
    const insertRider = db.prepare(`
      INSERT INTO simulated_riders (id, name, rating, vehicle, avatar_url, phone, status, current_lat, current_lng)
      VALUES (?, ?, ?, ?, ?, ?, 'IDLE', ?, ?)
    `);
    for (const rd of riders) {
      insertRider.run(
        rd.id,
        rd.name,
        rd.rating,
        rd.vehicle,
        `/api/art/avatar/${rd.name.toLowerCase().replace(/\s+/g, '-')}.svg`,
        rd.phone,
        rd.lat,
        rd.lng,
      );
    }

    // 8. Open live batches for all 5 campuses (ONLY 12:30 PM and 7:00 PM slots)
    const insertBatch = db.prepare(`
      INSERT INTO batches (id, campus_id, slot_time, slot_date, status, capacity, closes_at, fee_tier, route_id, rider_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertOrder = db.prepare(`
      INSERT INTO orders (id, user_id, batch_id, mode, status, slot_date, slot_time, subtotal, bulk_discount, bulk_item_count, voucher_code, voucher_discount, tax, delivery_fee, discount, total, drop_point_id, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 1, NULL, 0, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertOrderItem = db.prepare(`
      INSERT INTO order_items (id, order_id, menu_item_id, qty, options_json, price)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const insertPayment = db.prepare(`
      INSERT INTO payments (id, order_id, method, status, amount, split_json)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const insertRoute = db.prepare(`
      INSERT INTO routes (id, batch_id, stops_json, polyline_json, alternative_polyline_json, distance_km, eta_json, comparison_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const chennaiItems = allMenuItems.filter((m) => m.citySet === 'chennai');

    const openBatches = [
      { id: 'batch-live-1', campusId: 'campus-1', slot: '7:00 PM', slotDate: 'today', count: 6, minsLeft: 18 },
      { id: 'batch-live-2', campusId: 'campus-1', slot: '12:30 PM', slotDate: 'tomorrow', count: 4, minsLeft: 20 },
      { id: 'batch-live-3', campusId: 'campus-2', slot: '7:00 PM', slotDate: 'today', count: 5, minsLeft: 16 },
      { id: 'batch-live-4', campusId: 'campus-3', slot: '7:00 PM', slotDate: 'today', count: 3, minsLeft: 19 },
      { id: 'batch-live-5', campusId: 'campus-4', slot: '7:00 PM', slotDate: 'today', count: 7, minsLeft: 14 },
      { id: 'batch-live-6', campusId: 'campus-5', slot: '12:30 PM', slotDate: 'today', count: 5, minsLeft: 15 },
    ];

    let orderSeq = 1;
    for (const b of openBatches) {
      const closesAt = computeBatchCloseTime(now, b.minsLeft);
      const fee = getDynamicFee(b.count, ALGO_CONSTANTS.BATCH_CAPACITY);
      insertBatch.run(
        b.id,
        b.campusId,
        b.slot,
        b.slotDate,
        'OPEN',
        ALGO_CONSTANTS.BATCH_CAPACITY,
        closesAt,
        fee,
        null,
        null,
        now.toISOString(),
      );

      for (let i = 0; i < b.count; i++) {
        const uid = peerIds[(orderSeq + i * 3) % peerIds.length];
        const menuItem = chennaiItems[(i * 7) % Math.min(24, chennaiItems.length)];
        const oid = `ord-live-${orderSeq++}`;
        const sub = menuItem.price;
        const tax = Math.round(sub * ALGO_CONSTANTS.TAX_RATE);
        const delFee = Math.max(0, fee - ALGO_CONSTANTS.DROP_POINT_DISCOUNT);
        const total = sub + tax + delFee;
        const dpId = `dp-${b.campusId}-gate`;
        insertOrder.run(
          oid,
          uid,
          b.id,
          'POOL',
          'PLACED',
          b.slotDate,
          b.slot,
          sub,
          tax,
          delFee,
          ALGO_CONSTANTS.DROP_POINT_DISCOUNT,
          total,
          dpId,
          null,
          now.toISOString(),
        );
        insertOrderItem.run(`oi-${oid}`, oid, menuItem.id, 1, '{}', menuItem.price);
        insertPayment.run(`pay-${oid}`, oid, 'UPI', 'PAID', total, '[]');
      }
    }

    // 9. Historical DELIVERED batches (using Dijkstra road graph) + active EN_ROUTE sample for Rider Panel
    const insertReview = db.prepare(`
      INSERT INTO reviews (id, order_id, food_rating, rider_rating, tags_json, comment, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    for (let day = 1; day <= 6; day++) {
      const pastDate = new Date(now.getTime() - day * 86400_000);
      const batchId = `batch-past-${day}`;
      const routeId = `route-past-${day}`;
      const riderId = riders[day % riders.length].id;
      const campus = day <= 4 ? CAMPUS_SEEDS[0] : CAMPUS_SEEDS[day % CAMPUS_SEEDS.length];
      const graph = graphs.find((g) => g.campusId === campus.id) ?? null;
      const batchSize = 7 + (day % 3); // 7–9 students
      const feeTier = getDynamicFee(batchSize, 10);
      const slotTime = SLOT_TIMES[day % SLOT_TIMES.length];

      insertBatch.run(
        batchId,
        campus.id,
        slotTime,
        'today',
        'DELIVERED',
        10,
        pastDate.toISOString(),
        feeTier,
        routeId,
        riderId,
        pastDate.toISOString(),
      );

      const routeInputs: Parameters<typeof optimiseRoute>[0] = [];
      for (let j = 0; j < batchSize; j++) {
        const isDemoUser = day <= 4 && j === 0;
        const uid = isDemoUser ? 'user-demo' : peerIds[(day * 5 + j) % peerIds.length];
        const menuItem = chennaiItems[(day * 4 + (j % 3) * 8) % chennaiItems.length];
        const oid = `ord-past-${day}-${j}`;
        const qty = isDemoUser ? 2 : 1;
        const sub = menuItem.price * qty;
        const tax = Math.round(sub * ALGO_CONSTANTS.TAX_RATE);
        const delFee = Math.max(0, feeTier - ALGO_CONSTANTS.DROP_POINT_DISCOUNT);
        const total = sub + tax + delFee;
        const dpId = `dp-${campus.id}-gate`;

        insertOrder.run(
          oid,
          uid,
          batchId,
          'POOL',
          'DELIVERED',
          'today',
          slotTime,
          sub,
          tax,
          delFee,
          ALGO_CONSTANTS.DROP_POINT_DISCOUNT,
          total,
          dpId,
          'Collect at Main Gate security desk',
          pastDate.toISOString(),
        );
        insertOrderItem.run(
          `oi-${oid}`,
          oid,
          menuItem.id,
          qty,
          JSON.stringify({ 'Portion Size': ['Regular'] }),
          menuItem.price,
        );
        insertPayment.run(`pay-${oid}`, oid, isDemoUser ? 'UPI' : 'WALLET', 'PAID', total, '[]');

        if (isDemoUser && day <= 2) {
          insertReview.run(
            `rev-${oid}`,
            oid,
            5,
            5,
            JSON.stringify(['Hot food', 'On-time', 'Great savings']),
            'Fresh Ambur biryani delivered right to the main gate and saved ₹60+!',
            pastDate.toISOString(),
          );
        }

        routeInputs.push({
          orderId: oid,
          orderLabel: `Order #${j + 1}`,
          restaurantId: menuItem.restaurantId,
          restaurantName: menuItem.restaurantName,
          restaurantLat: menuItem.lat,
          restaurantLng: menuItem.lng,
          prepTimeMin: menuItem.prepTimeMin,
          dropPointId: dpId,
          dropPointName: campus.mainGateName,
          dropLat: campus.lat,
          dropLng: campus.lng,
        });
      }

      const opt = optimiseRoute(routeInputs, undefined, graph);
      insertRoute.run(
        routeId,
        batchId,
        JSON.stringify(opt.stops),
        JSON.stringify(opt.polyline),
        JSON.stringify(opt.alternativePolyline),
        opt.distanceKm,
        JSON.stringify(opt.etaMinutes),
        JSON.stringify(opt.comparison),
      );
    }

    // 10. Rewards history for demo user
    const insertReward = db.prepare(`
      INSERT INTO rewards (id, user_id, type, points, note, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertReward.run(
      'rew-1',
      'user-demo',
      'BONUS',
      150,
      'Welcome to Campus Pool bonus',
      new Date(now.getTime() - 6 * 86400_000).toISOString(),
    );
    insertReward.run(
      'rew-2',
      'user-demo',
      'EARN',
      90,
      'Pooled order delivered (9 orders, 1 rider, 1 trip)',
      new Date(now.getTime() - 4 * 86400_000).toISOString(),
    );
    insertReward.run(
      'rew-3',
      'user-demo',
      'EARN',
      80,
      'Pooled order delivered (7 orders, 1 rider, 1 trip)',
      new Date(now.getTime() - 3 * 86400_000).toISOString(),
    );
    insertReward.run(
      'rew-4',
      'user-demo',
      'EARN',
      100,
      '3-day Campus Pool streak bonus',
      new Date(now.getTime() - 1 * 86400_000).toISOString(),
    );

    // 11. Notifications for demo user
    const insertNotif = db.prepare(`
      INSERT INTO notifications (id, user_id, type, title, body, read, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertNotif.run(
      'notif-1',
      'user-demo',
      'FEE_DROP',
      '7:00 PM Batch hit ₹19 tier!',
      '6 orders from SMIET are pooled for the 7:00 PM trip. 2 more to unlock ₹9 delivery!',
      0,
      new Date(now.getTime() - 15 * 60_000).toISOString(),
    );
    insertNotif.run(
      'notif-2',
      'user-demo',
      'REWARD',
      'You reached Silver Tier!',
      'Welcome Arjun! You unlocked Silver perks and saved ₹260+ this week on Main Gate deliveries.',
      1,
      new Date(now.getTime() - 86400_000).toISOString(),
    );

    // 12. Sample Group Cart (supports bulk order discount demo)
    db.prepare(`
      INSERT INTO group_carts (id, host_id, campus_id, title, occasion, slot_date, slot_time, invite_code, status, order_id, created_at)
      VALUES (?, ?, ?, ?, ?, 'today', ?, ?, 'OPEN', NULL, ?)
    `).run('gc-demo-1', 'user-demo', 'campus-1', 'Hostel A Study Night Feast', 'Exam Night', '7:00 PM', 'EXAM700', now.toISOString());

    db.prepare(`
      INSERT INTO group_cart_items (id, group_cart_id, user_id, menu_item_id, qty, options_json)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run('gci-1', 'gc-demo-1', 'user-demo', 'rest-ch-1-item-1', 2, '{}');

    db.prepare(`
      INSERT INTO group_cart_items (id, group_cart_id, user_id, menu_item_id, qty, options_json)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run('gci-2', 'gc-demo-1', peerIds[0], 'rest-ch-4-item-5', 2, '{}');

    db.prepare(`INSERT OR REPLACE INTO sim_state (key, value) VALUES ('time_factor', '1')`).run();
    db.prepare(`INSERT OR REPLACE INTO sim_state (key, value) VALUES ('simulate_rider', '1')`).run();
  });

  insertAll();
}
