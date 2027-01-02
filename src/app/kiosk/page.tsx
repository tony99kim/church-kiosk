'use client';
import { useState, useEffect, useRef } from 'react';
import type { MenuItem, PaymentInfo } from '@/lib/store';
import { useOrders } from '@/lib/useOrders';
import { useMenus } from '@/lib/useMenus';
import CambodiaScene from '../CambodiaScene';
import QrCode from '../QrCode';

const DONE_SCREEN_MS = 10_000;

function won(n: number) { return n.toLocaleString('ko-KR') + '원'; }

// groupId(string) → { optionName: qty }
type GroupSel = Record<string, Record<string, number>>;

interface CartItem {
  key: string;    // 카트 내 고유 키
  itemId: number;
  qty: number;
  options: GroupSel;
}

// 미리 골라두면 ICE/HOT을 확인하지 않고 담기 쉬우므로, 고를 것이 하나뿐일 때만 골라둔다
function defaultOptions(item: MenuItem): GroupSel {
  const opts: GroupSel = {};
  for (const g of item.optionGroups) {
    opts[String(g.id)] = (g.maxQty === 1 && g.required && g.options.length === 1)
      ? { [g.options[0].name]: 1 }
      : {};
  }
  return opts;
}

function mergeWithDefaults(existing: GroupSel, item: MenuItem): GroupSel {
  const merged = { ...existing };
  for (const g of item.optionGroups) {
    if (!(String(g.id) in merged)) merged[String(g.id)] = {};
  }
  return merged;
}

/**
 * 주문을 보내고, 응답을 못 받으면 같은 요청 번호로 다시 보낸다.
 * 서버가 번호를 보고 걸러내므로 여러 번 보내도 주문은 한 번만 저장된다.
 */
async function sendOrder(body: string): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch('/api/orders', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal: AbortSignal.timeout(8_000),
    }).catch(() => null);
    if (res && res.status < 500) return res;
    if (attempt === 3) throw new Error('no response');
    await new Promise(r => setTimeout(r, attempt * 1_000));
  }
}

/** 이 메뉴를 직접 담았거나, 재고가 연동된 옵션으로 고른 항목인지 */
function usesMenu(entry: CartItem, menuName: string, menus: MenuItem[]): boolean {
  if (menus.find(m => m.id === entry.itemId)?.name === menuName) return true;
  const target = menus.find(m => m.name === menuName);
  if (!target) return false;
  // 서버는 옵션 이름으로 연동 재고를 찾으므로 같은 기준을 쓴다
  const linked = new Set(menus.flatMap(m => m.optionGroups).flatMap(g => g.options)
    .filter(o => o.linkedMenuItemId === target.id).map(o => o.name));
  return Object.values(entry.options).some(sel => Object.entries(sel).some(([name, q]) => q > 0 && linked.has(name)));
}

type MenuCardProps = { item: MenuItem; totalQty: number; onOpen: () => void };
function MenuCard({ item, totalQty, onOpen }: MenuCardProps) {
  const soldOut = item.stock === 0;
  const inCart = totalQty > 0;
  // "세트메뉴(주먹밥2+컵라면1)"처럼 괄호로 끝나는 설명은 작은 글씨로 나눠 보여준다
  const [, title, detail] = item.name.match(/^(.+?)\s*\((.+)\)$/) ?? [null, item.name, ''];
  return (
    <button type="button" onClick={soldOut ? undefined : onOpen} disabled={soldOut}
      className={`relative flex min-h-36 flex-col rounded-2xl border-3 bg-white p-3 text-left xl:p-4 transition-transform ${
        soldOut ? 'cursor-not-allowed border-white' : inCart ? 'border-accent active:scale-[.97]' : 'border-white active:scale-[.97]'
      }`}>
      {inCart && !soldOut && (
        <span className="absolute -top-3 -right-2 flex h-9 min-w-9 items-center justify-center rounded-full bg-accent px-2 text-lg font-bold text-white tabular-nums">
          {totalQty}
        </span>
      )}
      <span className={`text-lg leading-snug font-bold tracking-tight xl:text-xl ${soldOut ? 'text-sub line-through' : ''}`}>{title}</span>
      {detail && <span className="mt-0.5 text-base leading-snug text-sub">{detail}</span>}
      {item.description && <span className="mt-1 text-base leading-snug text-sub">{item.description}</span>}
      <span className="mt-auto flex w-full flex-wrap items-baseline justify-between gap-x-2 pt-3">
        <span className={`text-xl font-semibold tabular-nums ${soldOut ? 'text-sub' : ''}`}>{won(item.price)}</span>
        {soldOut ? <span className="rounded-full bg-ink px-3 py-1 text-sm font-bold text-white">품절</span>
          : item.stock !== null ? <span className="text-base font-bold text-accent">잔여 {item.stock}개</span>
          : item.optionGroups.length > 0 && <span className="text-base text-sub">옵션 선택</span>}
      </span>
    </button>
  );
}

