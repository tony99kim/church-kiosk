export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { getPaymentInfo, savePaymentInfo } from '@/lib/store';
import { denyUnlessAdmin } from '@/lib/auth';

// 손님에게 보여주는 정보라 읽기는 누구나 할 수 있다
export async function GET() {
  return NextResponse.json(await getPaymentInfo());
}

export async function PUT(req: NextRequest) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const info = {
    bank: text(body?.bank, 30), accountNumber: text(body?.accountNumber, 40),
    holder: text(body?.holder, 40), qr: text(body?.qr, 1000),
  };
  if (!info.accountNumber && (info.bank || info.holder)) {
    return NextResponse.json({ error: 'account number required' }, { status: 400 });
  }
  await savePaymentInfo(info);
  return NextResponse.json(info);
}
