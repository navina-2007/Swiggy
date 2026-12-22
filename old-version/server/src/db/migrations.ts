import type Database from 'better-sqlite3';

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
      batch_window_min INTEGER NOT NULL DEFAULT 20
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
      cuisines_json TEXT NOT NULL,
      rating REAL NOT NULL,
      review_count INTEGER NOT NULL DEFAULT 120,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      prep_time_min INTEGER NOT NULL,
      cover_url TEXT NOT NULL,
      is_veg INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      price INTEGER NOT NULL,
      is_veg INTEGER NOT NULL DEFAULT 1,
      image_url TEXT NOT NULL,
      options_json TEXT NOT NULL DEFAULT '[]',
      is_popular INTEGER NOT NULL DEFAULT 0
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
      distance_km REAL NOT NULL,
      eta_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      batch_id TEXT REFERENCES batches(id),
      mode TEXT NOT NULL DEFAULT 'POOL',
      status TEXT NOT NULL DEFAULT 'PLACED',
      subtotal INTEGER NOT NULL,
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
  `);
}
