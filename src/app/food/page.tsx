'use client';
import { useOrders, postOrderAction } from '@/lib/useOrders';
import type { Order } from '@/lib/store';

function formatOptions(opts: unknown): string | null {
  if (!opts || typeof opts !== 'object' || Array.isArray(opts)) return null;
  const parts: string[] = [];
  for (const [, v] of Object.entries(opts as Record<string, unknown>)) {
    if (typeof v === 'string') { parts.push(v); continue; }
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const s = Object.entries(v as Record<string, number>).filter(([, q]) => q > 0).map(([n, q]) => q > 1 ? `${n}×${q}` : n).join('+');
      if (s) parts.push(s);
    }
  }
  return parts.length ? parts.join(' / ') : null;
}

function SlotCard({ slot, order }: { slot: number; order?: Order }) {
  const ready = () => order && postOrderAction(order, 'food-ready');
  const isReady = order?.foodStatus === 'ready';

  const items = order
    ? Object.entries(order.foodItems).filter(([, n]) => n > 0)
        .map(([name, n]) => n > 1 ? `${name} ×${n}` : name).join(' / ')
    : '';

  const optLines = order
    ? Object.entries(order.itemOptions ?? {}).map(([, opts]) => formatOptions(opts)).filter(Boolean)
    : [];

  return (
    <div className={`rounded-2xl border-2 flex flex-col min-h-48 ${
      order
        ? isReady
          ? 'bg-blue-50 border-blue-400 shadow-md'
          : 'bg-white border-green-400 shadow-md'
        : 'bg-gray-100 border-gray-200'
    }`}>
      <div className={`flex items-center justify-between px-3 pt-2.5 ${
        order ? (isReady ? 'text-blue-500' : 'text-green-600') : 'text-gray-300'
      }`}>
        <span className="text-sm font-bold">준비대 {slot}</span>
        {order && (isReady ? (
          <button onClick={() => postOrderAction(order, 'food-unready')} className="-my-1 px-3 py-1.5 rounded-lg border border-blue-300 bg-white text-blue-600 text-sm font-bold active:bg-blue-100">
            ↩ 되돌리기
          </button>
        ) : (
          <span className="text-sm text-gray-400 font-bold">#{order.number}</span>
        ))}
      </div>

      {order ? (
        <>
          <div className="flex-1 flex flex-col items-center justify-center px-2">
            <span className={`text-6xl font-black leading-none ${isReady ? 'text-blue-500' : 'text-green-600'}`}>{order.number}</span>
            <span className="text-sm text-gray-600 text-center mt-1.5 leading-tight line-clamp-2 font-medium">{items}</span>
            {optLines.map((s, i) => <span key={i} className="text-sm font-bold bg-sky-100 text-sky-700 px-2 py-0.5 rounded-full text-center mt-1 leading-snug">{s}</span>)}
          </div>
          {isReady ? (
            <div className="mx-2 mb-2.5 py-2.5 rounded-xl bg-blue-500 text-white text-base font-bold text-center">
              수령 대기 중
            </div>
          ) : (
            <button onClick={ready} className="mx-2 mb-2.5 py-2.5 rounded-xl bg-green-500 text-white text-base font-bold active:bg-green-600">
              준비완료
            </button>
          )}
        </>
      ) : (
        <div className="flex-1 flex items-center justify-center text-gray-300 text-4xl font-light">—</div>
      )}
    </div>
  );
}

function OverflowCard({ order }: { order: Order }) {
  const isReady = order.foodStatus === 'ready';
  const onReady = () => postOrderAction(order, 'food-ready');

  const items = Object.entries(order.foodItems).filter(([, n]) => n > 0)
    .map(([name, n]) => n > 1 ? `${name} ×${n}` : name).join(' / ');
  const optLines = Object.entries(order.itemOptions ?? {}).map(([, opts]) => formatOptions(opts)).filter(Boolean);

  return (
    <div className={`rounded-2xl border-2 p-4 flex items-center gap-4 ${
      isReady ? 'bg-blue-50 border-blue-400' : 'bg-white border-green-400'
    }`}>
      <span className={`text-4xl font-black shrink-0 ${isReady ? 'text-blue-500' : 'text-green-600'}`}>{order.number}</span>
      <div className="flex-1 min-w-0">
        <p className="text-base font-semibold text-slate-700 truncate">{items}</p>
        {optLines.map((s, i) => <p key={i} className="text-sm font-bold bg-sky-100 text-sky-700 px-2 py-0.5 rounded-full truncate mt-0.5">{s}</p>)}
      </div>
      {isReady ? (
        <>
          <button onClick={() => postOrderAction(order, 'food-unready')} className="shrink-0 px-4 py-2.5 rounded-xl border border-blue-300 bg-white text-blue-600 text-base font-bold active:bg-blue-100">
            ↩ 되돌리기
          </button>
          <span className="shrink-0 px-5 py-2.5 rounded-xl bg-blue-100 text-blue-500 text-base font-bold">
            수령 대기 중
          </span>
        </>
      ) : (
        <button onClick={onReady} className="shrink-0 px-5 py-2.5 rounded-xl bg-green-500 text-white text-base font-bold active:bg-green-600">
          준비완료
        </button>
      )}
    </div>
  );
}

export default function FoodPage() {
  const orders = useOrders();
  const active = orders.filter(o => o.foodStatus === 'preparing' || o.foodStatus === 'ready');
  const overflow = active.filter(o => !o.foodSlot);
  const slots = Array.from({ length: 10 }, (_, i) => ({ slot: i + 1, order: active.find(o => o.foodSlot === i + 1) }));
  const preparingCount = active.filter(o => o.foodStatus === 'preparing').length;

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-green-50">
      <header className="bg-green-600 text-white px-6 py-4 flex items-center gap-4 shrink-0">
        <h1 className="text-3xl font-black">🍱 음식 준비대</h1>
        <span className={`text-2xl font-black px-4 py-1 rounded-full ${preparingCount >= 8 ? 'bg-red-500' : 'bg-green-800'}`}>{preparingCount}건</span>
        {overflow.length > 0 && <span className="ml-auto text-base bg-red-500 px-3 py-1.5 rounded-full font-bold">대기 {overflow.length}건</span>}
      </header>

      <div className="flex-1 overflow-y-auto p-3">
        <div className="grid grid-cols-5 gap-3">
          {slots.map(({ slot, order }) => <SlotCard key={slot} slot={slot} order={order} />)}
        </div>
        {overflow.length > 0 && (
          <div className="mt-4 space-y-2">
            <p className="text-base font-bold text-red-600 px-1">준비대 대기 중</p>
            {overflow.map(o => <OverflowCard key={o.id} order={o} />)}
          </div>
        )}
      </div>
    </div>
  );
}
