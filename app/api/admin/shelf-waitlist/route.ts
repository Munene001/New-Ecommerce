// app/api/admin/shelf-waitlist/route.ts
import { NextRequest, NextResponse } from 'next/server';
import type { RowDataPacket } from 'mysql2';
import pool from '@/lib/db';
import { verifyAdminAccess } from '@/lib/role/helper';
import { isWaitlistStatus, WAITLIST_STATUSES, type WaitlistStatus } from '@/lib/shelfWaitlist';

interface WaitlistRow extends RowDataPacket {
  waitlist_id: number;
  full_name: string;
  phone: string;
  location: string | null;
  vendor_count: number | null;
  status: WaitlistStatus;
  created_at: Date;
}

interface StatusCountRow extends RowDataPacket {
  status: WaitlistStatus;
  total: number;
}

// super_admin: shelf-operator prospects, newest first. Optional ?status=new|contacted|...
export async function GET(req: NextRequest) {
  const { authorized, response } = await verifyAdminAccess(req);
  if (!authorized) return response;

  const status = req.nextUrl.searchParams.get('status');
  if (status && !isWaitlistStatus(status)) {
    return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
  }

  try {
    const [prospects] = await pool.query<WaitlistRow[]>(
      `SELECT waitlist_id, full_name, phone, location, vendor_count, status, created_at
         FROM shelf_waitlist
        ${status ? 'WHERE status = ?' : ''}
        ORDER BY created_at DESC, waitlist_id DESC
        LIMIT 1000`,
      status ? [status] : []
    );

    const [countRows] = await pool.query<StatusCountRow[]>(
      `SELECT status, COUNT(*) AS total FROM shelf_waitlist GROUP BY status`
    );
    const counts = Object.fromEntries(WAITLIST_STATUSES.map((s) => [s, 0])) as Record<WaitlistStatus, number>;
    for (const row of countRows) counts[row.status] = Number(row.total);

    return NextResponse.json({ success: true, prospects, counts });
  } catch (err) {
    console.error('[ShelfWaitlist] admin list failed', err);
    return NextResponse.json({ error: 'Failed to load prospects' }, { status: 500 });
  }
}
