export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { createOrder, getOrders, SoldOutError } from '@/lib/store';

export async function GET(req: NextRequest) {
  return NextResponse.json(await getOrders(req.nextUrl.searchParams.get('finished') === 'today'));
}

const MAX_QTY = 99;

function isObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

/** { 이름: 수량 }에서 0개는 빼고, 수량이 정상 범위가 아니면 null */
function parseQtys(v: unknown): Record<string, number> | null {
  if (v === undefined) return {};
  if (!isObject(v)) return null;
  const out: Record<string, number> = {};
  for (const [name, qty] of Object.entries(v)) {
    if (!Number.isInteger(qty) || (qty as number) < 0 || (qty as number) > MAX_QTY) return null;
    if (qty !== 0) out[name] = qty as number;
  }
  return out;
}

function parseOptions(v: unknown): Record<string, Record<string, Record<string, number>>> | null {
  if (v === undefined) return {};
  if (!isObject(v)) return null;
  const out: Record<string, Record<string, Record<string, number>>> = {};
  for (const [item, groups] of Object.entries(v)) {
    if (!isObject(groups)) return null;
    out[item] = {};
    for (const [group, qtys] of Object.entries(groups)) {
      const parsed = parseQtys(qtys);
      if (!parsed) return null;
      out[item][group] = parsed;
    }
  }
  return out;
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!isObject(body)) return NextResponse.json({ error: 'invalid json' }, { status: 400 });

  const cafeItems = parseQtys(body.cafeItems);
  const foodItems = parseQtys(body.foodItems);
  const itemOptions = parseOptions(body.itemOptions);
  const requestId = body.requestId ?? null;
  const validId = requestId === null || (typeof requestId === 'string' && /^[\w-]{8,64}$/.test(requestId));
  if (!cafeItems || !foodItems || !itemOptions || !validId) {
    return NextResponse.json({ error: 'invalid order' }, { status: 400 });
  }
  if (Object.keys(cafeItems).length === 0 && Object.keys(foodItems).length === 0) {
    return NextResponse.json({ error: 'empty order' }, { status: 400 });
  }

  try {
    const paymentMethod = body.paymentMethod === 'transfer' ? 'transfer' : 'cash';
    return NextResponse.json(await createOrder(cafeItems, foodItems, itemOptions, paymentMethod, requestId as string | null));
  } catch (e) {
    if (e instanceof SoldOutError) {
      return NextResponse.json({ error: 'sold_out', name: e.menu, remaining: e.remaining }, { status: 409 });
    }
    throw e;
  }
}
