// app/api/admin/affiliates/[affiliateId]/outreach/route.ts
import { NextRequest, NextResponse } from 'next/server';
import type { ResultSetHeader } from 'mysql2';
import pool from '@/lib/db';
import { verifyAdminAccess } from '@/lib/role/helper';
import { parseId } from '@/lib/outreach/queries';

// super_admin: switch an affiliate's access to the outreach list on or off.
export async function PUT(req: NextRequest, { params }: { params: Promise<{ affiliateId: string }> }) {
  const { authorized, response } = await verifyAdminAccess(req);
  if (!authorized) return response;

  const affiliateId = parseId((await params).affiliateId);
  if (!affiliateId) return NextResponse.json({ error: 'Invalid affiliate ID' }, { status: 400 });

  const body: unknown = await req.json().catch(() => null);
  const enabled = (body as { enabled?: unknown } | null)?.enabled;
  if (typeof enabled !== 'boolean') {
    return NextResponse.json({ error: 'enabled must be true or false' }, { status: 400 });
  }

  try {
    const [result] = await pool.query<ResultSetHeader>(
      'UPDATE affiliate SET can_access_outreach = ? WHERE affiliate_id = ?',
      [enabled ? 1 : 0, affiliateId]
    );
    if (result.affectedRows === 0) return NextResponse.json({ error: 'Affiliate not found' }, { status: 404 });
    return NextResponse.json({ success: true, enabled });
  } catch (err) {
    console.error('[Outreach] access switch failed', err);
    return NextResponse.json({ error: 'Failed to change access' }, { status: 500 });
  }
}
