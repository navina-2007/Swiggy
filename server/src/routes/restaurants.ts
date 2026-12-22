import { Router } from 'express';
import { getDb, mapCampus, mapCombo, mapMenuItem, mapRestaurant } from '../db';
import { AppError } from '../middleware/errors';

const router = Router();

router.get('/', (req, res) => {
  const db = getDb();
  const campusId = String(req.query.campus || 'campus-1');
  const citySet = String(req.query.citySet || '').trim().toLowerCase();
  const region = String(req.query.region || '').trim().toLowerCase();
  const cuisine = String(req.query.cuisine || '').trim().toLowerCase();
  const vegOnly = req.query.veg === 'true' || req.query.veg === '1';
  const sort = String(req.query.sort || 'rating');

  const campusRow = db.prepare('SELECT * FROM campuses WHERE id = ?').get(campusId) as any;
  const campus = campusRow ? mapCampus(campusRow) : null;

  const rows = db.prepare('SELECT * FROM restaurants').all() as any[];
  let restaurants = rows.map((r) => mapRestaurant(r, campus));

  if (citySet === 'chennai' || citySet === 'trichy') {
    restaurants = restaurants.filter((r) => r.citySet === citySet);
  }
  if (vegOnly) {
    restaurants = restaurants.filter((r) => r.isVeg);
  }
  if (region && region !== 'all') {
    restaurants = restaurants.filter((r) => r.region.toLowerCase() === region);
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

router.get('/combos', (req, res) => {
  const db = getDb();
  const maxPrice = Number(req.query.tier || 0);
  const region = String(req.query.region || '').trim().toLowerCase();
  const rows = db
    .prepare(
      `SELECT c.*, r.name as restaurant_name
       FROM combos c
       JOIN restaurants r ON r.id = c.restaurant_id
       ORDER BY c.price ASC`,
    )
    .all() as any[];

  let combos = rows.map(mapCombo);
  if (maxPrice === 99 || maxPrice === 149 || maxPrice === 199) {
    combos = combos.filter((c) => c.price <= maxPrice);
  }
  if (region && region !== 'all') {
    combos = combos.filter((c) => c.region.toLowerCase() === region);
  }
  res.json({ combos });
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
    const rest = db.prepare('SELECT id, name, region FROM restaurants WHERE id = ?').get(req.params.id) as any;
    if (!rest) throw new AppError(404, 'NOT_FOUND', 'Restaurant not found.');
    const rows = db
      .prepare(
        `SELECT m.*, r.name as restaurant_name, r.region as rest_region
         FROM menu_items m
         JOIN restaurants r ON r.id = m.restaurant_id
         WHERE m.restaurant_id = ?`,
      )
      .all(req.params.id) as any[];
    const items = rows.map(mapMenuItem);
    const categories = [...new Set(items.map((i) => i.category))];
    const comboRows = db
      .prepare(
        `SELECT c.*, r.name as restaurant_name
         FROM combos c
         JOIN restaurants r ON r.id = c.restaurant_id
         WHERE c.restaurant_id = ?
         ORDER BY c.price ASC`,
      )
      .all(req.params.id) as any[];
    res.json({
      restaurantName: rest.name,
      region: rest.region,
      categories,
      items,
      combos: comboRows.map(mapCombo),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
