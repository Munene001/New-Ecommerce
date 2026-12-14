// Shelf-renter waitlist: input checks for the public form on /shelf (no account needed).
// Pure functions, no database, so they can be tested and ported to the rebuild as they are.

export const WAITLIST_STATUSES = ['new', 'contacted', 'onboarded', 'not_interested'] as const;
export type WaitlistStatus = (typeof WAITLIST_STATUSES)[number];

export interface WaitlistInput {
  fullName: string;
  phone: string; // 2547XXXXXXXX / 2541XXXXXXXX
  location: string | null;
  vendorCount: number | null;
}

export type WaitlistParseResult =
  | { ok: true; value: WaitlistInput }
  | { ok: false; error: string };

const NAME_MAX = 120;
const LOCATION_MAX = 150;
const VENDOR_COUNT_MAX = 10000;

/** Kenyan mobile number to 2547XXXXXXXX / 2541XXXXXXXX, or null if it isn't one. */
export function normalizeKenyanPhone(phone: string): string | null {
  let cleaned = phone.replace(/\D/g, '');
  if (cleaned.startsWith('0')) {
    cleaned = '254' + cleaned.substring(1);
  } else if (cleaned.startsWith('7') || cleaned.startsWith('1')) {
    cleaned = '254' + cleaned;
  }
  return /^254(7|1)\d{8}$/.test(cleaned) ? cleaned : null;
}

function optionalText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().replace(/\s+/g, ' ');
  return trimmed === '' ? null : trimmed;
}

export function parseWaitlistInput(body: unknown): WaitlistParseResult {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid request' };
  }
  const b = body as Record<string, unknown>;

  const fullName = optionalText(b.fullName);
  if (!fullName || fullName.length < 2) {
    return { ok: false, error: 'Please enter your name' };
  }
  if (fullName.length > NAME_MAX) {
    return { ok: false, error: 'Name is too long' };
  }

  const phone = typeof b.phone === 'string' ? normalizeKenyanPhone(b.phone) : null;
  if (!phone) {
    return { ok: false, error: 'Please enter a valid Kenyan phone number' };
  }

  const location = optionalText(b.location);
  if (location && location.length > LOCATION_MAX) {
    return { ok: false, error: 'Location is too long' };
  }

  let vendorCount: number | null = null;
  if (b.vendorCount !== undefined && b.vendorCount !== null && b.vendorCount !== '') {
    const n = typeof b.vendorCount === 'number' ? b.vendorCount : Number(b.vendorCount);
    if (!Number.isInteger(n) || n < 1 || n > VENDOR_COUNT_MAX) {
      return { ok: false, error: 'Number of vendors must be a whole number from 1' };
    }
    vendorCount = n;
  }

  return { ok: true, value: { fullName, phone, location, vendorCount } };
}

export function isWaitlistStatus(value: unknown): value is WaitlistStatus {
  return typeof value === 'string' && (WAITLIST_STATUSES as readonly string[]).includes(value);
}
