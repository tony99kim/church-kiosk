'use client';
import { useOrders, postOrderAction } from '@/lib/useOrders';
import type { Order } from '@/lib/store';
import { isWinter } from '@/lib/look';
import { usePickupUndo } from './PickupUndo';

type Kind = 'cafe' | 'food';
type Mode = 'prep' | 'pickup';

const SLOT_COUNT = 10;
const BUSY_COUNT = 8;

const THEME = {
  cafe: {
    name: '카페', header: 'bg-head-cafe', number: 'text-cafe', tint: 'bg-cafe-soft border-cafe/25',
    fill: 'bg-cafe border-cafe', button: 'bg-cafe text-white active:bg-cafe-dark',
  },
  food: {
    name: '음식', header: 'bg-head-food', number: 'text-food', tint: 'bg-food-soft border-food/25',
    fill: 'bg-food border-food', button: 'bg-food text-white active:bg-food-dark',
  },
};
const MODE_NAME = { prep: '준비대', pickup: '수령대' };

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

function Items({ order, kind, onFill, left }: { order: Order; kind: Kind; onFill?: boolean; left?: boolean }) {
  const items = Object.entries(kind === 'cafe' ? order.cafeItems : order.foodItems).filter(([, n]) => n > 0);
  return (
    <ul className={`w-full space-y-1 text-base leading-snug font-semibold ${left ? '' : 'text-center'}`}>
      {items.map(([name, n]) => {
        const options = formatOptions(order.itemOptions?.[name]);
        return (
          <li key={name}>
            {name}{n > 1 && <b className="font-extrabold"> ×{n}</b>}
            {options && <span className={`block text-sm font-medium ${onFill ? 'text-white/85' : 'text-sub'}`}>{options}</span>}
          </li>
        );
      })}
    </ul>
  );
}

type CardProps = { kind: Kind; mode: Mode; order: Order; slot?: number; compact?: boolean; onPickup: (order: Order) => void };

/** slot이 있으면 자리 카드, 없으면 자리가 날 때까지 기다리는 줄 */
function OrderCard({ kind, mode, order, slot, compact, onPickup }: CardProps) {
  const theme = THEME[kind];
  const isReady = (kind === 'cafe' ? order.cafeStatus : order.foodStatus) === 'ready';
  // 수령대에서는 지금 건네야 할 주문이 가장 눈에 띄어야 한다
  const onFill = mode === 'pickup' && isReady;
  const box = onFill ? `${theme.fill} text-white` : isReady ? theme.tint : mode === 'pickup' ? 'bg-transparent border-line' : 'bg-white border-white';
  const number = onFill ? 'text-white' : isReady ? theme.number : mode === 'pickup' ? 'text-sub' : 'text-ink';

  const undo = mode === 'prep' && isReady && (
    <button onClick={() => postOrderAction(order, `${kind}-unready`)}
      className={`shrink-0 rounded-lg border border-line bg-white font-semibold text-ink active:bg-soft ${slot ? '-my-1 px-2.5 py-1.5 text-sm' : 'px-4 py-3 text-base'}`}>
      ↩ 되돌리기
    </button>
  );
  const size = slot ? `w-full ${compact ? 'py-2' : 'py-3'}` : 'shrink-0 px-6 py-3';
  const action = mode === 'prep'
    ? isReady
      ? <p className={`${size} text-center text-base font-semibold ${theme.number}`}>수령 대기 중</p>
      : <button onClick={() => postOrderAction(order, `${kind}-ready`)} className={`${size} rounded-xl text-lg font-bold ${theme.button}`}>준비완료</button>
    : isReady
      ? <button onClick={() => onPickup(order)} className={`${size} rounded-xl bg-white text-lg font-bold active:bg-soft ${theme.number}`}>수령완료</button>
      : <p className={`${size} text-center text-base font-medium text-sub`}>준비 중</p>;

  if (!slot) {
    return (
      <div className={`flex items-center gap-4 rounded-2xl border p-3 pl-5 ${box}`}>
        <span className={`min-w-14 shrink-0 text-4xl font-extrabold tabular-nums ${number}`}>{order.number}</span>
        <div className="min-w-0 flex-1"><Items order={order} kind={kind} onFill={onFill} left /></div>
        {undo}
        {action}
      </div>
    );
  }

  return (
    <div className={`flex flex-col rounded-2xl border p-3 ${compact ? 'min-h-40 pb-2' : 'min-h-52'} ${box}`}>
      <div className={`flex items-center justify-between text-sm font-medium ${onFill ? 'text-white/85' : 'text-sub'}`}>
        <span>{MODE_NAME[mode]} {slot}</span>
        {undo}
      </div>
      <div className={`flex flex-1 flex-col items-center justify-center ${compact ? 'gap-1 pt-1 pb-2' : 'gap-2 py-3'}`}>
        <span className={`${compact ? 'text-5xl' : 'text-6xl'} leading-none font-extrabold tracking-tight tabular-nums ${number}`}>{order.number}</span>
        <Items order={order} kind={kind} onFill={onFill} />
      </div>
      {action}
    </div>
  );
}

