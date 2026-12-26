'use client';
import { useState, useEffect } from 'react';
import type { Order } from './store';

const MINUTE = 60_000;

const HOUR = 60 * MINUTE;
const KST_OFFSET = 9 * HOUR;

// 주문이 오가는 동안은 2초마다, 한동안 변화가 없으면 천천히 확인한다.
// 켜 둔 채 잊은 화면이 Vercel과 Neon의 무료 사용량을 소진하지 않도록,
// 일요일(한국 시간)이 아닌 날 3시간 넘게 조용하면 매시 정각에만 확인한다.
// 정각에 맞추는 이유는 모든 화면이 함께 확인해야 그 사이 데이터베이스가 쉴 수 있어서다.
function pollDelay(idleMs: number, now = Date.now()): number {
  if (idleMs < 30 * MINUTE) return 2_000;
  if (idleMs < 3 * HOUR) return 5_000;
  const isSunday = new Date(now + KST_OFFSET).getUTCDay() === 0;
  return isSunday ? 10_000 : HOUR - (now % HOUR) + 1_000;
}

const REFRESH_EVENT = 'kiosk:refresh-orders';

/** 주문 목록을 바꾼 직후 이 화면을 바로 갱신한다. */
export function refreshOrders() {
  window.dispatchEvent(new Event(REFRESH_EVENT));
}

/** 준비완료·수령 버튼 처리. 실패하면 알리고, 성공하면 화면을 바로 갱신한다. */
export async function postOrderAction(orderId: number, action: string) {
  try {
    const res = await fetch(`/api/orders/${orderId}/${action}`, { method: 'POST' });
    if (!res.ok) throw new Error(String(res.status));
  } catch {
    alert(`${orderId}번 주문 처리에 실패했습니다. 인터넷 연결을 확인하고 다시 눌러주세요.`);
  }
  refreshOrders();
}

export function useOrders({ includeFinishedToday = false } = {}): Order[] {
  const [orders, setOrders] = useState<Order[]>([]);

  useEffect(() => {
    const url = includeFinishedToday ? '/api/orders?finished=today' : '/api/orders';
    let timer: ReturnType<typeof setTimeout> | undefined;
    let current: AbortController | undefined;
    let last = '';
    let lastActivity = Date.now();
    let stopped = false;

    const poll = async () => {
      clearTimeout(timer);
      current?.abort(); // 먼저 보낸 요청이 늦게 도착해 새 상태를 덮어쓰지 않도록
      const mine = (current = new AbortController());
      const timeout = setTimeout(() => mine.abort(), 10_000);
      try {
        const res = await fetch(url, { signal: mine.signal, cache: 'no-store' });
        if (res.ok) {
          const text = await res.text();
          if (text !== last) {
            const next = JSON.parse(text) as Order[];
            last = text;
            lastActivity = Date.now();
            setOrders(next);
          }
        }
      } catch {
        // 연결이 끊기면 다음 차례에 다시 시도
      } finally {
        clearTimeout(timeout);
      }
      if (stopped || mine !== current || document.hidden) return;
      timer = setTimeout(poll, pollDelay(Date.now() - lastActivity));
    };

    const wake = () => {
      if (document.hidden) { clearTimeout(timer); return; }
      lastActivity = Date.now();
      poll();
    };
    const touch = () => {
      // 천천히 확인하던 화면을 누르면 바로 빠른 확인으로 돌아온다
      if (Date.now() - lastActivity >= 30 * MINUTE) wake();
      else lastActivity = Date.now();
    };

    poll();
    window.addEventListener(REFRESH_EVENT, wake);
    window.addEventListener('pointerdown', touch);
    document.addEventListener('visibilitychange', wake);
    return () => {
      stopped = true;
      clearTimeout(timer);
      current?.abort();
      window.removeEventListener(REFRESH_EVENT, wake);
      window.removeEventListener('pointerdown', touch);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [includeFinishedToday]);

  return orders;
}
