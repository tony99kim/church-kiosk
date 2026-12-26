'use client';
import { useState, useEffect, useRef, useCallback } from 'react';
import type { MenuItem, Order } from './store';

const REFRESH_MS = 30_000;
const RETRY_MS = 3_000;
const IDLE_MS = 5 * 60_000;

/**
 * 주문 화면의 메뉴. 쓰는 동안은 30초마다, 주문이 바뀌면 바로 새로 읽는다.
 * 5분 동안 터치가 없으면 확인을 멈추고 마지막 메뉴를 그대로 보여준다.
 * 켜 둔 채 잊은 화면이 데이터베이스를 계속 깨워 Neon 무료 사용량을 소진하지 않게 하기 위해서다.
 * 다시 누르면 바로 최신 메뉴를 읽는다.
 */
export function useMenus(orders: Order[]) {
  const [menus, setMenus] = useState<MenuItem[]>([]);
  const loadRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let current: AbortController | undefined;
    let lastTouch = Date.now();
    let loaded = false;
    let stopped = false;

    const isIdle = () => document.hidden || Date.now() - lastTouch >= IDLE_MS;

    const load = async () => {
      clearTimeout(timer);
      current?.abort(); // 먼저 보낸 요청이 늦게 도착해 새 메뉴를 덮어쓰지 않도록
      const mine = (current = new AbortController());
      const timeout = setTimeout(() => mine.abort(), 10_000);
      let ok = false;
      try {
        const res = await fetch('/api/menu', { signal: mine.signal, cache: 'no-store' });
        if (res.ok) {
          const next = await res.json() as MenuItem[];
          if (!stopped && mine === current) setMenus(next);
          ok = loaded = true;
        }
      } catch {
        // 아래에서 다시 시도
      } finally {
        clearTimeout(timeout);
      }
      if (stopped || mine !== current) return;
      timer = setTimeout(tick, ok || isIdle() ? REFRESH_MS : RETRY_MS);
    };
    // 메뉴를 한 번도 못 읽었으면 쉬지 않고 계속 시도한다
    const tick = () => { if (!loaded || !isIdle()) load(); };

    const touch = () => {
      const wasIdle = isIdle();
      lastTouch = Date.now();
      if (wasIdle) load();
    };
    const visible = () => { if (!document.hidden) { lastTouch = Date.now(); load(); } };

    loadRef.current = load;
    load();
    window.addEventListener('pointerdown', touch);
    document.addEventListener('visibilitychange', visible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      current?.abort();
      window.removeEventListener('pointerdown', touch);
      document.removeEventListener('visibilitychange', visible);
    };
  }, []);

  // 주문이 들어올 때마다 재고 갱신 (품절 반영)
  useEffect(() => {
    if (orders.length > 0) loadRef.current();
  }, [orders]);

  const refreshMenus = useCallback(() => loadRef.current(), []);
  return { menus, refreshMenus };
}
