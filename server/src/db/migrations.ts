import type Database from 'better-sqlite3';

function ensureColumn(db: Database.Database, table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function runMigrations(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      avatar_url TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS campuses (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      short_name TEXT NOT NULL,
      city TEXT NOT NULL,
      distance_from_city_km REAL NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      slot_times_json TEXT NOT NULL,
      batch_capacity INTEGER NOT NULL DEFAULT 10,
      batch_window_min INTEGER NOT NULL DEFAULT 20,
      main_gate_name TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS drop_points (
      id TEXT PRIMARY KEY,
      campus_id TEXT NOT NULL REFERENCES campuses(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      landmark TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      discount INTEGER NOT NULL DEFAULT 5
    );

    CREATE TABLE IF NOT EXISTS student_profiles (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      campus_id TEXT REFERENCES campuses(id),
      college_id_number TEXT NOT NULL DEFAULT '',
      hostel TEXT NOT NULL DEFAULT 'Hostel A',
      room TEXT NOT NULL DEFAULT '101',
      diet TEXT NOT NULL DEFAULT 'veg',
      budget_min INTEGER NOT NULL DEFAULT 80,
      budget_max INTEGER NOT NULL DEFAULT 300,
      cuisines_json TEXT NOT NULL DEFAULT '[]',
      points INTEGER NOT NULL DEFAULT 0,
      tier TEXT NOT NULL DEFAULT 'Bronze',
      onboarded INTEGER NOT NULL DEFAULT 0,
      notify_batch_closing INTEGER NOT NULL DEFAULT 1,
      notify_fee_drop INTEGER NOT NULL DEFAULT 1,
      notify_rider_updates INTEGER NOT NULL DEFAULT 1,
      referral_code TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS restaurants (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      city_set TEXT NOT NULL DEFAULT 'chennai',
      region TEXT NOT NULL DEFAULT 'Chennai',
      cuisines_json TEXT NOT NULL,
      price_range TEXT NOT NULL DEFAULT '₹₹',
      rating REAL NOT NULL,
      review_count INTEGER NOT NULL DEFAULT 120,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      prep_time_min INTEGER NOT NULL,
      cover_url TEXT NOT NULL,
      logo_url TEXT NOT NULL DEFAULT '',
      is_veg INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      region TEXT NOT NULL DEFAULT 'Chennai',
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      price INTEGER NOT NULL,
      is_veg INTEGER NOT NULL DEFAULT 1,
      image_url TEXT NOT NULL,
      options_json TEXT NOT NULL DEFAULT '[]',
      is_popular INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS combos (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      region TEXT NOT NULL DEFAULT 'Chennai',
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      price INTEGER NOT NULL,
      original_price INTEGER NOT NULL,
      tier_cap INTEGER NOT NULL,
      is_veg INTEGER NOT NULL DEFAULT 1,
      image_url TEXT NOT NULL,
      items_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS road_graphs (
      campus_id TEXT PRIMARY KEY REFERENCES campuses(id) ON DELETE CASCADE,
      gate_node_id TEXT NOT NULL,
      nodes_json TEXT NOT NULL,
      edges_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS simulated_riders (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      rating REAL NOT NULL,
      vehicle TEXT NOT NULL,
      avatar_url TEXT NOT NULL,
      phone TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'IDLE',
      current_lat REAL,
      current_lng REAL
    );

    CREATE TABLE IF NOT EXISTS batches (
      id TEXT PRIMARY KEY,
      campus_id TEXT NOT NULL REFERENCES campuses(id),
      slot_time TEXT NOT NULL,
      slot_date TEXT NOT NULL DEFAULT 'today',
      status TEXT NOT NULL DEFAULT 'OPEN',
      capacity INTEGER NOT NULL DEFAULT 10,
      closes_at TEXT NOT NULL,
      fee_tier INTEGER NOT NULL DEFAULT 49,
      route_id TEXT,
      rider_id TEXT REFERENCES simulated_riders(id),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS routes (
      id TEXT PRIMARY KEY,
      batch_id TEXT NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
      stops_json TEXT NOT NULL,
      polyline_json TEXT NOT NULL,
      alternative_polyline_json TEXT NOT NULL DEFAULT '[]',
      distance_km REAL NOT NULL,
      eta_json TEXT NOT NULL,
      comparison_json TEXT NOT NULL DEFAULT 'null'
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      batch_id TEXT REFERENCES batches(id),
      mode TEXT NOT NULL DEFAULT 'POOL',
      status TEXT NOT NULL DEFAULT 'PLACED',
      slot_date TEXT NOT NULL DEFAULT 'today',
      slot_time TEXT NOT NULL DEFAULT '7:00 PM',
      subtotal INTEGER NOT NULL,
      bulk_discount INTEGER NOT NULL DEFAULT 0,
      bulk_item_count INTEGER NOT NULL DEFAULT 0,
      voucher_code TEXT,
      voucher_discount INTEGER NOT NULL DEFAULT 0,
      tax INTEGER NOT NULL,
      delivery_fee INTEGER NOT NULL,
      discount INTEGER NOT NULL DEFAULT 0,
      total INTEGER NOT NULL,
      drop_point_id TEXT REFERENCES drop_points(id),
      notes TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      menu_item_id TEXT NOT NULL REFERENCES menu_items(id),
      qty INTEGER NOT NULL,
      options_json TEXT NOT NULL DEFAULT '{}',
      price INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      method TEXT NOT NULL,
      status TEXT NOT NULL,
      amount INTEGER NOT NULL,
      split_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS group_carts (
      id TEXT PRIMARY KEY,
      host_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      campus_id TEXT NOT NULL REFERENCES campuses(id),
      title TEXT NOT NULL,
      occasion TEXT NOT NULL,
      slot_date TEXT NOT NULL DEFAULT 'today',
      slot_time TEXT NOT NULL,
      invite_code TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'OPEN',
      order_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS group_cart_items (
      id TEXT PRIMARY KEY,
      group_cart_id TEXT NOT NULL REFERENCES group_carts(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      menu_item_id TEXT NOT NULL REFERENCES menu_items(id),
      qty INTEGER NOT NULL,
      options_json TEXT NOT NULL DEFAULT '{}'
    );

    CREATE TABLE IF NOT EXISTS vouchers (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      type TEXT NOT NULL,
      discount_type TEXT NOT NULL DEFAULT 'FLAT',
      discount_value INTEGER NOT NULL,
      max_discount INTEGER NOT NULL,
      min_order INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      usage_limit_per_user INTEGER NOT NULL DEFAULT 1,
      campus_id TEXT,
      region_tag TEXT,
      availability_hint TEXT NOT NULL DEFAULT 'Limited vouchers left',
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS voucher_redemptions (
      id TEXT PRIMARY KEY,
      voucher_id TEXT NOT NULL REFERENCES vouchers(id) ON DELETE CASCADE,
      voucher_code TEXT NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      discount_amount INTEGER NOT NULL,
      redeemed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rewards (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      points INTEGER NOT NULL,
      note TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
      food_rating INTEGER NOT NULL,
      rider_rating INTEGER NOT NULL,
      tags_json TEXT NOT NULL DEFAULT '[]',
      comment TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS saved_searches (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      query TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sim_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
    CREATE INDEX IF NOT EXISTS idx_orders_batch ON orders(batch_id);
    CREATE INDEX IF NOT EXISTS idx_batches_campus_status ON batches(campus_id, status);
    CREATE INDEX IF NOT EXISTS idx_menu_restaurant ON menu_items(restaurant_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read);
    CREATE INDEX IF NOT EXISTS idx_voucher_redemptions_user ON voucher_redemptions(user_id);
    CREATE INDEX IF NOT EXISTS idx_voucher_redemptions_voucher_user ON voucher_redemptions(voucher_id, user_id);
    CREATE INDEX IF NOT EXISTS idx_combos_tier ON combos(tier_cap);
  `);

  // Safe incremental columns for pre-existing DB files
  ensureColumn(db, 'campuses', 'main_gate_name', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'student_profiles', 'college_id_number', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'restaurants', 'city_set', "TEXT NOT NULL DEFAULT 'chennai'");
  ensureColumn(db, 'restaurants', 'region', "TEXT NOT NULL DEFAULT 'Chennai'");
  ensureColumn(db, 'restaurants', 'price_range', "TEXT NOT NULL DEFAULT '₹₹'");
  ensureColumn(db, 'restaurants', 'logo_url', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'menu_items', 'region', "TEXT NOT NULL DEFAULT 'Chennai'");
  ensureColumn(db, 'batches', 'slot_date', "TEXT NOT NULL DEFAULT 'today'");
  ensureColumn(db, 'routes', 'alternative_polyline_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, 'routes', 'comparison_json', "TEXT NOT NULL DEFAULT 'null'");
  ensureColumn(db, 'orders', 'slot_date', "TEXT NOT NULL DEFAULT 'today'");
  ensureColumn(db, 'orders', 'slot_time', "TEXT NOT NULL DEFAULT '7:00 PM'");
  ensureColumn(db, 'orders', 'bulk_discount', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'orders', 'bulk_item_count', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'orders', 'voucher_code', 'TEXT');
  ensureColumn(db, 'orders', 'voucher_discount', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'group_carts', 'slot_date', "TEXT NOT NULL DEFAULT 'today'");
}
