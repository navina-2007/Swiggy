import { Router } from 'express';
import { getDb, mapCampus, mapMenuItem, mapRestaurant } from '../db';
import { AppError } from '../middleware/errors';

const router = Router();

router.get('/', (req, res) => {
  const db = getDb();
  const campusId = String(req.query.campus || 'campus-1');
  const cuisine = String(req.query.cuisine || '').trim().toLowerCase();
  const vegOnly = req.query.veg === 'true' || req.query.veg === '1';
  const sort = String(req.query.sort || 'rating');

  const campusRow = db.prepare('SELECT * FROM campuses WHERE id = ?').get(campusId) as any;
  const campus = campusRow ? mapCampus(campusRow) : null;

  const rows = db.prepare('SELECT * FROM restaurants').all() as any[];
  let restaurants = rows.map((r) => mapRestaurant(r, campus));

  if (vegOnly) {
    restaurants = restaurants.filter((r) => r.isVeg);
  }
  if (cuisine && cuisine !== 'all') {
    restaurants = restaurants.filter((r) =>
      r.cuisines.some((c) => c.toLowerCase().includes(cuisine)),
    );
  }

  if (sort === 'distance') {
    restaurants.sort((a, b) => (a.distanceKm ?? 99) - (b.distanceKm ?? 99));
  } else if (sort === 'prep' || sort === 'fastest') {
    restaurants.sort((a, b) => a.prepTimeMin - b.prepTimeMin);
  } else {
    restaurants.sort((a, b) => b.rating - a.rating);
  }

  res.json({ restaurants });
});

router.get('/:id', (req, res, next) => {
  try {
    const db = getDb();
    const campusId = String(req.query.campus || 'campus-1');
    const row = db.prepare('SELECT * FROM restaurants WHERE id = ?').get(req.params.id) as any;
    if (!row) throw new AppError(404, 'NOT_FOUND', 'Restaurant not found.');
    const campusRow = db.prepare('SELECT * FROM campuses WHERE id = ?').get(campusId) as any;
    const campus = campusRow ? mapCampus(campusRow) : null;
    res.json({ restaurant: mapRestaurant(row, campus) });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/menu', (req, res, next) => {
  try {
    const db = getDb();
    const rest = db.prepare('SELECT id, name FROM restaurants WHERE id = ?').get(req.params.id) as any;
    if (!rest) throw new AppError(404, 'NOT_FOUND', 'Restaurant not found.');
    const rows = db
      .prepare(
        `SELECT m.*, r.name as restaurant_name
         FROM menu_items m
         JOIN restaurants r ON r.id = m.restaurant_id
         WHERE m.restaurant_id = ?`,
      )
      .all(req.params.id) as any[];
    const items = rows.map(mapMenuItem);
    const categories = [...new Set(items.map((i) => i.category))];
    res.json({ restaurantName: rest.name, categories, items });
  } catch (err) {
    next(err);
  }
});

export default router;
