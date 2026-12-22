import { Router } from 'express';
import { applyVoucherSchema } from '../../../shared/schemas';
import type { VoucherOffer, VoucherRedemptionSelf } from '../../../shared/types';
import { getDb, getDemoNow } from '../db';
import { AuthedRequest, requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errors';
import { validateBody } from '../middleware/validate';

const router = Router();

export interface VoucherValidationResult {
  valid: boolean;
  voucherId?: string;
  code?: string;
  title?: string;
  discountAmount: number;
  reason?: string;
}

/**
 * Strictly validates a voucher server-side for the authenticated user ID from JWT.
 * Enforces: active, expiry, min order, per-user usage limit, campus eligibility,
 * region eligibility, bulk threshold, student-ID check, and one-voucher-per-order rule.
 */
export function evaluateVoucherForUser(params: {
  db: ReturnType<typeof getDb>;
  userId: string;
  code: string;
  subtotal: number;
  campusId?: string;
  totalItems: number;
  regions: string[];
}): VoucherValidationResult {
  const { db, userId, code, subtotal, campusId, totalItems, regions } = params;
  const cleanCode = code.trim().toUpperCase();
  const row = db
    .prepare(`SELECT * FROM vouchers WHERE UPPER(code) = ? AND is_active = 1`)
    .get(cleanCode) as any;

  if (!row) {
    return { valid: false, discountAmount: 0, reason: 'Invalid or unknown voucher code.' };
  }

  const now = getDemoNow(db);
  if (new Date(row.expires_at).getTime() < now.getTime()) {
    return { valid: false, discountAmount: 0, reason: `Voucher ${cleanCode} has expired.` };
  }

  if (subtotal < row.min_order) {
    return {
      valid: false,
      discountAmount: 0,
      reason: `Minimum order of ₹${row.min_order} required for ${cleanCode}.`,
    };
  }

  const usedCount = (
    db
      .prepare(`SELECT COUNT(*) as c FROM voucher_redemptions WHERE voucher_id = ? AND user_id = ?`)
      .get(row.id, userId) as { c: number }
  ).c;

  if (usedCount >= row.usage_limit_per_user) {
    return {
      valid: false,
      discountAmount: 0,
      reason: `You have reached the usage limit (${row.usage_limit_per_user}) for ${cleanCode}.`,
    };
  }

  const profile = db
    .prepare(`SELECT campus_id, college_id_number FROM student_profiles WHERE user_id = ?`)
    .get(userId) as { campus_id: string; college_id_number: string } | undefined;

  const effectiveCampus = campusId || profile?.campus_id || '';
  if (row.campus_id && effectiveCampus && row.campus_id !== effectiveCampus) {
    return {
      valid: false,
      discountAmount: 0,
      reason: `${cleanCode} is not eligible for your selected college campus.`,
    };
  }

  if (row.type === 'WELCOME') {
    const priorOrders = (
      db
        .prepare(`SELECT COUNT(*) as c FROM orders WHERE user_id = ? AND status != 'CANCELLED'`)
        .get(userId) as { c: number }
    ).c;
    if (priorOrders > 0 && usedCount > 0) {
      return { valid: false, discountAmount: 0, reason: `${cleanCode} is only for your first order.` };
    }
  }

  if (row.type === 'BULK' && totalItems < 10) {
    return {
      valid: false,
      discountAmount: 0,
      reason: `${cleanCode} requires a bulk order of 10 or more items.`,
    };
  }

  if (row.type === 'STUDENT_ID' && (!profile?.college_id_number || profile.college_id_number.length < 3)) {
    return {
      valid: false,
      discountAmount: 0,
      reason: `Add your College ID / Roll Number in Profile to unlock ${cleanCode}.`,
    };
  }

  if (row.region_tag) {
    const tnSet = new Set(['kongu', 'nellai', 'arcot / ambur', 'chettinad', 'madurai', 'chennai']);
    const matchesRegion =
      regions.length === 0 ||
      regions.some((r) => r.toLowerCase() === String(row.region_tag).toLowerCase() || tnSet.has(r.toLowerCase()));
    if (!matchesRegion) {
      return {
        valid: false,
        discountAmount: 0,
        reason: `${cleanCode} applies to regional Tamil Nadu dishes.`,
      };
    }
  }

  let discountAmount = 0;
  if (row.discount_type === 'PERCENT') {
    discountAmount = Math.min(row.max_discount, Math.round((subtotal * row.discount_value) / 100));
  } else {
    discountAmount = Math.min(row.max_discount, row.discount_value);
  }
  discountAmount = Math.min(discountAmount, Math.floor(subtotal));

  return {
    valid: true,
    voucherId: row.id,
    code: row.code,
    title: row.title,
    discountAmount,
  };
}

/**
 * Private voucher wallet — strictly scoped to req.userId from the httpOnly JWT.
 * Never returns other users' redemptions, counts, or personal data.
 */
router.get('/', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  const profile = db
    .prepare(`SELECT campus_id, college_id_number FROM student_profiles WHERE user_id = ?`)
    .get(userId) as { campus_id: string; college_id_number: string } | undefined;

  const voucherRows = db
    .prepare(`SELECT * FROM vouchers WHERE is_active = 1 ORDER BY min_order ASC`)
    .all() as any[];

  const myRedemptions = db
    .prepare(`SELECT voucher_id, COUNT(*) as c FROM voucher_redemptions WHERE user_id = ? GROUP BY voucher_id`)
    .all(userId) as { voucher_id: string; c: number }[];
  const usedMap = new Map(myRedemptions.map((r) => [r.voucher_id, r.c]));

  const offers: VoucherOffer[] = voucherRows.map((row) => {
    const userUsedCount = usedMap.get(row.id) ?? 0;
    const userRemainingUses = Math.max(0, row.usage_limit_per_user - userUsedCount);
    const campusMatch = !row.campus_id || row.campus_id === profile?.campus_id;
    const notExpired = new Date(row.expires_at).getTime() >= getDemoNow(db).getTime();
    return {
      id: row.id,
      code: row.code,
      title: row.title,
      description: row.description,
      type: row.type,
      discountType: row.discount_type,
      discountValue: row.discount_value,
      maxDiscount: row.max_discount,
      minOrder: row.min_order,
      expiresAt: row.expires_at,
      usageLimitPerUser: row.usage_limit_per_user,
      campusId: row.campus_id,
      regionTag: row.region_tag,
      availabilityHint: row.availability_hint,
      userUsedCount,
      userRemainingUses,
      eligible: userRemainingUses > 0 && campusMatch && notExpired,
    };
  });

  const ownRedemptionRows = db
    .prepare(
      `SELECT vr.id, vr.voucher_code, v.title as voucher_title, vr.order_id, vr.discount_amount, vr.redeemed_at
       FROM voucher_redemptions vr
       JOIN vouchers v ON v.id = vr.voucher_id
       WHERE vr.user_id = ?
       ORDER BY vr.redeemed_at DESC`,
    )
    .all(userId) as any[];

  const redemptions: VoucherRedemptionSelf[] = ownRedemptionRows.map((r) => ({
    id: r.id,
    voucherCode: r.voucher_code,
    voucherTitle: r.voucher_title,
    orderId: r.order_id,
    discountAmount: r.discount_amount,
    redeemedAt: r.redeemed_at,
  }));

  const totalVoucherSavings = redemptions.reduce((sum, r) => sum + r.discountAmount, 0);

  res.json({
    offers,
    redemptions,
    totalVoucherSavings,
  });
});

