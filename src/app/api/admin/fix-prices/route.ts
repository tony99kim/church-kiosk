export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { getUnpricedItems, applyLegacyPrices } from '@/lib/store';
import { denyUnlessAdmin } from '@/lib/auth';

export async function GET(req: NextRequest) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const date = req.nextUrl.searchParams.get('date') ?? undefined;
  return NextResponse.json(await getUnpricedItems(date));
}

export async function POST(req: NextRequest) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const date = req.nextUrl.searchParams.get('date') ?? undefined;
  const prices = await req.json() as Record<string, number>;
  await applyLegacyPrices(prices, date);
  return NextResponse.json({ ok: true });
}
