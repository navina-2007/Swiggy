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

describe('Campus Pool REST API', () => {
  it('passes /api/health', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  it('lists seeded campuses, drop points, restaurants, and menu items', async () => {
    const campRes = await request(app).get('/api/campuses');
    expect(campRes.status).toBe(200);
    expect(campRes.body.campuses.length).toBe(4);

    const dpRes = await request(app).get('/api/campuses/campus-1/drop-points');
    expect(dpRes.status).toBe(200);
    expect(dpRes.body.dropPoints.length).toBe(3);

    const restRes = await request(app).get('/api/restaurants?campus=campus-1');
    expect(restRes.status).toBe(200);
    expect(restRes.body.restaurants.length).toBeGreaterThanOrEqual(12);

    const menuRes = await request(app).get('/api/restaurants/rest-1/menu');
    expect(menuRes.status).toBe(200);
    expect(menuRes.body.items.length).toBeGreaterThanOrEqual(8);
  });

  it('authenticates demo student, creates pooled order, simulates peers, and enforces cancel rules', async () => {
    const agent = request.agent(app);

    const loginRes = await agent.post('/api/auth/login').send({
      email: 'student@demo.com',
      password: 'demo1234',
      rememberMe: true,
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.email).toBe('student@demo.com');

    // Checkout order into open batch
    const checkoutRes = await agent.post('/api/orders').send({
      items: [{ menuItemId: 'rest-1-item-1', qty: 2, options: {} }],
      campusId: 'campus-1',
      slotTime: '8:00 PM',
      mode: 'POOL',
      dropPointId: 'dp-campus-1-1',
      paymentMethod: 'UPI',
    });
    expect(checkoutRes.status).toBe(201);
    const order = checkoutRes.body.order;
    expect(order.subtotal).toBe(498); // 2 * 249 computed on server
    expect(order.status).toBe('PLACED');

    // Simulate peers joining until batch locks
    const simJoinRes = await agent.post(`/api/batches/${order.batchId}/simulate-join`).send({ count: 4 });
    expect(simJoinRes.status).toBe(200);
    expect(simJoinRes.body.batch.status).toBe('LOCKED');

    // Attempting to cancel after batch lock should be rejected
    const cancelRes = await agent.post(`/api/orders/${order.id}/cancel`);
    expect(cancelRes.status).toBe(400);
    expect(cancelRes.body.error.code).toBe('CANNOT_CANCEL_LOCKED');
  });

  it('supports signup -> OTP -> onboarding -> group cart -> Demo Lab simulation', async () => {
    const agent = request.agent(app);

    const suRes = await agent.post('/api/auth/signup').send({
      name: 'Test Student',
      email: 'teststudent@college.edu.in',
      phone: '9812345678',
      password: 'password123',
    });
    expect(suRes.status).toBe(201);

    const otpRes = await agent.post('/api/auth/verify-otp').send({
      email: 'teststudent@college.edu.in',
      otp: '123456',
    });
    expect(otpRes.status).toBe(200);
    expect(otpRes.body.verified).toBe(true);

    // Create group cart
    const gcRes = await agent.post('/api/group-carts').send({
      title: 'Night Study Group',
      occasion: 'Exam Night',
      slotTime: '10:30 PM',
      campusId: 'campus-1',
    });
    expect(gcRes.status).toBe(201);
    const inviteCode = gcRes.body.groupCart.inviteCode;

    const addGcRes = await agent.post(`/api/group-carts/${inviteCode}/items`).send({
      menuItemId: 'rest-2-item-1',
      qty: 2,
    });
    expect(addGcRes.status).toBe(201);
    expect(addGcRes.body.groupCart.items.length).toBe(1);

    // Run Demo Lab simulation
    const simRes = await agent.post('/api/simulate').send({
      campusId: 'campus-1',
      orders: 40,
      capacity: 10,
      window: 20,
    });
    expect(simRes.status).toBe(200);
    expect(simRes.body.pooled.numTrips).toBeLessThan(simRes.body.baseline.numTrips);
    expect(simRes.body.pooled.totalDistanceKm).toBeLessThan(simRes.body.baseline.totalDistanceKm);
    expect(simRes.body.steps.length).toBe(6);
  });
});
