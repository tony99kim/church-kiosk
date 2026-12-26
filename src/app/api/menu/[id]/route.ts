export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { deleteMenuItem, setMenuStock, moveMenuItem, updateMenuItem } from '@/lib/store';
import { denyUnlessAdmin } from '@/lib/auth';

export async function DELETE(
  _req: Request,
  ctx: RouteContext<'/api/menu/[id]'>
) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const { id } = await ctx.params;
  await deleteMenuItem(Number(id));
  return NextResponse.json({ ok: true });
}

export async function PATCH(
  req: NextRequest,
  ctx: RouteContext<'/api/menu/[id]'>
) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const { id } = await ctx.params;
  const body = await req.json();
  if ('move' in body) {
    await moveMenuItem(Number(id), body.move);
  } else if ('name' in body || 'price' in body || 'description' in body) {
    await updateMenuItem(Number(id), {
      name: body.name,
      price: body.price !== undefined ? Number(body.price) : undefined,
      description: body.description !== undefined ? String(body.description).trim() : undefined,
    });
  } else {
    const { stock } = body;
    const stockVal = (stock === null || stock === '' || stock === undefined) ? null : Number(stock);
    await setMenuStock(Number(id), stockVal);
  }
  return NextResponse.json({ ok: true });
}
