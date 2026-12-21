// app/api/outreach/access/route.ts
import { NextResponse } from 'next/server';
import { verifyOutreachAccess } from '@/lib/outreach/access';

// Whether to show the Outreach tab. "No" is a normal answer here, not an error.
export async function GET() {
  const access = await verifyOutreachAccess();
  if (!access.authorized && access.response.status !== 403) return access.response;
  return NextResponse.json({ allowed: access.authorized });
}
