import { DEMO, SLOTS, TIME_LIMITS } from '../config/pilot';

export const MINUTE = 60_000;
export const DAY = 24 * 60 * MINUTE;

/** Demo clock start: today (local) at 2:00 pm. */
export function demoStartFor(realNow: number): number {
  const d = new Date(realNow);
  d.setHours(DEMO.startHour, DEMO.startMinute, 0, 0);
  return d.getTime();
}

export function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function atTime(dayMs: number, hour: number, minute = 0): number {
  const d = new Date(dayMs);
  d.setHours(hour, minute, 0, 0);
  return d.getTime();
}

/** "Needed by" slots left today, each at least SLOTS.minLeadMinutes away. */
export function slotsFor(now: number): number[] {
  const slots: number[] = [];
  const earliest = now + SLOTS.minLeadMinutes * MINUTE;
  const last = atTime(now, SLOTS.lastHour);
  for (let t = atTime(now, SLOTS.firstHour); t <= last; t += SLOTS.stepMinutes * MINUTE) {
    if (t >= earliest) slots.push(t);
  }
  return slots;
}

/** The next slot after `current` that is still bookable at `now`, if any. */
export function nextSlotAfter(current: number, now: number): number | null {
  return slotsFor(now).find((s) => s > current) ?? null;
}

/** Estimate shown while a rider is still being found. Never shown as confirmed. */
export function expectedPickupWindow(waitingSince: number, now: number): { start: number; end: number } {
  const start = Math.max(now, waitingSince + TIME_LIMITS.expectedMatchMinutes * MINUTE);
  const rounded = Math.ceil(start / (5 * MINUTE)) * 5 * MINUTE;
  return { start: rounded, end: rounded + TIME_LIMITS.pickupWindowMinutes * MINUTE };
}

export function pickupWindowFrom(acceptedAt: number): { start: number; end: number } {
  return { start: acceptedAt, end: acceptedAt + TIME_LIMITS.pickupWindowMinutes * MINUTE };
}

export function minutesBetween(a: number, b: number): number {
  return Math.floor((b - a) / MINUTE);
}

/** 14:05 -> "2:05 pm" */
export function formatTime(ms: number): string {
  const d = new Date(ms);
  const h = d.getHours();
  const m = d.getMinutes();
  const suffix = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

/** A window "2:05–2:35 pm", or "11:50 am–12:20 pm" when it crosses noon. */
export function formatWindow(w: { start: number; end: number }): string {
  const a = formatTime(w.start);
  const b = formatTime(w.end);
  const [aTime, aSuffix] = a.split(' ');
  const [, bSuffix] = b.split(' ');
  return aSuffix === bSuffix ? `${aTime}–${b}` : `${a}–${b}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "17 Dec 2026" */
export function formatDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function isSameDay(a: number, b: number): boolean {
  return startOfDay(a) === startOfDay(b);
}
