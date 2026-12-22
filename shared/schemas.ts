import { z } from 'zod';
import { SLOT_TIMES } from './constants';

export const signupSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Enter a valid college email'),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
  campusId: z.string().trim().min(1, 'Please select your college'),
  collegeIdNumber: z
    .string()
    .trim()
    .min(3, 'Enter your college ID / roll number')
    .max(30, 'College ID is too long'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
  campusId: z.string().trim().min(1, 'Please select your college').optional(),
  collegeIdNumber: z.string().trim().max(30).optional(),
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
  collegeIdNumber: z.string().trim().min(3).max(30).optional(),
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
  qty: z.number().int().min(1).max(100),
  options: z.record(z.string(), z.array(z.string())).optional().default({}),
});

export const splitEntrySchema = z.object({
  username: z.string().trim().min(1),
  amount: z.number().positive(),
});

export const checkoutSchema = z.object({
  items: z.array(checkoutItemSchema).min(1, 'Cart cannot be empty'),
  campusId: z.string().min(1),
  slotDate: z.enum(['today', 'tomorrow']).optional().default('today'),
  slotTime: z.enum(SLOT_TIMES),
  mode: z.enum(['POOL', 'NEXT_BATCH', 'SOLO']),
  batchId: z.string().nullable().optional(),
  dropPointId: z.string().nullable().optional(),
  voucherCode: z.string().trim().max(32).optional().nullable(),
  couponCode: z.string().trim().max(32).optional().nullable(),
  redeemPoints: z.number().int().min(0).optional().default(0),
  paymentMethod: z.enum(['UPI', 'CARD', 'WALLET', 'COD']),
  notes: z.string().trim().max(300).optional().nullable(),
  splits: z.array(splitEntrySchema).optional().default([]),
  groupCartId: z.string().optional().nullable(),
  comboId: z.string().optional().nullable(),
});

export const editOrderSchema = z.object({
  items: z.array(checkoutItemSchema).min(1).optional(),
  slotDate: z.enum(['today', 'tomorrow']).optional(),
  slotTime: z.enum(SLOT_TIMES).optional(),
  notes: z.string().trim().max(300).optional().nullable(),
});

export const applyVoucherSchema = z.object({
  code: z.string().trim().min(2).max(32),
  subtotal: z.number().min(0),
  campusId: z.string().min(1).optional(),
  totalItems: z.number().int().min(1).optional().default(1),
  regions: z.array(z.string()).optional().default([]),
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
  slotDate: z.enum(['today', 'tomorrow']).optional().default('today'),
  slotTime: z.enum(SLOT_TIMES),
  campusId: z.string().min(1),
});

export const addGroupCartItemSchema = z.object({
  menuItemId: z.string().min(1),
  qty: z.number().int().min(1).max(100),
  options: z.record(z.string(), z.array(z.string())).optional().default({}),
});

export const demoClockSchema = z.object({
  clockOverrideIso: z.string().nullable().optional(),
  timeOfDay: z.string().regex(/^\d{2}:\d{2}$/).optional(),
});

export const demoRiderToggleSchema = z.object({
  enabled: z.boolean().optional(),
  factor: z.union([z.literal(1), z.literal(10), z.literal(60)]).optional(),
});
