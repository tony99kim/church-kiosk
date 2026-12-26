export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { resetOrders } from '@/lib/store';
import { denyUnlessAdmin } from '@/lib/auth';

export async function POST(req: NextRequest) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const date = req.nextUrl.searchParams.get('date') ?? undefined;
  await resetOrders(date);
  return NextResponse.json({ ok: true });
}
