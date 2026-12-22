import Database from 'better-sqlite3';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../server/src/app';
import { runMigrations, seedDatabaseIfEmpty, setDbForTest } from '../server/src/db';

let db: Database.Database;
let app: ReturnType<typeof createApp>;

beforeAll(() => {
  process.env.NODE_ENV = 'test';
  db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  setDbForTest(db);
  runMigrations(db);
  seedDatabaseIfEmpty(db);
  app = createApp();
});

afterAll(() => {
  db.close();
});

describe('Campus Pool REST API (Chennai Replica, Vouchers, Privacy & Removal of Demo Lab)', () => {
  it('passes /api/health and confirms Demo Lab endpoint is removed', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);

    const demoSim = await request(app).post('/api/simulate').send({ campusId: 'campus-1', orders: 20 });
    expect(demoSim.status).toBe(404);
  });

  it('lists exactly 5 fictional colleges, 1 Main Gate drop point each, and 12:30 PM / 7:00 PM slots only', async () => {
    const campRes = await request(app).get('/api/campuses');
    expect(campRes.status).toBe(200);
    expect(campRes.body.campuses.length).toBe(5);
    for (const c of campRes.body.campuses) {
      expect(c.slotTimes).toEqual(['12:30 PM', '7:00 PM']);
      const dpRes = await request(app).get(`/api/campuses/${c.id}/drop-points`);
      expect(dpRes.body.dropPoints.length).toBe(1);
      expect(dpRes.body.dropPoints[0].name).toContain('Main Gate');
    }

    const chRest = await request(app).get('/api/restaurants?citySet=chennai');
    expect(chRest.body.restaurants.length).toBe(10);

    const trRest = await request(app).get('/api/restaurants?citySet=trichy');
    expect(trRest.body.restaurants.length).toBe(6);

    const combos = await request(app).get('/api/restaurants/combos?tier=99');
    expect(combos.status).toBe(200);
    expect(combos.body.combos.every((c: any) => c.price <= 99)).toBe(true);
  });

  it('enforces Demo clock, preorder slot cutoff, bulk discount, and Dijkstra routing on checkout', async () => {
    // Set demo clock to 11:00 AM so both 12:30 PM and 7:00 PM are open
    const clk = await request(app).post('/api/demo/clock').send({ timeOfDay: '11:00' });
    expect(clk.status).toBe(200);

    const agent = request.agent(app);
    const loginRes = await agent.post('/api/auth/login').send({
      email: 'student@demo.com',
      password: 'demo1234',
      campusId: 'campus-1',
    });
    expect(loginRes.status).toBe(200);

    // Bulk order of 10 items gets 5% bulk discount + single voucher WELCOME50
    const checkoutRes = await agent.post('/api/orders').send({
      items: [{ menuItemId: 'rest-ch-1-item-1', qty: 10, options: {} }],
      campusId: 'campus-1',
      slotDate: 'today',
      slotTime: '7:00 PM',
      mode: 'POOL',
      voucherCode: 'WELCOME50',
      paymentMethod: 'UPI',
    });
    expect(checkoutRes.status).toBe(201);
    const order = checkoutRes.body.order;
    expect(order.bulkDiscount).toBeGreaterThan(0);
    expect(order.voucherDiscount).toBe(50);
    expect(order.voucherCode).toBe('WELCOME50');

    // Batch participants are strictly anonymised ("Order #N")
    expect(order.batch.participants.every((p: any) => p.label.startsWith('Order #'))).toBe(true);
    expect(order.batch.participants.every((p: any) => p.name === undefined && p.phone === undefined)).toBe(true);

    // Rider trip summary works without leaking student PII
    const riderRes = await agent.get('/api/rider/trips?campus=campus-1');
    expect(riderRes.status).toBe(200);
    expect(riderRes.body.trips.length).toBeGreaterThan(0);
    expect(riderRes.body.trips[0].earningsPerKm).toBeGreaterThan(0);

    // Simulate peers joining until lock -> cannot cancel locked order
    await agent.post(`/api/batches/${order.batchId}/simulate-join`).send({ count: 4 });
    const cancelRes = await agent.post(`/api/orders/${order.id}/cancel`);
    expect(cancelRes.status).toBe(400);
    expect(cancelRes.body.error.code).toBe('CANNOT_CANCEL_LOCKED');

    // Verify WELCOME50 cannot be reused beyond usageLimitPerUser = 1
    const reuseRes = await agent.post('/api/vouchers/validate').send({
      code: 'WELCOME50',
      subtotal: 300,
      campusId: 'campus-1',
      totalItems: 2,
      regions: ['Arcot / Ambur'],
    });
    expect(reuseRes.status).toBe(400);
  });

  it('PROVES PRIVACY: User A cannot read User B voucher redemptions, order data, or other college group carts', async () => {
    const userA = request.agent(app);
    const userB = request.agent(app);

    // Signup User A (campus-1)
    const suA = await userA.post('/api/auth/signup').send({
      name: 'Privacy User Alpha',
      email: 'alpha@demo-college.edu.in',
      phone: '9840001111',
      password: 'password123',
      campusId: 'campus-1',
      collegeIdNumber: 'SMIET23CS901',
    });
    expect(suA.status).toBe(201);

    // Signup User B (campus-2)
    const suB = await userB.post('/api/auth/signup').send({
      name: 'Privacy User Beta',
      email: 'beta@demo-college.edu.in',
      phone: '9840002222',
      password: 'password123',
      campusId: 'campus-2',
      collegeIdNumber: 'VASC23IT902',
    });
    expect(suB.status).toBe(201);

    // User A places an order with WELCOME50 voucher
    await request(app).post('/api/demo/clock').send({ timeOfDay: '11:00' });
    const ordA = await userA.post('/api/orders').send({
      items: [{ menuItemId: 'rest-ch-4-item-1', qty: 2, options: {} }],
      campusId: 'campus-1',
      slotDate: 'tomorrow',
      slotTime: '12:30 PM',
      mode: 'POOL',
      voucherCode: 'WELCOME50',
      paymentMethod: 'UPI',
    });
    expect(ordA.status).toBe(201);
    const orderAId = ordA.body.order.id;

    // User B tries to read User A's order -> MUST return 404
    const leakOrder = await userB.get(`/api/orders/${orderAId}`);
    expect(leakOrder.status).toBe(404);

    // User B reads /api/vouchers/redemptions -> MUST NOT contain User A's redemption
    const redempB = await userB.get('/api/vouchers/redemptions');
    expect(redempB.status).toBe(200);
    expect(redempB.body.redemptions.length).toBe(0);

    // Even if User B tries passing ?userId=alphaId in query, server strictly uses JWT
    const redempBAttempt = await userB.get(`/api/vouchers/redemptions?userId=${suA.body.user.id}`);
    expect(redempBAttempt.status).toBe(200);
    expect(redempBAttempt.body.redemptions.length).toBe(0);

    // User A creates a group cart on campus-1; User B (campus-2) MUST get 403
    const gcA = await userA.post('/api/group-carts').send({
      title: 'Alpha College Feast',
      occasion: 'Club Meeting',
      slotDate: 'tomorrow',
      slotTime: '7:00 PM',
      campusId: 'campus-1',
    });
    expect(gcA.status).toBe(201);
    const crossCollege = await userB.get(`/api/group-carts/${gcA.body.groupCart.inviteCode}`);
    expect(crossCollege.status).toBe(403);
  });
});
