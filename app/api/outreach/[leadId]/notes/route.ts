// app/api/outreach/[leadId]/notes/route.ts
import { NextRequest, NextResponse } from 'next/server';
import type { ResultSetHeader } from 'mysql2';
import type { PoolConnection } from 'mysql2/promise';
import pool from '@/lib/db';
import { verifyOutreachAccess } from '@/lib/outreach/access';
import { parseNote } from '@/lib/outreach/leads';
import { parseId } from '@/lib/outreach/queries';

// Add a note, and mark the lead as last updated by this person.
export async function POST(req: NextRequest, { params }: { params: Promise<{ leadId: string }> }) {
  const access = await verifyOutreachAccess();
  if (!access.authorized) return access.response;
  const leadId = parseId((await params).leadId);
  if (!leadId) return NextResponse.json({ error: 'Invalid lead ID' }, { status: 400 });

  const body: unknown = await req.json().catch(() => null);
  const parsed = parseNote((body as { note?: unknown } | null)?.note);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  let connection: PoolConnection | null = null;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [updated] = await connection.query<ResultSetHeader>(
      'UPDATE outreach_leads SET updated_by = ?, updated_at = CURRENT_TIMESTAMP WHERE lead_id = ?',
      [access.userId, leadId]
    );
    if (updated.affectedRows === 0) {
      await connection.rollback();
      return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
    }
    const [result] = await connection.query<ResultSetHeader>(
      'INSERT INTO outreach_lead_notes (lead_id, note, created_by) VALUES (?, ?, ?)',
      [leadId, parsed.value, access.userId]
    );
    await connection.commit();
    return NextResponse.json({ success: true, noteId: result.insertId }, { status: 201 });
  } catch (err) {
    await connection?.rollback().catch(() => {});
    console.error('[Outreach] add note failed', err);
    return NextResponse.json({ error: 'Failed to add the note' }, { status: 500 });
  } finally {
    connection?.release();
  }
}
