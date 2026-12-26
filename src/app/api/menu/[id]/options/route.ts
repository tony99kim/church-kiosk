export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { saveMenuOptions } from '@/lib/store';
import { denyUnlessAdmin } from '@/lib/auth';

export async function PUT(
  req: NextRequest,
  ctx: RouteContext<'/api/menu/[id]/options'>
) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  try {
    const { id } = await ctx.params;
    const { groups } = await req.json();
    await saveMenuOptions(Number(id), groups ?? []);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