/** 카페·음식의 준비대와 수령대가 함께 쓰는 화면 */
export default function StationBoard({ kind, mode }: { kind: Kind; mode: Mode }) {
  const orders = useOrders();
  const { pickup, undoBar } = usePickupUndo(kind);
  const theme = THEME[kind];

  const status = (o: Order) => kind === 'cafe' ? o.cafeStatus : o.foodStatus;
  const slotOf = (o: Order) => mode === 'prep'
    ? (kind === 'cafe' ? o.cafeSlot : o.foodSlot)
    : (kind === 'cafe' ? o.cafePickupSlot : o.foodPickupSlot);

  const active = orders.filter(o => status(o) === 'preparing' || status(o) === 'ready');
  const overflow = active.filter(o => !slotOf(o));
  const compact = overflow.length > 0; // 대기 줄이 스크롤 없이 보이도록 칸을 줄인다
  const count = mode === 'prep' ? active.filter(o => status(o) === 'preparing').length : active.length;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-ground">
      <header className={`flex shrink-0 items-center gap-4 px-6 py-3.5 text-head-ink ${theme.header}`}>
        <h1 className="text-2xl font-bold tracking-tight">{theme.name} {MODE_NAME[mode]}</h1>
        <span className={`rounded-full px-4 py-1 text-xl font-bold tabular-nums ${count >= BUSY_COUNT ? 'bg-danger-soft text-danger' : isWinter ? 'bg-white/20' : `${kind === 'cafe' ? 'bg-cafe-soft' : 'bg-food-soft'} ${theme.number}`}`}>{count}건</span>
        {overflow.length > 0 && <span className="ml-auto rounded-full bg-danger-soft px-4 py-1.5 text-base font-bold text-danger">대기 {overflow.length}건</span>}
      </header>

      <div className="flex-1 overflow-y-auto p-4">
        <div className={`grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 ${compact ? '' : 'min-h-full'}`}>
          {Array.from({ length: SLOT_COUNT }, (_, i) => i + 1).map(slot => {
            const order = active.find(o => slotOf(o) === slot);
            return order
              ? <OrderCard key={slot} kind={kind} mode={mode} order={order} slot={slot} compact={compact} onPickup={pickup} />
              : <div key={slot} className={`${compact ? 'min-h-40' : 'min-h-52'} rounded-2xl border border-dashed border-line p-3 text-sm font-medium text-sub`}>{MODE_NAME[mode]} {slot}</div>;
          })}
        </div>
        {overflow.length > 0 && (
          <div className="mt-4 space-y-2">
            <h2 className="px-1 text-lg font-bold text-danger">{MODE_NAME[mode]} 대기 중</h2>
            {overflow.map(o => <OrderCard key={o.id} kind={kind} mode={mode} order={o} onPickup={pickup} />)}
          </div>
        )}
      </div>
      {undoBar}
    </div>
  );
}
