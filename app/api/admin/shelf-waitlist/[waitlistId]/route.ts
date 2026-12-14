// app/api/admin/shelf-waitlist/[waitlistId]/route.ts
import { NextRequest, NextResponse } from 'next/server';
import type { ResultSetHeader } from 'mysql2';
import pool from '@/lib/db';
import { verifyAdminAccess } from '@/lib/role/helper';
import { isWaitlistStatus } from '@/lib/shelfWaitlist';

// super_admin: change a prospect's status (new, contacted, onboarded, not_interested).
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ waitlistId: string }> }
) {
  const { authorized, response } = await verifyAdminAccess(req);
  if (!authorized) return response;

  const { waitlistId: idParam } = await params;
  const waitlistId = Number(idParam);
  if (!Number.isInteger(waitlistId) || waitlistId < 1) {
    return NextResponse.json({ error: 'Invalid prospect ID' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const status = (body as { status?: unknown } | null)?.status;
  if (!isWaitlistStatus(status)) {
    return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
  }

  try {
    const [result] = await pool.query<ResultSetHeader>(
      'UPDATE shelf_waitlist SET status = ? WHERE waitlist_id = ?',
      [status, waitlistId]
    );
    if (result.affectedRows === 0) {
      return NextResponse.json({ error: 'Prospect not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, status });
  } catch (err) {
    console.error('[ShelfWaitlist] status update failed', err);
    return NextResponse.json({ error: 'Failed to update status' }, { status: 500 });
  }
}
