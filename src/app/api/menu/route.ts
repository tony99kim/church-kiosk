export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { getMenuItems, addMenuItem } from '@/lib/store';
import { denyUnlessAdmin } from '@/lib/auth';

export async function GET() {
  return NextResponse.json(await getMenuItems());
}

export async function POST(req: NextRequest) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const { name, type, price, stock, description } = await req.json();
  if (!name || !['cafe', 'food'].includes(type)) {
    return NextResponse.json({ error: 'invalid' }, { status: 400 });
  }
  const stockVal = (stock !== undefined && stock !== '' && stock !== null) ? Number(stock) : null;
  const item = await addMenuItem(String(name).trim(), type, Number(price) || 0, stockVal, String(description ?? '').trim());
  return NextResponse.json(item);
}
