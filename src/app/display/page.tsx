'use client';
import { useState, useEffect } from 'react';
import { useOrders } from '@/lib/useOrders';
import type { Order } from '@/lib/store';
import { isWinter } from '@/lib/look';
import MenuArt from '../MenuArt';
import WinterScene from '../WinterScene';

const PAGE_SIZE = 12;
const PAGE_INTERVAL = 10000;
const READY_FIELD = { foodStatus: 'bg-food text-white', cafeStatus: 'bg-cafe text-white' };

function Column({
  orders, statusKey, isReady,
}: {
  orders: Order[];
  statusKey: 'cafeStatus' | 'foodStatus';
  isReady: boolean;
}) {
  const filtered = orders.filter(o => o[statusKey] === (isReady ? 'ready' : 'preparing'));
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const [page, setPage] = useState(0);

  useEffect(() => {
    if (page >= totalPages) setPage(0);
  }, [totalPages, page]);

  useEffect(() => {
    if (totalPages <= 1) return;
    const t = setInterval(() => setPage(p => (p + 1) % totalPages), PAGE_INTERVAL);
    return () => clearInterval(t);
  }, [totalPages]);

  const visible = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const few = visible.length <= 6; // 적을 때는 멀리서도 보이게 더 크게

  return (
    <div className={`flex min-w-0 flex-1 flex-col ${isReady ? READY_FIELD[statusKey] : 'bg-white text-ink'}`}>
      <div className="flex items-baseline justify-between px-[1.6vw] pt-[1.4vw]">
        <h3 className="text-[1.9vw] font-bold tracking-tight">{isReady ? '가져가세요' : '준비 중'}</h3>
        <p className={`text-[1.3vw] font-medium ${isReady ? 'text-white/85' : 'text-sub'}`}>{filtered.length}건</p>
      </div>
      <div className={`grid min-h-0 flex-1 place-items-center p-[1vw] font-extrabold tracking-tight tabular-nums ${
        few ? 'grid-cols-2 grid-rows-3 text-[6.5vw] leading-none' : 'grid-cols-3 grid-rows-4 text-[4.4vw] leading-none'
      }`}>
        {visible.map(o => <span key={o.id}>{o.number}</span>)}
      </div>
      {totalPages > 1 && (
        <div className="flex justify-center gap-2 pb-4">
          {Array.from({ length: totalPages }, (_, i) => (
            <div key={i} className={`h-3 w-3 rounded-full bg-current ${i === page ? '' : 'opacity-30'}`} />
          ))}
        </div>
      )}
    </div>
  );
}

const SIDES = [
  { title: '음식', statusKey: 'foodStatus', art: '멸치주먹밥', type: 'food' },
  { title: '음료', statusKey: 'cafeStatus', art: '아이스커피', type: 'cafe' },
] as const;

export default function DisplayPage() {
  const orders = useOrders();

  return (
    <div className="flex h-dvh gap-[0.4vw] overflow-hidden bg-line">
      {SIDES.map(side => (
        <section key={side.title} className="flex min-w-0 flex-1 flex-col">
          <div className={`relative isolate flex shrink-0 items-center gap-[1vw] px-[1.6vw] ${isWinter ? 'py-[1.6vw] text-white' : 'bg-white py-[0.9vw]'}`}>
            {isWinter && <WinterScene align={side.type === 'food' ? 'xMinYMax' : 'xMaxYMax'} className="absolute inset-0 -z-10 h-full w-full" />}
            <MenuArt name={side.art} type={side.type} className="h-[5vw]" />
            <h2 className="text-[3.4vw] leading-none font-extrabold tracking-tight">{side.title}</h2>
          </div>
          <div className="flex min-h-0 flex-1">
            <Column orders={orders} statusKey={side.statusKey} isReady={false} />
            <Column orders={orders} statusKey={side.statusKey} isReady={true} />
          </div>
        </section>
      ))}
    </div>
  );
}
