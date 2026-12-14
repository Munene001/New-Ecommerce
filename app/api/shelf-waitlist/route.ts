import { NextRequest, NextResponse } from 'next/server';
import type { ResultSetHeader } from 'mysql2';
import pool from '@/lib/db';
import { parseWaitlistInput } from '@/lib/shelfWaitlist';
import { sendShelfWaitlistEmail } from '@/lib/email/shelfWaitlistMail';

// Public: a shelf operator leaves a name and WhatsApp number on /shelf. No sign-in.
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  // Honeypot: a hidden "website" field that people never fill in. Bots get a quiet success.
  if (body && typeof body === 'object' && (body as Record<string, unknown>).website) {
    return NextResponse.json({ success: true });
  }

  const parsed = parseWaitlistInput(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const input = parsed.value;

  try {
    await pool.query<ResultSetHeader>(
      `INSERT INTO shelf_waitlist (full_name, phone, location, vendor_count) VALUES (?, ?, ?, ?)`,
      [input.fullName, input.phone, input.location, input.vendorCount]
    );
  } catch (err) {
    if ((err as { code?: string }).code === 'ER_DUP_ENTRY') {
      return NextResponse.json({ success: true, alreadyRegistered: true });
    }
    console.error('[ShelfWaitlist] insert failed', err);
    return NextResponse.json({ error: 'Something went wrong, please try again' }, { status: 500 });
  }

  sendShelfWaitlistEmail(input).catch((err) => {
    console.error('[ShelfWaitlist] email failed', err);
  });

  return NextResponse.json({ success: true, alreadyRegistered: false });
}
