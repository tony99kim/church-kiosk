'use client';
import { useLostSince } from '@/lib/useOrders';

/** 서버와 연결이 끊기면 화면이 예전 내용일 수 있음을 알린다. */
export default function ConnectionBanner() {
  const lostSince = useLostSince();
  if (lostSince === null) return null;
  const time = new Date(lostSince).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
  return (
    <div role="status" className="fixed top-0 inset-x-0 z-[60] pointer-events-none bg-red-600 text-white text-center px-4 py-3 text-xl font-black shadow-lg">
      ⚠️ 인터넷 연결이 끊겼습니다{lostSince > 0 && ` — ${time} 이후 주문은 보이지 않습니다`}
    </div>
  );
}
