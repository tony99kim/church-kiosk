export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { getStats } from '@/lib/store';
import { denyUnlessAdmin } from '@/lib/auth';

export async function GET(req: NextRequest) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const date = req.nextUrl.searchParams.get('date') ?? undefined;
  return NextResponse.json(await getStats(date));
}
