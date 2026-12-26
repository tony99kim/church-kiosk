export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { checkPassword, startAdminSession } from '@/lib/auth';

export async function POST(req: NextRequest) {
  if (!process.env.ADMIN_PASSWORD) return NextResponse.json({ error: 'not configured' }, { status: 503 });
  const body = await req.json().catch(() => null);
  if (typeof body?.password !== 'string' || !checkPassword(body.password)) {
    await new Promise(r => setTimeout(r, 1000)); // 비밀번호 대입 속도 늦추기
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  await startAdminSession();
  return NextResponse.json({ ok: true });
}
