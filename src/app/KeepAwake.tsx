'use client';
import { useEffect } from 'react';

/** 화면을 켜 둔 동안 기기가 저절로 꺼지지 않게 한다. 지원하지 않는 브라우저에서는 아무 일도 하지 않는다. */
export default function KeepAwake() {
  useEffect(() => {
    if (!('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let requesting = false;
    let stopped = false;

    const request = async () => {
      if (requesting || document.hidden || (lock && !lock.released)) return;
      requesting = true;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (stopped) lock.release();
      } catch {
        // 절전 모드 등으로 거부되면 다음에 화면을 누를 때 다시 시도
      } finally {
        requesting = false;
      }
    };

    request();
    // 다른 탭이나 앱에 다녀오면 잠금이 풀리므로 다시 요청한다
    document.addEventListener('visibilitychange', request);
    window.addEventListener('pointerdown', request);
    return () => {
      stopped = true;
      lock?.release();
      document.removeEventListener('visibilitychange', request);
      window.removeEventListener('pointerdown', request);
    };
  }, []);
  return null;
}
