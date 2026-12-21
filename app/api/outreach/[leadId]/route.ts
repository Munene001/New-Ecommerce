// app/api/outreach/[leadId]/route.ts
import { NextRequest, NextResponse } from 'next/server';
import type { ResultSetHeader } from 'mysql2';
import pool from '@/lib/db';
import { verifyOutreachAccess } from '@/lib/outreach/access';
import { parseLeadChanges } from '@/lib/outreach/leads';
import { getLead, getLeadByContact, getNotes, isDuplicateError, parseId } from '@/lib/outreach/queries';

type Context = { params: Promise<{ leadId: string }> };

const invalidId = () => NextResponse.json({ error: 'Invalid lead ID' }, { status: 400 });
const notFound = () => NextResponse.json({ error: 'Lead not found' }, { status: 404 });

// One lead with all its notes.
export async function GET(_req: NextRequest, { params }: Context) {
  const access = await verifyOutreachAccess();
  if (!access.authorized) return access.response;
  const leadId = parseId((await params).leadId);
  if (!leadId) return invalidId();

  try {
    const [lead, notes] = await Promise.all([getLead(leadId), getNotes(leadId)]);
    return lead ? NextResponse.json({ success: true, lead, notes }) : notFound();
  } catch (err) {
    console.error('[Outreach] load failed', err);
    return NextResponse.json({ error: 'Failed to load the lead' }, { status: 500 });
  }
}

// Change any of businessName, contact, status, followUpOn (null clears it).
export async function PATCH(req: NextRequest, { params }: Context) {
  const access = await verifyOutreachAccess();
  if (!access.authorized) return access.response;
  const leadId = parseId((await params).leadId);
  if (!leadId) return invalidId();

  const parsed = parseLeadChanges(await req.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { businessName, contact, status, followUpOn } = parsed.value;

  const set = ['updated_by = ?', 'updated_at = CURRENT_TIMESTAMP'];
  const values: unknown[] = [access.userId];
  if (businessName !== undefined) { set.push('business_name = ?'); values.push(businessName); }
  if (contact !== undefined) { set.push('contact_type = ?', 'contact = ?'); values.push(contact.type, contact.value); }
  if (status !== undefined) { set.push('status = ?'); values.push(status); }
  if (followUpOn !== undefined) { set.push('follow_up_on = ?'); values.push(followUpOn); }

  try {
    const [result] = await pool.query<ResultSetHeader>(
      `UPDATE outreach_leads SET ${set.join(', ')} WHERE lead_id = ?`,
      [...values, leadId]
    );
    if (result.affectedRows === 0) return notFound();
  } catch (err) {
    if (contact && isDuplicateError(err)) {
      const lead = await getLeadByContact(contact.value).catch(() => null);
      return NextResponse.json({ error: 'This contact is already in the list', code: 'LEAD_EXISTS', lead }, { status: 409 });
    }
    console.error('[Outreach] update failed', err);
    return NextResponse.json({ error: 'Failed to save the lead' }, { status: 500 });
  }
  const lead = await getLead(leadId).catch(() => null);
  return NextResponse.json({ success: true, lead });
}

// Delete for good; the notes go with it (ON DELETE CASCADE).
export async function DELETE(_req: NextRequest, { params }: Context) {
  const access = await verifyOutreachAccess();
  if (!access.authorized) return access.response;
  const leadId = parseId((await params).leadId);
  if (!leadId) return invalidId();

  try {
    const [result] = await pool.query<ResultSetHeader>('DELETE FROM outreach_leads WHERE lead_id = ?', [leadId]);
    return result.affectedRows === 0 ? notFound() : NextResponse.json({ success: true });
  } catch (err) {
    console.error('[Outreach] delete failed', err);
    return NextResponse.json({ error: 'Failed to delete the lead' }, { status: 500 });
  }
}
