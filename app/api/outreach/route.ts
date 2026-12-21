// app/api/outreach/route.ts
import { NextRequest, NextResponse } from 'next/server';
import type { ResultSetHeader } from 'mysql2';
import type { PoolConnection } from 'mysql2/promise';
import pool from '@/lib/db';
import { verifyOutreachAccess } from '@/lib/outreach/access';
import { isLeadStatus, parseNewLead } from '@/lib/outreach/leads';
import { countLeads, getLead, getLeadByContact, isDuplicateError, listLeads } from '@/lib/outreach/queries';

// The shared list. Optional ?status=new|contacted|..., ?due=1, ?q=<search>, ?page=<n>
export async function GET(req: NextRequest) {
  const access = await verifyOutreachAccess();
  if (!access.authorized) return access.response;

  const params = req.nextUrl.searchParams;
  const status = params.get('status');
  if (status && !isLeadStatus(status)) {
    return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
  }
  const page = Number(params.get('page') ?? '1');
  if (!Number.isInteger(page) || page < 1 || page > 10000) {
    return NextResponse.json({ error: 'Invalid page' }, { status: 400 });
  }

  try {
    const [list, totals] = await Promise.all([
      listLeads({
        status: isLeadStatus(status) ? status : null,
        dueOnly: params.get('due') === '1',
        search: params.get('q') ?? '',
        page,
      }),
      countLeads(),
    ]);
    return NextResponse.json({ success: true, ...list, ...totals });
  } catch (err) {
    console.error('[Outreach] list failed', err);
    return NextResponse.json({ error: 'Failed to load leads' }, { status: 500 });
  }
}

// Add a lead, with an optional first note. A number or link already in the list answers 409 with that lead.
export async function POST(req: NextRequest) {
  const access = await verifyOutreachAccess();
  if (!access.authorized) return access.response;

  const parsed = parseNewLead(await req.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { businessName, contact, note } = parsed.value;

  let connection: PoolConnection | null = null;
  let leadId: number;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [result] = await connection.query<ResultSetHeader>(
      `INSERT INTO outreach_leads (business_name, contact_type, contact, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?)`,
      [businessName, contact.type, contact.value, access.userId, access.userId]
    );
    leadId = result.insertId;
    if (note) {
      await connection.query(
        'INSERT INTO outreach_lead_notes (lead_id, note, created_by) VALUES (?, ?, ?)',
        [leadId, note, access.userId]
      );
    }
    await connection.commit();
  } catch (err) {
    await connection?.rollback().catch(() => {});
    if (isDuplicateError(err)) {
      const lead = await getLeadByContact(contact.value).catch(() => null);
      return NextResponse.json({ error: 'This contact is already in the list', code: 'LEAD_EXISTS', lead }, { status: 409 });
    }
    console.error('[Outreach] add failed', err);
    return NextResponse.json({ error: 'Failed to add the lead' }, { status: 500 });
  } finally {
    connection?.release();
  }

  // The lead is saved: failing to read it back must not look like a failed save.
  const lead = await getLead(leadId).catch(() => null);
  return NextResponse.json({ success: true, leadId, lead }, { status: 201 });
}
