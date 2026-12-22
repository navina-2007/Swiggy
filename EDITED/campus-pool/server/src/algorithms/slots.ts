import { ALGO_CONSTANTS, SLOT_TIMES } from '../../../shared/constants';

export type SlotDateOption = 'today' | 'tomorrow';

/**
 * Parses a slot label like "12:30 PM" or "7:00 PM" into { hour24, minute }.
 */
export function parseSlotTime(slotTime: string): { hour24: number; minute: number } {
  const m = slotTime.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return { hour24: 19, minute: 0 };
  let hour = Number(m[1]);
  const minute = Number(m[2]);
  const ampm = m[3].toUpperCase();
  if (ampm === 'PM' && hour !== 12) hour += 12;
  if (ampm === 'AM' && hour === 12) hour = 0;
  return { hour24: hour, minute };
}

/**
 * Returns the exact scheduled delivery timestamp for (slotDate, slotTime) relative to demoNow.
 */
export function getSlotScheduledAt(
  slotTime: string,
  slotDate: SlotDateOption = 'today',
  demoNow: Date = new Date(),
): Date {
  const { hour24, minute } = parseSlotTime(slotTime);
  const dt = new Date(demoNow.getTime());
  if (slotDate === 'tomorrow') {
    dt.setDate(dt.getDate() + 1);
  }
  dt.setHours(hour24, minute, 0, 0);
  return dt;
}

/**
 * Returns the cutoff ISO timestamp (SLOT_CUTOFF_MIN minutes before the slot time).
 */
export function getSlotCutoffAt(
  slotTime: string,
  slotDate: SlotDateOption = 'today',
  demoNow: Date = new Date(),
  cutoffMin: number = ALGO_CONSTANTS.SLOT_CUTOFF_MIN,
): Date {
  const scheduled = getSlotScheduledAt(slotTime, slotDate, demoNow);
  return new Date(scheduled.getTime() - cutoffMin * 60_000);
}

/**
 * Checks whether a slot is still open for ordering / editing / cancellation at demoNow.
 */
export function isSlotOpen(
  slotTime: string,
  slotDate: SlotDateOption = 'today',
  demoNow: Date = new Date(),
  cutoffMin: number = ALGO_CONSTANTS.SLOT_CUTOFF_MIN,
): boolean {
  const cutoff = getSlotCutoffAt(slotTime, slotDate, demoNow, cutoffMin);
  return demoNow.getTime() < cutoff.getTime();
}

export function getSlotDateIso(slotDate: SlotDateOption, demoNow: Date = new Date()): string {
  const dt = new Date(demoNow.getTime());
  if (slotDate === 'tomorrow') {
    dt.setDate(dt.getDate() + 1);
  }
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildAllSlotStatuses(demoNow: Date = new Date()) {
  const dates: SlotDateOption[] = ['today', 'tomorrow'];
  const list: Array<{
    slotDate: SlotDateOption;
    dateIso: string;
    slotTime: (typeof SLOT_TIMES)[number];
    scheduledAt: string;
    cutoffAt: string;
    isOpen: boolean;
    minutesUntilCutoff: number;
  }> = [];

  for (const slotDate of dates) {
    for (const slotTime of SLOT_TIMES) {
      const scheduled = getSlotScheduledAt(slotTime, slotDate, demoNow);
      const cutoff = getSlotCutoffAt(slotTime, slotDate, demoNow);
      const diffMin = Math.round((cutoff.getTime() - demoNow.getTime()) / 60_000);
      list.push({
        slotDate,
        dateIso: getSlotDateIso(slotDate, demoNow),
        slotTime,
        scheduledAt: scheduled.toISOString(),
        cutoffAt: cutoff.toISOString(),
        isOpen: diffMin > 0,
        minutesUntilCutoff: Math.max(0, diffMin),
      });
    }
  }
  return list;
}