router.get('/redemptions', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  // Always scoped strictly to authenticated req.userId — never accepts userId from query/body!
  const rows = db
    .prepare(
      `SELECT vr.id, vr.voucher_code, v.title as voucher_title, vr.order_id, vr.discount_amount, vr.redeemed_at
       FROM voucher_redemptions vr
       JOIN vouchers v ON v.id = vr.voucher_id
       WHERE vr.user_id = ?
       ORDER BY vr.redeemed_at DESC`,
    )
    .all(req.userId!) as any[];

  const redemptions: VoucherRedemptionSelf[] = rows.map((r) => ({
    id: r.id,
    voucherCode: r.voucher_code,
    voucherTitle: r.voucher_title,
    orderId: r.order_id,
    discountAmount: r.discount_amount,
    redeemedAt: r.redeemed_at,
  }));

  res.json({ redemptions });
});

router.post('/validate', requireAuth, validateBody(applyVoucherSchema), (req: AuthedRequest, res, next) => {
  try {
    const db = getDb();
    const result = evaluateVoucherForUser({
      db,
      userId: req.userId!,
      code: req.body.code,
      subtotal: req.body.subtotal,
      campusId: req.body.campusId,
      totalItems: req.body.totalItems,
      regions: req.body.regions,
    });
    if (!result.valid) {
      throw new AppError(400, 'INVALID_VOUCHER', result.reason || 'Voucher cannot be applied.');
    }
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
