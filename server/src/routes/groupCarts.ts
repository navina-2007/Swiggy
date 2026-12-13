import { Router } from 'express';
import { ALGO_CONSTANTS } from '../../../shared/constants';
import { addGroupCartItemSchema, createGroupCartSchema } from '../../../shared/schemas';
import { getDb, hydrateGroupCart } from '../db';
import { AuthedRequest, requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errors';
import { validateBody } from '../middleware/validate';

const router = Router();

router.get('/', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT DISTINCT gc.*
       FROM group_carts gc
       LEFT JOIN group_cart_items gci ON gci.group_cart_id = gc.id
       WHERE gc.host_id = ? OR gci.user_id = ?
       ORDER BY gc.created_at DESC`,
    )
    .all(req.userId, req.userId) as any[];

  res.json({ groupCarts: rows.map((r) => hydrateGroupCart(db, r)) });
});

router.post('/', requireAuth, validateBody(createGroupCartSchema), (req: AuthedRequest, res) => {
  const db = getDb();
  const id = `gc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const inviteCode = Math.random().toString(36).slice(2, 8).toUpperCase();
  const createdAt = new Date().toISOString();

  db.prepare(
    `INSERT INTO group_carts (id, host_id, campus_id, title, occasion, slot_time, invite_code, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'OPEN', ?)`,
  ).run(id, req.userId, req.body.campusId, req.body.title, req.body.occasion, req.body.slotTime, inviteCode, createdAt);

  const row = db.prepare('SELECT * FROM group_carts WHERE id = ?').get(id);
  res.status(201).json({ groupCart: hydrateGroupCart(db, row) });
});

router.get('/:code', (req, res, next) => {
  try {
    const db = getDb();
    const row = db
      .prepare(`SELECT * FROM group_carts WHERE UPPER(invite_code) = UPPER(?) OR id = ?`)
      .get(req.params.code, req.params.code) as any;
    if (!row) throw new AppError(404, 'NOT_FOUND', 'Group cart not found. Check your invite link.');
    res.json({ groupCart: hydrateGroupCart(db, row) });
  } catch (err) {
    next(err);
  }
});

router.post('/:code/items', requireAuth, validateBody(addGroupCartItemSchema), (req: AuthedRequest, res, next) => {
  try {
    const db = getDb();
    const cart = db
      .prepare(`SELECT * FROM group_carts WHERE UPPER(invite_code) = UPPER(?) OR id = ?`)
      .get(req.params.code, req.params.code) as any;
    if (!cart) throw new AppError(404, 'NOT_FOUND', 'Group cart not found.');
    if (cart.status !== 'OPEN') {
      throw new AppError(400, 'GROUP_LOCKED', 'This group cart has already been locked by the host.');
    }

    const menuItem = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(req.body.menuItemId) as any;
    if (!menuItem) throw new AppError(400, 'INVALID_ITEM', 'Menu item not found.');

    const existingRestRows = db
      .prepare(
        `SELECT DISTINCT m.restaurant_id
         FROM group_cart_items gci
         JOIN menu_items m ON m.id = gci.menu_item_id
         WHERE gci.group_cart_id = ?`,
      )
      .all(cart.id) as { restaurant_id: string }[];
    const restSet = new Set(existingRestRows.map((r) => r.restaurant_id));
    restSet.add(menuItem.restaurant_id);
    if (restSet.size > ALGO_CONSTANTS.MAX_PICKUPS_PER_TRIP) {
      throw new AppError(
        400,
        'TOO_MANY_RESTAURANTS',
        `Group orders allow up to ${ALGO_CONSTANTS.MAX_PICKUPS_PER_TRIP} restaurants per pooled trip.`,
      );
    }

    db.prepare(
      `INSERT INTO group_cart_items (id, group_cart_id, user_id, menu_item_id, qty, options_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(
      `gci-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      cart.id,
      req.userId,
      menuItem.id,
      req.body.qty,
      JSON.stringify(req.body.options || {}),
    );

    const updated = db.prepare('SELECT * FROM group_carts WHERE id = ?').get(cart.id);
    res.status(201).json({ groupCart: hydrateGroupCart(db, updated) });
  } catch (err) {
    next(err);
  }
});

router.delete('/:code/items/:itemId', requireAuth, (req: AuthedRequest, res, next) => {
  try {
    const db = getDb();
    const cart = db
      .prepare(`SELECT * FROM group_carts WHERE UPPER(invite_code) = UPPER(?) OR id = ?`)
      .get(req.params.code, req.params.code) as any;
    if (!cart) throw new AppError(404, 'NOT_FOUND', 'Group cart not found.');
    if (cart.status !== 'OPEN') throw new AppError(400, 'GROUP_LOCKED', 'Group cart is locked.');

    db.prepare(`DELETE FROM group_cart_items WHERE id = ? AND group_cart_id = ?`).run(req.params.itemId, cart.id);
    const updated = db.prepare('SELECT * FROM group_carts WHERE id = ?').get(cart.id);
    res.json({ groupCart: hydrateGroupCart(db, updated) });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/lock', requireAuth, (req: AuthedRequest, res, next) => {
  try {
    const db = getDb();
    const cart = db.prepare(`SELECT * FROM group_carts WHERE id = ?`).get(req.params.id) as any;
    if (!cart) throw new AppError(404, 'NOT_FOUND', 'Group cart not found.');
    if (cart.host_id !== req.userId) {
      throw new AppError(403, 'FORBIDDEN', 'Only the group host can lock this cart.');
    }

    const itemCount = (
      db.prepare('SELECT COUNT(*) as c FROM group_cart_items WHERE group_cart_id = ?').get(cart.id) as { c: number }
    ).c;
    if (itemCount === 0) {
      throw new AppError(400, 'EMPTY_CART', 'Add at least one item before locking.');
    }

    db.prepare(`UPDATE group_carts SET status = 'LOCKED' WHERE id = ?`).run(cart.id);
    const updated = db.prepare('SELECT * FROM group_carts WHERE id = ?').get(cart.id);
    res.json({ groupCart: hydrateGroupCart(db, updated) });
  } catch (err) {
    next(err);
  }
});

export default router;
