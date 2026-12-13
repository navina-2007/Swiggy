import { Router } from 'express';
import { z } from 'zod';
import { CUISINE_OPTIONS } from '../../../shared/constants';
import { getDb, mapCampus, mapMenuItem, mapRestaurant } from '../db';
import { AuthedRequest, optionalAuth, requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const router = Router();

router.get('/', (req, res) => {
  const db = getDb();
  const q = String(req.query.q || '').trim().toLowerCase();
  const campusId = String(req.query.campus || 'campus-1');
  const vegOnly = req.query.veg === 'true';
  const minRating = Number(req.query.rating || 0);
  const maxPrice = Number(req.query.maxPrice || 10000);
  const maxTime = Number(req.query.maxTime || 120);
  const cuisine = String(req.query.cuisine || '').trim().toLowerCase();
  const sort = String(req.query.sort || 'relevance');

  const campusRow = db.prepare('SELECT * FROM campuses WHERE id = ?').get(campusId) as any;
  const campus = campusRow ? mapCampus(campusRow) : null;

  const restRows = db.prepare('SELECT * FROM restaurants').all() as any[];
  let restaurants = restRows.map((r) => mapRestaurant(r, campus)).filter((r) => {
    if (vegOnly && !r.isVeg) return false;
    if (minRating && r.rating < minRating) return false;
    if (maxTime && r.prepTimeMin > maxTime) return false;
    if (cuisine && !r.cuisines.some((c) => c.toLowerCase().includes(cuisine))) return false;
    if (q) {
      const hay = `${r.name} ${r.cuisines.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const itemRows = db
    .prepare(
      `SELECT m.*, r.name as restaurant_name, r.rating as rest_rating, r.prep_time_min, r.cuisines_json
       FROM menu_items m
       JOIN restaurants r ON r.id = m.restaurant_id`,
    )
    .all() as any[];

  let dishes = itemRows
    .filter((row) => {
      if (vegOnly && !row.is_veg) return false;
      if (minRating && row.rest_rating < minRating) return false;
      if (row.price > maxPrice) return false;
      if (maxTime && row.prep_time_min > maxTime) return false;
      if (cuisine) {
        const cuisines: string[] = JSON.parse(row.cuisines_json || '[]');
        if (!cuisines.some((c) => c.toLowerCase().includes(cuisine))) return false;
      }
      if (q) {
        const hay = `${row.name} ${row.description} ${row.category} ${row.restaurant_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .map((row) => ({
      ...mapMenuItem(row),
      restaurantRating: row.rest_rating as number,
      prepTimeMin: row.prep_time_min as number,
    }));

  if (sort === 'price_asc') {
    dishes.sort((a, b) => a.price - b.price);
  } else if (sort === 'rating') {
    dishes.sort((a, b) => b.restaurantRating - a.restaurantRating);
    restaurants.sort((a, b) => b.rating - a.rating);
  } else if (sort === 'fastest') {
    dishes.sort((a, b) => a.prepTimeMin - b.prepTimeMin);
    restaurants.sort((a, b) => a.prepTimeMin - b.prepTimeMin);
  }

  res.json({ dishes, restaurants });
});

router.get('/suggest', (req, res) => {
  const db = getDb();
  const q = String(req.query.q || '').trim().toLowerCase();
  const trending = ['Biryani', 'Masala Dosa', 'Paneer Roll', 'Momos', 'Veg Thali', 'Filter Coffee'];

  if (!q) {
    res.json({ dishes: [], restaurants: [], cuisines: [], trending });
    return;
  }

  const dishRows = db
    .prepare(
      `SELECT m.id, m.name, m.price, m.is_veg, m.restaurant_id, r.name as restaurant_name
       FROM menu_items m
       JOIN restaurants r ON r.id = m.restaurant_id
       WHERE LOWER(m.name) LIKE ?
       LIMIT 6`,
    )
    .all(`%${q}%`) as any[];

  const restRows = db
    .prepare(`SELECT id, name, rating, cover_url FROM restaurants WHERE LOWER(name) LIKE ? LIMIT 4`)
    .all(`%${q}%`) as any[];

  const cuisines = CUISINE_OPTIONS.filter((c) => c.toLowerCase().includes(q));

  res.json({
    dishes: dishRows.map((d) => ({
      id: d.id,
      name: d.name,
      price: d.price,
      isVeg: Boolean(d.is_veg),
      restaurantId: d.restaurant_id,
      restaurantName: d.restaurant_name,
    })),
    restaurants: restRows.map((r) => ({
      id: r.id,
      name: r.name,
      rating: r.rating,
      coverUrl: r.cover_url,
    })),
    cuisines,
    trending,
  });
});

router.get('/recent', optionalAuth, (req: AuthedRequest, res) => {
  if (!req.userId) {
    res.json({ recent: [] });
    return;
  }
  const db = getDb();
  const rows = db
    .prepare(`SELECT query, created_at FROM saved_searches WHERE user_id = ? ORDER BY created_at DESC LIMIT 8`)
    .all(req.userId) as { query: string; created_at: string }[];
  res.json({ recent: rows.map((r) => r.query) });
});

router.post('/recent', requireAuth, validateBody(z.object({ query: z.string().trim().min(1).max(60) })), (req: AuthedRequest, res) => {
  const db = getDb();
  db.prepare(`DELETE FROM saved_searches WHERE user_id = ? AND LOWER(query) = LOWER(?)`).run(req.userId, req.body.query);
  db.prepare(`INSERT INTO saved_searches (id, user_id, query, created_at) VALUES (?, ?, ?, ?)`).run(
    `srch-${Date.now()}`,
    req.userId,
    req.body.query,
    new Date().toISOString(),
  );
  res.json({ ok: true });
});

router.delete('/recent', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  db.prepare(`DELETE FROM saved_searches WHERE user_id = ?`).run(req.userId);
  res.json({ ok: true });
});

export default router;
