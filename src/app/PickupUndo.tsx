'use client';
import { useEffect, useState } from 'react';
import { postOrderAction } from '@/lib/useOrders';
import type { Order } from '@/lib/store';

const KEEP_MS = 60_000;
const MAX_SHOWN = 3;

/** 수령완료를 누른 주문을 잠시 기억해 두었다가 되돌릴 수 있게 한다. */
export function usePickupUndo(kind: 'cafe' | 'food') {
  const [recent, setRecent] = useState<{ order: Order; at: number }[]>([]);

  useEffect(() => {
    if (recent.length === 0) return;
    const oldest = Math.min(...recent.map(r => r.at));
    const timer = setTimeout(
      () => setRecent(list => list.filter(r => Date.now() - r.at < KEEP_MS)),
      Math.max(0, oldest + KEEP_MS - Date.now()) + 50,
    );
    return () => clearTimeout(timer);
  }, [recent]);

  const forget = (order: Order) => setRecent(list => list.filter(r => r.order.id !== order.id));

  const pickup = async (order: Order) => {
    if (!await postOrderAction(order, `${kind}-pickup`)) return;
    setRecent(list => [{ order, at: Date.now() }, ...list.filter(r => r.order.id !== order.id)].slice(0, MAX_SHOWN));
  };

  const undo = async (order: Order) => {
    if (await postOrderAction(order, `${kind}-unpickup`)) forget(order);
  };

  const undoBar = recent.length > 0 && (
    <div className="shrink-0 bg-slate-800 text-white px-4 py-3 flex items-center gap-3 overflow-x-auto">
      {recent.map(({ order }) => (
        <div key={order.id} className="flex items-center gap-3 bg-slate-700 rounded-xl pl-4 pr-2 py-2 shrink-0">
          <span className="text-base font-bold">{order.number}번 수령완료</span>
          <button onClick={() => undo(order)} className="px-4 py-2 rounded-lg bg-white text-slate-800 text-base font-bold active:bg-slate-200">
            ↩ 되돌리기
          </button>
        </div>
      ))}
    </div>
  );

  return { pickup, undoBar };
}