function MenuSection({ title, items, itemQty, onOpen }: { title: string; items: MenuItem[]; itemQty: (id: number) => number; onOpen: (item: MenuItem) => void }) {
  return (
    <section>
      <h2 className="mb-3 text-xl font-bold tracking-tight">{title}</h2>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(165px,1fr))] gap-3">
        {items.map(item => <MenuCard key={item.id} item={item} totalQty={itemQty(item.id)} onOpen={() => onOpen(item)} />)}
        {items.length === 0 && <p className="col-span-full py-8 text-center text-sub">메뉴 없음</p>}
      </div>
    </section>
  );
}

export default function KioskPage() {
  const [cart, setCart]   = useState<CartItem[]>([]);
  const [modalItem, setModal] = useState<MenuItem | null>(null);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [tempQty, setTempQty]   = useState(1);
  const [tempOpts, setTempOpts] = useState<GroupSel>({});
  const [orderNum, setOrderNum] = useState<number | null>(null);
  const [totalPaid, setTotalPaid] = useState(0);
  const [loading, setLoading]   = useState(false);
  const [paymentModal, setPaymentModal] = useState(false);
  const [transferModal, setTransferModal] = useState(false);
  const [payment, setPayment] = useState<PaymentInfo | null>(null); // null이면 아직 못 읽음
  const cartKeyRef = useRef(0);
  const requestIdRef = useRef<string | null>(null);

  // 장바구니가 그대로면 다시 눌러도 같은 주문으로 본다
  useEffect(() => { requestIdRef.current = null; }, [cart]);
  const { menus, refreshMenus } = useMenus(useOrders());

  const loadPayment = () => fetch('/api/payment', { cache: 'no-store', signal: AbortSignal.timeout(10_000) })
    .then(async r => { if (r.ok) setPayment(await r.json()); }).catch(() => {});
  useEffect(() => { loadPayment(); }, []);

  const chooseTransfer = () => {
    // 안내할 계좌를 넣지 않았으면 바로 주문한다
    if (payment && !payment.accountNumber && !payment.qr) { handleOrder('transfer'); return; }
    setPaymentModal(false);
    setTransferModal(true);
  };

  // 창을 연 뒤 메뉴가 새로 읽히면 바뀐 가격과 품절을 바로 반영한다
  const modal = modalItem && (menus.find(m => m.id === modalItem.id) ?? modalItem);
  const cafeMenu = menus.filter(m => m.type === 'cafe');
  const foodMenu = menus.filter(m => m.type === 'food');

  const itemQty = (itemId: number) => cart.filter(e => e.itemId === itemId).reduce((s, e) => s + e.qty, 0);
  const totalQty    = cart.reduce((s, e) => s + e.qty, 0);
  const totalAmount = cart.reduce((s, e) => {
    const item = menus.find(m => m.id === e.itemId);
    return s + (item ? item.price * e.qty : 0);
  }, 0);

  const openModal = (item: MenuItem, cartKey?: string) => {
    if (cartKey) {
      // 기존 항목 편집 (옵션 없는 메뉴)
      const entry = cart.find(e => e.key === cartKey);
      setModal(item); setEditingKey(cartKey);
      setTempQty(entry?.qty ?? 1);
      setTempOpts(mergeWithDefaults(entry?.options ?? {}, item));
    } else if (item.optionGroups.length === 0) {
      // 옵션 없는 메뉴: 기존 항목 편집 or 새 항목
      const existing = cart.find(e => e.itemId === item.id);
      setModal(item); setEditingKey(existing?.key ?? null);
      setTempQty(existing?.qty ?? 1);
      setTempOpts({});
    } else {
      // 옵션 있는 메뉴: 항상 새 항목 추가
      setModal(item); setEditingKey(null);
      setTempQty(1);
      setTempOpts(defaultOptions(item));
    }
  };

  const missingGroup = modal?.optionGroups.find(g =>
    g.required && Object.values(tempOpts[String(g.id)] ?? {}).reduce((s, q) => s + q, 0) !== g.maxQty);

  const addToCart = () => {
    if (!modal) return;
    if (missingGroup && tempQty > 0) return;
    if (editingKey) {
      if (tempQty === 0) setCart(p => p.filter(e => e.key !== editingKey));
      else setCart(p => p.map(e => e.key === editingKey ? { ...e, qty: tempQty, options: tempOpts } : e));
    } else if (tempQty > 0) {
      const existing = cart.find(e => e.itemId === modal.id && JSON.stringify(e.options) === JSON.stringify(tempOpts));
      if (existing) {
        setCart(p => p.map(e => e.key === existing.key ? { ...e, qty: e.qty + tempQty } : e));
      } else {
        const key = String(++cartKeyRef.current);
        setCart(p => [...p, { key, itemId: modal.id, qty: tempQty, options: tempOpts }]);
      }
    }
    setModal(null); setEditingKey(null);
  };

  const removeCartItem = (key: string) => setCart(p => p.filter(e => e.key !== key));

  const handleOrder = async (paymentMethod: 'cash' | 'transfer') => {
    setPaymentModal(false);
    setTransferModal(false);
    if (totalQty === 0 || loading) return;
    setLoading(true);
    try {
      const cafeItems: Record<string, number> = {};
      const foodItems: Record<string, number> = {};
      const itemOptions: Record<string, Record<string, Record<string, number>>> = {};

      // 같은 메뉴가 여러 항목일 때 "(2)", "(3)" 접미사
      const nameCount: Record<string, number> = {};
      for (const entry of cart) {
        const item = menus.find(m => m.id === entry.itemId);
        if (!item || entry.qty <= 0) continue;
        const base = item.name;
        nameCount[base] = (nameCount[base] ?? 0) + 1;
        const name = nameCount[base] > 1 ? `${base} (${nameCount[base]})` : base;
        if (item.type === 'cafe') cafeItems[name] = entry.qty;
        else foodItems[name] = entry.qty;
        const namedOpts: Record<string, Record<string, number>> = {};
        for (const g of item.optionGroups) {
          const sel = entry.options[String(g.id)] ?? {};
          if (Object.values(sel).some(q => q > 0)) namedOpts[g.name || String(g.id)] = sel;
        }
        if (Object.keys(namedOpts).length > 0) itemOptions[name] = namedOpts;
      }

      const requestId = (requestIdRef.current ??= crypto.randomUUID());
      const res = await sendOrder(JSON.stringify({ cafeItems, foodItems, itemOptions, paymentMethod, requestId }));
      if (res.status === 409) {
        const data = await res.json();
        await refreshMenus();
        if (data.remaining > 0) {
          alert(`"${data.name}"이(가) ${data.remaining}개만 남았습니다. 수량을 줄여 다시 주문해주세요.`);
          return;
        }
        const removed = cart.filter(e => usesMenu(e, data.name, menus));
        const names = [...new Set(removed.map(e => menus.find(m => m.id === e.itemId)?.name))].join(', ');
        setCart(p => p.filter(e => !removed.some(r => r.key === e.key)));
        alert(`"${data.name}"이(가) 방금 품절되었습니다.${names ? ` 장바구니에서 뺀 메뉴: ${names}` : ''}`);
        return;
      }
      if (!res.ok) throw new Error(`서버 오류: ${res.status}`);
      const data = await res.json();
      setTotalPaid(totalAmount);
      setOrderNum(data.number);
    } catch {
      alert('주문이 접수됐는지 확인하지 못했습니다. 인터넷 연결을 확인한 뒤 장바구니를 그대로 두고 다시 주문해주세요. 이미 접수됐다면 같은 주문 번호가 나옵니다.');
    } finally {
      setLoading(false);
    }
  };

  const resetAll = () => { setOrderNum(null); setCart([]); setTotalPaid(0); };

  // 다음 손님을 위해 완료 화면을 자동으로 닫는다
  useEffect(() => {
    if (orderNum === null) return;
    const timer = setTimeout(resetAll, DONE_SCREEN_MS);
    return () => clearTimeout(timer);
  }, [orderNum]);

  // ── 주문 완료 화면 ──
  if (orderNum !== null) {
    return (
      <div className="relative isolate flex h-dvh cursor-pointer flex-col items-center justify-center bg-dusk p-6 pb-[30vh] text-center text-white select-none" onClick={resetAll}>
        <CambodiaScene className="absolute inset-x-0 bottom-0 -z-10 h-[32vh] w-full" />
        <p className="text-3xl font-bold tracking-tight">주문이 완료되었습니다</p>
        <p className="mt-6 text-[min(48vw,25vh)] leading-none font-extrabold tracking-tighter tabular-nums">{orderNum}<span className="text-[.25em] font-bold tracking-normal">번</span></p>
        <p className="mt-6 text-xl">현황판에 이 번호가 나오면 받아가세요</p>
        {totalPaid > 0 && (
          <p className="mt-6 flex items-baseline gap-4 rounded-2xl bg-white px-8 py-4 text-ink">
            <span className="text-lg text-sub">결제 금액</span>
            <span className="text-3xl font-bold tabular-nums">{won(totalPaid)}</span>
          </p>
        )}
        <p className="mt-8 text-lg">화면을 터치하거나 {DONE_SCREEN_MS / 1000}초가 지나면 처음으로 돌아갑니다</p>
      </div>
    );
  }

  // ── 옵션 그룹 렌더 ──
  const renderGroup = (group: MenuItem['optionGroups'][0]) => {
    const gk = String(group.id);
    const sel = tempOpts[gk] ?? {};
    const totalSel = Object.values(sel).reduce((s, q) => s + q, 0);

    if (group.maxQty === 1) {
      const selected = Object.keys(sel).find(k => sel[k] > 0);
      return (
        <div className="grid grid-cols-2 gap-2">
          {group.options.map(opt => {
            const linkedItem = opt.linkedMenuItemId ? menus.find(m => m.id === opt.linkedMenuItemId) : null;
            const linkedSoldOut = linkedItem?.stock === 0;
            return (
              <button key={opt.id} type="button"
                onClick={(e) => { e.preventDefault(); if (!linkedSoldOut) setTempOpts(p => ({ ...p, [gk]: { [opt.name]: 1 } })); }}
                disabled={linkedSoldOut}
                className={`py-3 px-4 rounded-xl text-base font-semibold border-2 text-left transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                  linkedSoldOut ? 'border-line bg-soft' :
                  selected === opt.name ? 'border-accent bg-accent-soft' : 'border-line'
                }`}>
                <span className="block">{opt.name}</span>
                {linkedItem?.stock !== null && linkedItem?.stock !== undefined && (
                  <span className={`text-xs font-bold mt-0.5 block ${linkedItem.stock === 0 ? 'text-danger' : 'text-accent'}`}>
                    {linkedItem.stock === 0 ? '품절' : `잔여 ${linkedItem.stock}개`}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      );
    }

    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between text-sm text-sub px-1 mb-1">
          <span>총 {group.maxQty}개 선택</span>
          <span className={totalSel === group.maxQty ? 'text-food font-bold' : 'text-accent font-bold'}>
            {totalSel}/{group.maxQty}개 선택됨
          </span>
        </div>
        {group.options.map(opt => {
          const optQty = sel[opt.name] ?? 0;
          const linkedItem = opt.linkedMenuItemId ? menus.find(m => m.id === opt.linkedMenuItemId) : null;
          const linkedSoldOut = linkedItem?.stock === 0;
          return (
            <div key={opt.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl border-2 ${linkedSoldOut ? 'border-line bg-soft opacity-60' : optQty > 0 ? 'border-accent bg-accent-soft' : 'border-line'}`}>
              <div className="flex-1 min-w-0">
                <span className={`text-base font-semibold`}>{opt.name}</span>
                {linkedItem?.stock !== null && linkedItem?.stock !== undefined && (
                  <span className={`block text-xs font-bold mt-0.5 ${linkedItem.stock === 0 ? 'text-danger' : 'text-accent'}`}>
                    {linkedItem.stock === 0 ? '품절' : `잔여 ${linkedItem.stock}개`}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3">
                <button type="button"
                  onClick={(e) => { e.preventDefault(); setTempOpts(p => { const g = { ...p[gk] }; g[opt.name] = Math.max(0, (g[opt.name] ?? 0) - 1); return { ...p, [gk]: g }; }); }}
                  disabled={optQty === 0}
                  className="w-11 h-11 rounded-full bg-soft text-xl font-bold flex items-center justify-center disabled:opacity-30" aria-label="줄이기">−</button>
                <span className="text-lg font-bold w-5 text-center">{optQty}</span>
                <button type="button"
                  onClick={(e) => { e.preventDefault(); setTempOpts(p => { const g = { ...p[gk] }; const total = Object.values(g).reduce((s, q) => s + q, 0); if (total >= group.maxQty) return p; g[opt.name] = (g[opt.name] ?? 0) + 1; return { ...p, [gk]: g }; }); }}
                  disabled={totalSel >= group.maxQty || linkedSoldOut}
                  className="w-11 h-11 rounded-full bg-accent text-white text-xl font-bold flex items-center justify-center disabled:opacity-30 active:bg-accent-dark" aria-label="늘리기">+</button>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-ground lg:flex-row">
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="relative aspect-[1440/262] min-h-28 w-full">
          <CambodiaScene className="h-full w-full" />
          <h1 className="absolute top-5 left-5 text-3xl font-bold tracking-tight text-white">주문하기</h1>
        </div>
        <div className="space-y-6 p-5">
        <MenuSection title="음료" items={cafeMenu} itemQty={itemQty} onOpen={openModal} />
        <MenuSection title="음식" items={foodMenu} itemQty={itemQty} onOpen={openModal} />
        </div>
      </main>

      {/* 장바구니: 가로 화면에서는 오른쪽, 세로 화면에서는 아래 */}
      <aside className="flex shrink-0 flex-col border-t border-line bg-white lg:w-72 lg:border-t-0 lg:border-l xl:w-96">
        <div className={`items-baseline justify-between px-5 pt-4 lg:flex lg:pt-5 ${cart.length > 0 ? 'flex' : 'hidden'}`}>
          <h2 className="text-xl font-bold tracking-tight lg:text-2xl">장바구니</h2>
          {totalQty > 0 && <span className="text-base text-sub">{totalQty}개</span>}
        </div>
        {cart.length === 0 && <p className="hidden flex-1 px-5 pt-3 text-base text-sub lg:block">고른 메뉴가 여기에 담깁니다.</p>}
        {cart.length > 0 && (
          <ul className="max-h-[30dvh] divide-y divide-line overflow-y-auto overscroll-y-contain px-5 lg:max-h-none lg:flex-1" style={{ touchAction: 'pan-y' }}>
            {cart.map(entry => {
              const item = menus.find(m => m.id === entry.itemId);
              if (!item) return null;
              const optParts = item.optionGroups.map(g => {
                const sel = entry.options[String(g.id)] ?? {};
                return Object.entries(sel).filter(([, q]) => q > 0).map(([n, q]) => q > 1 ? `${n}×${q}` : n).join('+');
              }).filter(Boolean);
              const hasOpts = item.optionGroups.length > 0;
              return (
                <li key={entry.key} className="py-3">
                  <div className="flex items-start gap-2">
                    <p className="min-w-0 flex-1 text-base leading-snug font-semibold">{item.name} ×{entry.qty}</p>
                    <button type="button" onClick={() => removeCartItem(entry.key)} aria-label={`${item.name} 빼기`}
                      className="-my-2 -mr-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-2xl leading-none text-sub active:bg-soft">×</button>
                  </div>
                  {optParts.length > 0 && <p className="mt-0.5 text-sm text-sub">{optParts.join(' / ')}</p>}
                  <div className="mt-1 flex items-center justify-between">
                    <span className="text-base font-bold tabular-nums">{won(item.price * entry.qty)}</span>
                    {hasOpts && (
                      <button type="button" onClick={() => openModal(item, entry.key)}
                        className="rounded-lg border border-line px-4 py-2 text-sm font-semibold active:bg-soft">수정</button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <div className="p-4 lg:border-t lg:border-line lg:p-5">
          <button onClick={() => { if (totalQty > 0 && !loading) { setPaymentModal(true); loadPayment(); } }}
            disabled={totalQty === 0 || loading}
            className="flex w-full items-center justify-center gap-3 rounded-2xl bg-accent py-4 text-xl font-bold text-white transition-colors active:bg-accent-dark disabled:cursor-not-allowed disabled:bg-soft disabled:text-sub lg:py-5">
            {loading ? '주문 중...' : totalQty === 0 ? '메뉴를 선택해주세요' : <><span>주문하기</span><span className="tabular-nums">{won(totalAmount)}</span></>}
          </button>
        </div>
      </aside>

      {/* 접수 중에는 장바구니를 바꾸지 못하게 막는다 */}
      {loading && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <p className="bg-white rounded-3xl px-10 py-8 text-2xl font-bold shadow-2xl">주문을 접수하고 있습니다...</p>
        </div>
      )}

      {/* 결제 방식 선택 모달 */}
      {paymentModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-6">
          <div className="bg-white rounded-3xl w-full max-w-sm shadow-2xl p-8">
            <h2 className="text-2xl font-bold text-center mb-2">결제 방식</h2>
            <p className="text-5xl font-extrabold tracking-tight tabular-nums text-center mb-2">{won(totalAmount)}</p>
            <p className="text-sub text-center text-base mb-8">결제 방법을 선택해주세요</p>
            <div className="flex flex-col gap-4">
              <button onClick={() => handleOrder('cash')}
                className="w-full py-5 rounded-2xl bg-soft text-ink text-2xl font-bold active:bg-line">
                현금결제
              </button>
              <button onClick={chooseTransfer}
                className="w-full py-5 rounded-2xl bg-soft text-ink text-2xl font-bold active:bg-line">
                계좌이체
              </button>
            </div>
            <button onClick={() => setPaymentModal(false)}
              className="w-full mt-4 py-3 text-sub text-lg font-semibold">
              취소
            </button>
          </div>
        </div>
      )}

      {/* 계좌이체 안내 */}
      {transferModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div role="dialog" aria-modal="true" aria-label="계좌이체" className="flex max-h-full w-full max-w-3xl flex-col overflow-y-auto rounded-3xl bg-white p-6 text-center shadow-2xl sm:p-8">
            <h2 className="text-2xl font-bold">계좌이체</h2>
            <p className="mt-1 text-5xl font-extrabold tracking-tight tabular-nums">{won(totalAmount)}</p>
            <div className="my-6 flex flex-col items-center justify-center gap-6 sm:flex-row sm:gap-10">
              {payment?.qr && (
                <div>
                  <QrCode text={payment.qr} className="mx-auto h-56 w-56 rounded-2xl border border-line" />
                  <p className="mt-2 text-lg font-semibold">휴대폰으로 QR을 찍어주세요</p>
                </div>
              )}
              {payment?.accountNumber && (
                <div className="min-w-0">
                  <p className={`font-semibold text-sub ${payment.qr ? 'text-xl' : 'text-2xl'}`}>{payment.bank}</p>
                  <p className={`my-1 font-extrabold tabular-nums ${payment.qr ? 'text-3xl' : 'text-4xl sm:text-6xl'}`}>{payment.accountNumber}</p>
                  {payment.holder && <p className="text-xl font-semibold">예금주 {payment.holder}</p>}
                </div>
              )}
              {!payment?.qr && !payment?.accountNumber && <p className="text-xl font-semibold">계좌번호를 불러오지 못했습니다. 직원에게 물어봐주세요.</p>}
            </div>
            <p className="mb-4 text-lg text-sub">위 금액을 보낸 뒤 아래 버튼을 눌러야 주문이 접수됩니다</p>
            <button onClick={() => handleOrder('transfer')} className="w-full rounded-2xl bg-accent py-5 text-2xl font-bold text-white active:bg-accent-dark">보냈어요, 주문하기</button>
            <button onClick={() => { setTransferModal(false); setPaymentModal(true); }} className="mt-2 w-full py-3 text-lg font-semibold text-sub">뒤로</button>
          </div>
        </div>
      )}

      {/* 옵션 모달 */}
      {modal && (
        <div className="fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center z-50">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl w-full sm:max-w-lg shadow-2xl flex flex-col max-h-[85vh]">
            <div className="px-6 pt-5 pb-4 border-b border-line flex items-start justify-between shrink-0">
              <div>
                <h3 className="text-2xl font-bold tracking-tight">{modal.name}</h3>
                {modal.description && <p className="mt-1 text-base text-sub">{modal.description}</p>}
                <p className="text-lg font-semibold mt-0.5">{won(modal.price)}</p>
              </div>
              <button type="button" onClick={() => { setModal(null); setEditingKey(null); }} aria-label="닫기" className="-mr-3 -mt-2 flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-3xl leading-none text-sub active:bg-soft">×</button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
              {modal.optionGroups.map(group => (
                <div key={group.id}>
                  <div className="flex items-center gap-2 mb-2">
                    <p className="text-base font-bold">{group.name}</p>
                    {group.required
                      ? <span className="text-sm font-semibold bg-accent-soft text-accent-dark px-2 py-0.5 rounded-full">필수</span>
                      : <span className="text-sm bg-soft text-sub px-2 py-0.5 rounded-full">선택</span>}
                  </div>
                  {renderGroup(group)}
                </div>
              ))}
              {modal.optionGroups.length === 0 && <p className="text-sub text-sm text-center py-2">옵션 없음</p>}
            </div>

            <div className="px-6 py-4 border-t border-line shrink-0">
              <div className="flex items-center justify-between mb-4">
                <span className="text-base font-medium">수량</span>
                <div className="flex items-center gap-4">
                  <button type="button" onClick={() => setTempQty(q => Math.max(0, q - 1))}
                    className="w-12 h-12 rounded-full bg-soft text-2xl font-bold flex items-center justify-center active:bg-line" aria-label="줄이기">−</button>
                  <span className="text-2xl font-bold w-8 text-center">{tempQty}</span>
                  <button type="button" onClick={() => setTempQty(q => q + 1)}
                    className="w-12 h-12 rounded-full bg-accent text-white text-2xl font-bold flex items-center justify-center active:bg-accent-dark" aria-label="늘리기">+</button>
                </div>
              </div>
              <button type="button" onClick={addToCart} disabled={!!missingGroup && tempQty > 0}
                className="w-full py-4 rounded-2xl text-xl font-bold text-white bg-accent active:bg-accent-dark disabled:bg-soft disabled:text-sub">
                {missingGroup && tempQty > 0 ? `${missingGroup.name || '옵션'} 선택해주세요` : tempQty === 0 ? '삭제' : editingKey ? `수정 완료 — ${won(modal.price * tempQty)}` : `담기 — ${won(modal.price * tempQty)}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
