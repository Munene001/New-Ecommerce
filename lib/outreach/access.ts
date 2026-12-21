import { NextResponse } from 'next/server';
import type { RowDataPacket } from 'mysql2';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import pool from '@/lib/db';

interface AccessRow extends RowDataPacket {
  user_id: number;
  role: string;
  can_access_outreach: number | null;
}

export type OutreachAccess =
  | { authorized: true; userId: number }
  | { authorized: false; response: NextResponse };

function refuse(error: string, status: number): OutreachAccess {
  return { authorized: false, response: NextResponse.json({ error }, { status }) };
}

/** The outreach list: super_admin, or an affiliate switched on from /view/affiliates. */
export async function verifyOutreachAccess(): Promise<OutreachAccess> {
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return refuse('Unauthorized', 401);

  try {
    const [rows] = await pool.query<AccessRow[]>(
      `SELECT u.user_id, u.role, a.can_access_outreach
         FROM users u
         LEFT JOIN affiliate a ON a.user_id = u.user_id
        WHERE u.supabase_uid = ?`,
      [user.id]
    );
    const row = rows[0];
    const allowed =
      row?.role === 'super_admin' || (row?.role === 'affiliate' && Number(row.can_access_outreach) === 1);
    return allowed ? { authorized: true, userId: row.user_id } : refuse('Forbidden', 403);
  } catch (err) {
    console.error('[Outreach] access check failed', err);
    return refuse('Failed to check access', 500);
  }
}
