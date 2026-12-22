import { z } from 'zod';
import { ALGO_CONSTANTS } from './constants';

export const signupSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Enter a valid college or personal email'),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
  rememberMe: z.boolean().optional().default(true),
});

export const verifyOtpSchema = z.object({
  email: z.string().trim().email(),
  otp: z.string().trim().regex(/^\d{6}$/, 'Enter a 6-digit OTP code'),
});

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/).optional(),
  campusId: z.string().min(1).optional(),
  hostel: z.string().trim().min(1).max(60).optional(),
  room: z.string().trim().min(1).max(20).optional(),
  diet: z.enum(['veg', 'non-veg', 'eggetarian', 'jain']).optional(),
  budgetMin: z.number().int().min(50).max(1000).optional(),
  budgetMax: z.number().int().min(80).max(2000).optional(),
  cuisines: z.array(z.string()).max(10).optional(),
  onboarded: z.boolean().optional(),
  notifyBatchClosing: z.boolean().optional(),
  notifyFeeDrop: z.boolean().optional(),
  notifyRiderUpdates: z.boolean().optional(),
});

export const checkoutItemSchema = z.object({
  menuItemId: z.string().min(1),
  qty: z.number().int().min(1).max(25),
  options: z.record(z.string(), z.array(z.string())).optional().default({}),
});

export const splitEntrySchema = z.object({
  username: z.string().trim().min(1),
  amount: z.number().positive(),
});

export const checkoutSchema = z.object({
  items: z.array(checkoutItemSchema).min(1, 'Cart cannot be empty'),
  campusId: z.string().min(1),
  slotTime: z.string().min(1),
  mode: z.enum(['POOL', 'NEXT_BATCH', 'SOLO']),
  batchId: z.string().nullable().optional(),
  dropPointId: z.string().nullable().optional(),
  couponCode: z.string().trim().optional().nullable(),
  redeemPoints: z.number().int().min(0).optional().default(0),
  paymentMethod: z.enum(['UPI', 'CARD', 'WALLET', 'COD']),
  notes: z.string().trim().max(300).optional().nullable(),
  splits: z.array(splitEntrySchema).optional().default([]),
  groupCartId: z.string().optional().nullable(),
});

export const reviewSchema = z.object({
  foodRating: z.number().int().min(1).max(5),
  riderRating: z.number().int().min(1).max(5),
  tags: z.array(z.string()).max(6).default([]),
  comment: z.string().trim().max(500).optional().default(''),
});

export const createGroupCartSchema = z.object({
  title: z.string().trim().min(2, 'Title is required').max(80),
  occasion: z.string().trim().min(2).max(40),
  slotTime: z.string().min(1),
  campusId: z.string().min(1),
});

export const addGroupCartItemSchema = z.object({
  menuItemId: z.string().min(1),
  qty: z.number().int().min(1).max(20),
  options: z.record(z.string(), z.array(z.string())).optional().default({}),
});

export const demoSimulateSchema = z.object({
  campusId: z.string().min(1),
  orders: z.number().int().min(10).max(200),
  capacity: z.number().int().min(3).max(20).default(ALGO_CONSTANTS.BATCH_CAPACITY),
  window: z.number().int().min(5).max(60).default(ALGO_CONSTANTS.BATCH_WINDOW_MIN),
});

export const timeFactorSchema = z.object({
  factor: z.union([z.literal(1), z.literal(10), z.literal(60)]),
});
