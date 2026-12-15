// Small, dependency-free helpers shared by the public booking endpoint and
// its tests. Keeping the validation here makes it impossible for the API to
// fall back to string-interpolated PostgREST filters.

import { createHash } from 'node:crypto';
import { minutesOf } from './_availability.js';

export function clean(value) {
  return String(value ?? '').trim();
}

/** Digits only, or null when the input has no digits. */
export function phoneDigits(value) {
  const digits = clean(value).replace(/\D/g, '');
  return digits || null;
}

/**
 * Stable customer key for a phone number: the last nine digits when the
 * number is long enough. This makes "0664 60 33 07" and "+213 664 60 33 07"
 * resolve to the same client, while keeping short local numbers intact.
 */
export function phoneKey(value) {
  const digits = phoneDigits(value);
  if (!digits) return null;
  return digits.length >= 9 ? digits.slice(-9) : digits;
}

export function isValidPhone(value) {
  const digits = phoneDigits(value);
  return Boolean(digits) && digits.length >= 7 && digits.length <= 15;
}

export function isValidEmail(value) {
  const email = clean(value);
  if (!email) return true;
  if (email.length > 254) return false;
  return /^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]{2,}$/.test(email);
}

/** Rejects control characters and values that are longer than the column. */
export function isSafeText(value, maxLength) {
  const text = String(value ?? '');
  if (text.length > maxLength) return false;
  return !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text);
}

/** Short, human-readable booking reference derived from the appointment id. */
export function referenceFor(id) {
  return `CB-${String(id || '').replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase()}`;
}

export function hashToken(token) {
  return createHash('sha256').update(String(token ?? ''), 'utf8').digest('hex');
}

/**
 * The booking UI only offers starts on the shop's slot grid. Rejecting
 * off-grid times server-side keeps the calendar clean and makes the
 * availability list and the write path agree.
 */
export function isOnSlotGrid(time, open, intervalMinutes) {
  const start = minutesOf(time);
  const dayOpen = minutesOf(open);
  const step = Math.max(5, Number(intervalMinutes) || 15);
  if (start === null || dayOpen === null) return false;
  if (start < dayOpen) return false;
  return (start - dayOpen) % step === 0;
}

export function isOverlapError(error) {
  const code = error?.code;
  const message = String(error?.message || '').toLowerCase();
  return (
    code === '23P01' ||
    code === '23505' ||
    message.includes('overlap') ||
    message.includes('duplicate')
  );
}
