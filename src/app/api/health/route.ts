export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { getOrders } from '@/lib/store';

// vercel.json의 예약 작업이 매일 호출한다.
// Supabase 무료 프로젝트는 일주일 동안 사용이 거의 없으면 일시 중지되기 때문.
export async function GET() {
  await getOrders();
  return NextResponse.json({ ok: true });
}
