export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { getAvailableDates } from '@/lib/store';
import { denyUnlessAdmin } from '@/lib/auth';

export async function GET() {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  return NextResponse.json(await getAvailableDates());
}
