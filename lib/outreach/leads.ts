// Outreach leads: values and input checks for the shared list of businesses we are contacting.
// Pure functions, no database, so they can be tested and ported to the rebuild as they are.
import { normalizeKenyanPhone } from '@/lib/shelfWaitlist';

export const LEAD_STATUSES = ['new', 'contacted', 'interested', 'signed_up', 'not_interested'] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

/** Finished leads: a follow-up date on them is never due. */
export const CLOSED_STATUSES: readonly LeadStatus[] = ['signed_up', 'not_interested'];

export type ContactType = 'phone' | 'link';

export interface LeadContact {
  type: ContactType;
  value: string; // 2547XXXXXXXX / 2541XXXXXXXX, or an https:// link
}

export interface OutreachLead {
  lead_id: number;
  business_name: string;
  contact_type: ContactType;
  contact: string;
  status: LeadStatus;
  follow_up_on: string | null; // YYYY-MM-DD, Nairobi
  is_due: boolean; // follow-up is today or overdue, and the lead is still open
  latest_note: string | null;
  created_by_name: string | null;
  updated_by_name: string | null;
  created_at: number; // milliseconds
  updated_at: number;
}

export interface OutreachNote {
  note_id: number;
  note: string;
  created_by_name: string | null;
  created_at: number;
}

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

export interface NewLead {
  businessName: string;
  contact: LeadContact;
  note: string | null;
}

export interface LeadChanges {
  businessName?: string;
  contact?: LeadContact;
  status?: LeadStatus;
  followUpOn?: string | null;
}

export const NAME_MAX = 150;
export const CONTACT_MAX = 255;
export const NOTE_MAX = 1000;

// Added to a link by the app it was shared from; the same page must always give the same link.
const TRACKING_PARAMS = /^(utm_.*|igsh|igshid|fbclid|gclid|mibextid|rdid|share_url|_t|_r|is_from_webapp|sender_device|si)$/i;

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

export function isLeadStatus(value: unknown): value is LeadStatus {
  return typeof value === 'string' && (LEAD_STATUSES as readonly string[]).includes(value);
}

/** The one "phone or link" box: a Kenyan number, an @handle (Instagram) or a link. */
export function parseContact(input: unknown): Parsed<LeadContact> {
  const text = typeof input === 'string' ? input.trim() : '';
  if (!text) return fail('Please enter a phone number or link');

  if (/^[\d\s+().-]+$/.test(text)) {
    const phone = normalizeKenyanPhone(text);
    return phone ? { ok: true, value: { type: 'phone', value: phone } } : fail('Please enter a valid Kenyan phone number');
  }

  const handle = /^@([A-Za-z0-9._]{1,30})$/.exec(text);
  const candidate = handle ? `https://instagram.com/${handle[1]}` : /^https?:\/\//i.test(text) ? text : `https://${text}`;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return fail('Please enter a phone number, a link or an @handle');
  }
  // A dot in the host keeps out plain words; a user name in the link is an email address.
  if (/\s/.test(text) || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(url.hostname) || url.username || url.password) {
    return fail('Please enter a phone number, a link or an @handle');
  }

  const host = url.hostname.replace(/^(www|m)\./, '');
  if (host === 'wa.me') {
    const phone = normalizeKenyanPhone(url.pathname);
    if (phone) return { ok: true, value: { type: 'phone', value: phone } };
  }

  for (const key of [...url.searchParams.keys()]) {
    if (TRACKING_PARAMS.test(key)) url.searchParams.delete(key);
  }
  const query = url.searchParams.toString();
  const port = url.port ? `:${url.port}` : '';
  const value = `https://${host}${port}${url.pathname.replace(/\/+$/, '')}${query ? `?${query}` : ''}`;
  if (value.length > CONTACT_MAX) return fail('Link is too long');
  return { ok: true, value: { type: 'link', value } };
}

function parseName(input: unknown): Parsed<string> {
  const name = typeof input === 'string' ? input.trim().replace(/\s+/g, ' ') : '';
  if (!name) return fail('Please enter the business name');
  if (name.length > NAME_MAX) return fail('Business name is too long');
  return { ok: true, value: name };
}

export function parseNote(input: unknown): Parsed<string> {
  const note = typeof input === 'string' ? input.trim() : '';
  if (!note) return fail('Please write a note');
  if (note.length > NOTE_MAX) return fail(`Note is too long (at most ${NOTE_MAX} characters)`);
  return { ok: true, value: note };
}

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function parseNewLead(body: unknown): Parsed<NewLead> {
  if (!body || typeof body !== 'object') return fail('Invalid request');
  const b = body as Record<string, unknown>;

  const name = parseName(b.businessName);
  if (!name.ok) return name;
  const contact = parseContact(b.contact);
  if (!contact.ok) return contact;

  let note: string | null = null;
  if (b.note !== undefined && b.note !== null && b.note !== '') {
    if (typeof b.note !== 'string') return fail('Invalid note');
    if (b.note.trim()) {
      const parsed = parseNote(b.note);
      if (!parsed.ok) return parsed;
      note = parsed.value;
    }
  }
  return { ok: true, value: { businessName: name.value, contact: contact.value, note } };
}

/** Only the keys that were sent are changed; followUpOn null clears the date. */
export function parseLeadChanges(body: unknown): Parsed<LeadChanges> {
  if (!body || typeof body !== 'object') return fail('Invalid request');
  const b = body as Record<string, unknown>;
  const changes: LeadChanges = {};

  if (b.businessName !== undefined) {
    const name = parseName(b.businessName);
    if (!name.ok) return name;
    changes.businessName = name.value;
  }
  if (b.contact !== undefined) {
    const contact = parseContact(b.contact);
    if (!contact.ok) return contact;
    changes.contact = contact.value;
  }
  if (b.status !== undefined) {
    if (!isLeadStatus(b.status)) return fail('Invalid status');
    changes.status = b.status;
  }
  if (b.followUpOn !== undefined) {
    if (b.followUpOn !== null && (typeof b.followUpOn !== 'string' || !isRealDate(b.followUpOn))) {
      return fail('Invalid follow-up date');
    }
    changes.followUpOn = b.followUpOn;
  }
  if (Object.keys(changes).length === 0) return fail('Nothing to change');
  return { ok: true, value: changes };
}

/** Today in Nairobi (UTC+3 all year) plus some days, as YYYY-MM-DD. */
export function nairobiDate(daysAhead = 0, now: Date = new Date()): string {
  return new Date(now.getTime() + 3 * 3600_000 + daysAhead * 86_400_000).toISOString().slice(0, 10);
}

/** LIKE patterns for a search. A number typed as 0712... also finds the stored 254712... */
export function searchPatterns(search: string): string[] {
  const text = search.trim().slice(0, 100);
  if (!text) return [];
  const terms = [text];
  if (/^[\d\s+().-]+$/.test(text)) {
    const digits = text.replace(/\D/g, '');
    const stored = digits.startsWith('0') ? `254${digits.slice(1)}` : digits;
    if (stored && stored !== text) terms.push(stored);
  }
  return terms.map((term) => `%${term.replace(/[\\%_]/g, '\\$&')}%`);
}
