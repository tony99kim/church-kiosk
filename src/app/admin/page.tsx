'use client';
import { useState, useEffect, useCallback } from 'react';
import { postOrderAction, refreshOrders, useOrders } from '@/lib/useOrders';
import type { MenuItem, Order } from '@/lib/store';
import PaymentSettings from './PaymentSettings';

interface Stats { totalOrders: number; totalRevenue: number; paymentRevenue: { cash: number; transfer: number }; cafeItems: Record<string, number>; foodItems: Record<string, number>; optionItems: Record<string, number>; itemRevenue: Record<string, number>; }
interface UnpricedItem { name: string; currentPrice: number | null; orderCount: number; }

type EditGroup = { id?: number; name: string; required: boolean; maxQty: number; options: { id?: number; name: string; price: number; linkedMenuItemId?: number | null }[] };

// 로그인이 풀렸으면 로그인 화면으로 돌아가고, 서버 오류면 알린다
async function adminFetch(url: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, init);
  if (res.status === 401) { location.reload(); throw new Error('로그인이 필요합니다'); }
  if (res.status >= 500) alert(`처리하지 못했습니다 (${res.status}). 잠시 후 다시 시도해주세요.`);
  return res;
}

function formatOpts(opts: unknown): string {
  if (!opts || typeof opts !== 'object' || Array.isArray(opts)) return '';
  const parts: string[] = [];
  for (const [, v] of Object.entries(opts as Record<string, unknown>)) {
    if (typeof v === 'string') { parts.push(v); continue; }
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const s = Object.entries(v as Record<string, number>).filter(([, q]) => q > 0).map(([n, q]) => q > 1 ? `${n}×${q}` : n).join('+');
      if (s) parts.push(s);
    }
  }
  return parts.join(' / ');
}

export default function AdminPage() {
  const [tab, setTab] = useState<'menu' | 'orders' | 'stats'>('menu');
  const [menus, setMenus]   = useState<MenuItem[]>([]);
  const [stats, setStats]   = useState<Stats | null>(null);
  const [newName, setNewName]   = useState('');
  const [newType, setNewType]   = useState<'cafe' | 'food'>('cafe');
  const [newPrice, setNewPrice] = useState('');
  const [newStock, setNewStock] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [editingStockId, setEditingStockId] = useState<number | null>(null);
  const [editingStockVal, setEditingStockVal] = useState('');
  const [editingField, setEditingField] = useState<{ id: number; field: 'name' | 'price' | 'description'; val: string } | null>(null);
  const todayKST = () => { const kst = new Date(Date.now() + 9 * 60 * 60 * 1000); return kst.toISOString().slice(0, 10); };
  const [selectedDate, setSelectedDate] = useState<string>(todayKST());
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [calMonth, setCalMonth] = useState(() => todayKST().slice(0, 7));
  const [calOpen, setCalOpen] = useState(false);
  const [unpricedItems, setUnpricedItems] = useState<UnpricedItem[] | null>(null);
  const [priceEdits, setPriceEdits] = useState<Record<string, string>>({});
  const [fixPriceOpen, setFixPriceOpen] = useState(false);
  const formatDate = (d: string) => { const [y, m, day] = d.split('-'); return `${y}년 ${Number(m)}월 ${Number(day)}일`; };

  const saveField = async () => {
    if (!editingField) return;
    const body = editingField.field === 'name'
      ? { name: editingField.val.trim() }
      : editingField.field === 'description'
      ? { description: editingField.val.trim() }
      : { price: Number(editingField.val) || 0 };
    await adminFetch(`/api/menu/${editingField.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    setEditingField(null);
    loadMenus();
  };

  const allOrders = useOrders({ includeFinishedToday: true });
  const activeOrders = allOrders.filter(o =>
    o.cafeStatus === 'preparing' || o.cafeStatus === 'ready' ||
    o.foodStatus === 'preparing' || o.foodStatus === 'ready'
  );
  const todayStr = todayKST();
  const pickedOrders = allOrders.filter(o => {
    const inActive = o.cafeStatus === 'preparing' || o.cafeStatus === 'ready' ||
      o.foodStatus === 'preparing' || o.foodStatus === 'ready';
    if (inActive) return false;
    if (o.cafeStatus !== 'picked' && o.foodStatus !== 'picked') return false;
    const d = new Date(o.createdAt + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
    return d === todayStr;
  });
  const [showPicked, setShowPicked] = useState(false);

  const [optItem, setOptItem]     = useState<MenuItem | null>(null);
  const [editGroups, setEditGroups] = useState<EditGroup[]>([]);

  type EditOrderState = {
    orderId: number;
    orderNumber: number;
    cafeItems: Record<string, number>;
    foodItems: Record<string, number>;
    itemOptions: Record<string, Record<string, Record<string, number>>>;
  };
  const [editOrderState, setEditOrderState] = useState<EditOrderState | null>(null);

  const findMenuByOrderName = (name: string) => {
    const base = name.replace(/ \(\d+\)$/, '');
    return menus.find(m => m.name === base);
  };

  const openOrderEdit = (order: Order) => {
    const fullOpts: EditOrderState['itemOptions'] = {};
    for (const [itemName, groupMap] of Object.entries(order.itemOptions ?? {})) {
      const menuItem = findMenuByOrderName(itemName);
      if (!menuItem) { fullOpts[itemName] = groupMap; continue; }
      const fullGroup: Record<string, Record<string, number>> = {};
      for (const group of menuItem.optionGroups) {
        const cur = groupMap[group.name] ?? {};
        fullGroup[group.name] = Object.fromEntries(group.options.map(o => [o.name, cur[o.name] ?? 0]));
      }
      fullOpts[itemName] = fullGroup;
    }
    setEditOrderState({ orderId: order.id, orderNumber: order.number, cafeItems: { ...order.cafeItems }, foodItems: { ...order.foodItems }, itemOptions: fullOpts });
  };

  const saveOrderEdit = async () => {
    if (!editOrderState) return;
    for (const [itemName, groupMap] of Object.entries(editOrderState.itemOptions)) {
      const menuItem = findMenuByOrderName(itemName);
      if (!menuItem) continue;
      for (const group of menuItem.optionGroups) {
        if (!group.required) continue;
        const total = Object.values(groupMap[group.name] ?? {}).reduce((s, q) => s + q, 0);
        if (total !== group.maxQty) {
          alert(`"${itemName}"의 "${group.name}" 옵션을 ${group.maxQty}개 선택해주세요. (현재 ${total}개)`);
          return;
        }
      }
    }
    const cleanOpts: EditOrderState['itemOptions'] = {};
    for (const [itemName, groupMap] of Object.entries(editOrderState.itemOptions)) {
      const cleaned: Record<string, Record<string, number>> = {};
      for (const [groupName, opts] of Object.entries(groupMap)) {
        const filtered = Object.fromEntries(Object.entries(opts).filter(([, q]) => q > 0));
        if (Object.keys(filtered).length > 0) cleaned[groupName] = filtered;
      }
      if (Object.keys(cleaned).length > 0) cleanOpts[itemName] = cleaned;
    }
    try {
      const res = await adminFetch(`/api/admin/orders/${editOrderState.orderId}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cafeItems: editOrderState.cafeItems, foodItems: editOrderState.foodItems, itemOptions: cleanOpts }),
      });
      if (!res.ok) { alert(`저장 실패 (${res.status})`); return; }
      setEditOrderState(null);
      refreshOrders();
    } catch (e) {
      alert(`저장 오류: ${String(e)}`);
    }
  };

  const loadMenus = useCallback(() => adminFetch('/api/menu').then(r => r.json()).then(setMenus), []);
  const loadStats = useCallback(() => {
    const url = selectedDate ? `/api/stats?date=${selectedDate}` : '/api/stats';
    return adminFetch(url).then(r => r.json()).then(setStats);
  }, [selectedDate]);
  const loadDates = useCallback(() => adminFetch('/api/admin/dates').then(r => r.json()).then(setAvailableDates), []);

  const loadUnpriced = (date?: string) => {
    const url = date ? `/api/admin/fix-prices?date=${date}` : '/api/admin/fix-prices';
    return adminFetch(url).then(r => r.json()).then((items: UnpricedItem[]) => {
      setUnpricedItems(items);
      setPriceEdits(Object.fromEntries(items.map(i => [i.name, i.currentPrice !== null ? String(i.currentPrice) : ''])));
    });
  };

  const applyPrices = async () => {
    const prices: Record<string, number> = {};
    for (const [name, val] of Object.entries(priceEdits)) {
      const n = Number(val);
      if (!isNaN(n) && val.trim() !== '') prices[name] = n;
    }
    if (Object.keys(prices).length === 0) return;
    const url = selectedDate ? `/api/admin/fix-prices?date=${selectedDate}` : '/api/admin/fix-prices';
    await adminFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(prices) });
    await loadUnpriced(selectedDate || undefined);
    loadStats();
    alert('적용 완료');
  };

  useEffect(() => { loadMenus(); }, [loadMenus]);
  useEffect(() => { if (tab === 'stats') { loadDates(); loadStats(); } }, [tab, loadStats, loadDates]);

  const addMenu = async () => {
    if (!newName.trim()) return;
    const stockVal = newStock.trim() === '' ? null : Number(newStock);
    await adminFetch('/api/menu', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName.trim(), type: newType, price: Number(newPrice) || 0, stock: stockVal, description: newDescription.trim() }),
    });
    setNewName(''); setNewPrice(''); setNewStock(''); setNewDescription(''); loadMenus();
  };

  const saveStock = async (id: number) => {
    const val = editingStockVal.trim();
    const stock = val === '' || val === '무제한' ? null : Number(val);
    await adminFetch(`/api/menu/${id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stock }),
    });
    setEditingStockId(null);
    loadMenus();
  };

  const deleteMenu = async (id: number) => {
    if (!confirm('삭제하시겠습니까?')) return;
    await adminFetch(`/api/menu/${id}`, { method: 'DELETE' });
    loadMenus();
  };

  const moveMenu = async (id: number, direction: 'up' | 'down') => {
    await adminFetch(`/api/menu/${id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ move: direction }),
    });
    loadMenus();
  };

  // 수령완료를 되돌린다. 음료와 음식이 모두 있으면 둘 다 수령 대기로 돌아간다.
  const undoPickup = async (order: Order) => {
    if (order.cafeStatus === 'picked') await postOrderAction(order, 'cafe-unpickup');
    if (order.foodStatus === 'picked') await postOrderAction(order, 'food-unpickup');
  };

  const cancelOrder = async (order: Order) => {
    if (!confirm(`${order.number}번 주문을 취소하시겠습니까?`)) return;
    await adminFetch(`/api/admin/orders/${order.id}`, { method: 'DELETE' });
    refreshOrders();
  };

  const openOptions = (item: MenuItem) => {
    setOptItem(item);
    setEditGroups(item.optionGroups.map(g => ({
      id: g.id, name: g.name, required: g.required, maxQty: g.maxQty,
      options: g.options.map(o => ({ id: o.id, name: o.name, price: o.price, linkedMenuItemId: o.linkedMenuItemId ?? null })),
    })));
  };

  const saveOptions = async () => {
    if (!optItem) return;
    try {
      const res = await adminFetch(`/api/menu/${optItem.id}/options`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ groups: editGroups }),
      });
      if (!res.ok) {
        const text = await res.text();
        alert(`저장 실패 (${res.status}): ${text}`);
        return;
      }
    } catch (e) {
      alert(`저장 오류: ${String(e)}`);
      return;
    }
    setOptItem(null); loadMenus();
  };

  const addGroup = () => setEditGroups(p => [...p, { name: '', required: true, maxQty: 1, options: [] }]);
  const removeGroup = (gi: number) => setEditGroups(p => p.filter((_, i) => i !== gi));
  const updateGroup = (gi: number, key: keyof EditGroup, val: unknown) =>
    setEditGroups(p => p.map((g, i) => i === gi ? { ...g, [key]: val } : g));

  const addOption = (gi: number) =>
    setEditGroups(p => p.map((g, i) => i === gi ? { ...g, options: [...g.options, { name: '', price: 0 }] } : g));
  const removeOption = (gi: number, oi: number) =>
    setEditGroups(p => p.map((g, i) => i === gi ? { ...g, options: g.options.filter((_, j) => j !== oi) } : g));
  const updateOption = (gi: number, oi: number, key: 'name' | 'price' | 'linkedMenuItemId', val: string | number | null) =>
    setEditGroups(p => p.map((g, i) => i === gi
      ? { ...g, options: g.options.map((o, j) => j === oi ? { ...o, [key]: val } : o) }
      : g));

  const resetOrders = async (date?: string) => {
    const msg = date
      ? `${formatDate(date)} 주문을 초기화하시겠습니까?\n(해당 날짜 데이터가 삭제됩니다)`
      : '전체 주문을 초기화하시겠습니까?\n(모든 데이터가 삭제됩니다)';
    if (!confirm(msg)) return;
    const url = date ? `/api/admin/reset?date=${date}` : '/api/admin/reset';
    await adminFetch(url, { method: 'POST' });
    refreshOrders();
    alert('초기화 완료'); loadDates(); loadStats();
  };

  const cafeMenus = menus.filter(m => m.type === 'cafe');
  const foodMenus = menus.filter(m => m.type === 'food');

  const paymentBadge = (order: Order) => (
    <span className={`inline-block align-middle text-xs px-2 py-0.5 rounded-full font-bold ${order.paymentMethod === 'transfer' ? 'bg-cafe text-white' : 'bg-soft text-ink'}`}>
      {order.paymentMethod === 'transfer' ? '계좌이체' : '현금'}
    </span>
  );

  const statusBadge = (status: string) => {
    if (status === 'preparing') return <span className="text-xs bg-soft text-ink px-2 py-0.5 rounded-full font-bold">준비 중</span>;
    if (status === 'ready')     return <span className="text-xs bg-food-soft text-food-dark px-2 py-0.5 rounded-full font-bold">준비완료</span>;
    return null;
  };

  return (
    <div className="min-h-dvh bg-ground">
      <header className="bg-ink text-white px-6 py-3.5">
        <h1 className="text-2xl font-bold tracking-tight">관리자</h1>
      </header>

      <div className="flex border-b border-line bg-white">
        {(['menu', 'orders', 'stats'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`flex-1 py-4 text-base font-bold transition-colors relative ${tab === t ? 'border-b-4 border-cafe text-ink' : 'text-sub hover:text-ink'}`}>
            {t === 'menu' ? '메뉴 관리' : t === 'orders' ? '주문 현황' : '판매 통계'}
            {t === 'orders' && activeOrders.length > 0 && (
              <span className="absolute top-3 right-4 w-5 h-5 bg-cafe text-white text-xs font-extrabold rounded-full flex items-center justify-center">{activeOrders.length}</span>
            )}
          </button>
        ))}
      </div>

      {/* ── 메뉴 관리 ── */}
      {tab === 'menu' && (
        <div className="p-6 max-w-3xl mx-auto">
          <PaymentSettings />
          <div className="bg-white rounded-2xl p-6 border border-line mb-6">
            <h2 className="text-lg font-bold mb-4 text-ink">메뉴 추가</h2>
            <div className="flex gap-3 flex-wrap">
              <select value={newType} onChange={e => setNewType(e.target.value as 'cafe' | 'food')}
                className="border border-line rounded-xl px-4 py-3 text-base bg-white">
                <option value="cafe">카페</option>
                <option value="food">음식</option>
              </select>
              <input value={newName} onChange={e => setNewName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && addMenu()}
                placeholder="메뉴 이름" className="flex-1 border border-line rounded-xl px-4 py-3 text-base min-w-32" />
              <input value={newPrice} onChange={e => setNewPrice(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && addMenu()}
                placeholder="가격 (원)" type="number" min="0" step="100"
                className="w-28 border border-line rounded-xl px-4 py-3 text-base" />
              <input value={newStock} onChange={e => setNewStock(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && addMenu()}
                placeholder="수량 (빈칸=무제한)" type="number" min="0"
                className="w-36 border border-line rounded-xl px-4 py-3 text-base" />
              <input value={newDescription} onChange={e => setNewDescription(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && addMenu()}
                placeholder="메뉴 설명 (선택, 주문 화면에 보여요)" maxLength={60}
                className="order-last basis-full border border-line rounded-xl px-4 py-3 text-base" />
              <button onClick={addMenu}
                className="bg-cafe text-white px-6 py-3 rounded-xl text-base font-bold hover:bg-cafe-dark">
                추가
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {[{ label: '카페', items: cafeMenus }, { label: '음식', items: foodMenus }].map(({ label, items }) => (
              <div key={label} className="bg-white rounded-2xl p-5 border border-line">
                <h3 className="text-base font-bold mb-3 text-ink">{label}</h3>
                <div className="space-y-2">
                  {items.map((item, idx) => (
                    <div key={item.id} className="py-2 border-b border-line last:border-0">
                      <div className="flex items-center gap-2">
                        <div className="flex flex-col gap-0.5 shrink-0">
                          <button onClick={() => moveMenu(item.id, 'up')} disabled={idx === 0}
                            className="text-sub hover:text-ink disabled:opacity-20 text-xs leading-none px-1">▲</button>
                          <button onClick={() => moveMenu(item.id, 'down')} disabled={idx === items.length - 1}
                            className="text-sub hover:text-ink disabled:opacity-20 text-xs leading-none px-1">▼</button>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            {editingField?.id === item.id && editingField.field === 'name' ? (
                              <input autoFocus value={editingField.val}
                                onChange={e => setEditingField(f => f && { ...f, val: e.target.value })}
                                onKeyDown={e => { if (e.key === 'Enter') saveField(); if (e.key === 'Escape') setEditingField(null); }}
                                onBlur={saveField}
                                className="border border-cafe rounded-lg px-2 py-0.5 text-base font-medium w-36" />
                            ) : (
                              <p className="text-base font-medium truncate cursor-pointer hover:text-cafe-dark"
                                onClick={() => setEditingField({ id: item.id, field: 'name', val: item.name })}>{item.name}</p>
                            )}
                            {item.optionGroups.length > 0 && (
                              <span className="text-xs bg-soft text-ink px-2 py-0.5 rounded-full shrink-0">옵션 {item.optionGroups.length}개</span>
                            )}
                            {item.stock === 0 && (
                              <span className="text-xs bg-ink text-white px-2 py-0.5 rounded-full shrink-0 font-bold">품절</span>
                            )}
                          </div>
                          {editingField?.id === item.id && editingField.field === 'price' ? (
                            <input autoFocus type="number" min="0" step="100" value={editingField.val}
                              onChange={e => setEditingField(f => f && { ...f, val: e.target.value })}
                              onKeyDown={e => { if (e.key === 'Enter') saveField(); if (e.key === 'Escape') setEditingField(null); }}
                              onBlur={saveField}
                              className="border border-cafe rounded-lg px-2 py-0.5 text-sm w-28 mt-0.5" />
                          ) : (
                            <p className="text-sm text-sub cursor-pointer hover:text-cafe-dark"
                              onClick={() => setEditingField({ id: item.id, field: 'price', val: String(item.price) })}>
                              {item.price.toLocaleString('ko-KR')}원
                            </p>
                          )}
                        </div>
                        <button onClick={() => openOptions(item)} className="text-sub hover:text-cafe-dark text-lg px-1.5" title="옵션 편집">⚙</button>
                        <button onClick={() => deleteMenu(item.id)} className="text-sub hover:text-danger text-xl font-bold px-1">×</button>
                      </div>
                      {/* 설명 행 */}
                      {editingField?.id === item.id && editingField.field === 'description' ? (
                        <input autoFocus value={editingField.val} maxLength={60}
                          onChange={e => setEditingField(f => f && { ...f, val: e.target.value })}
                          onKeyDown={e => { if (e.key === 'Enter') saveField(); if (e.key === 'Escape') setEditingField(null); }}
                          onBlur={saveField}
                          placeholder="예: 직접 담근 매실로 만들어요"
                          className="mt-1 w-full border border-cafe rounded-lg px-2 py-1.5 text-sm" />
                      ) : (
                        <button onClick={() => setEditingField({ id: item.id, field: 'description', val: item.description })}
                          className={`mt-1 block w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-soft ${item.description ? 'text-ink' : 'text-sub'}`}>
                          {item.description || '+ 설명 넣기'}
                        </button>
                      )}
                      {/* 재고 행 */}
                      <div className="flex items-center gap-2 mt-1">
                        {editingStockId === item.id ? (
                          <>
                            <input
                              type="number" min="0" value={editingStockVal}
                              onChange={e => setEditingStockVal(e.target.value)}
                              onKeyDown={e => { if (e.key === 'Enter') saveStock(item.id); if (e.key === 'Escape') setEditingStockId(null); }}
                              placeholder="수량 (빈칸=무제한)"
                              autoFocus
                              className="w-36 border border-cafe rounded-lg px-2 py-1 text-sm" />
                            <button onClick={() => saveStock(item.id)} className="text-xs bg-cafe text-white px-2 py-1 rounded-lg font-bold">저장</button>
                            <button onClick={() => setEditingStockId(null)} className="text-xs text-sub px-1">취소</button>
                          </>
                        ) : (
                          <button
                            onClick={() => { setEditingStockId(item.id); setEditingStockVal(item.stock === null ? '' : String(item.stock)); }}
                            className={`text-xs px-2 py-0.5 rounded-full border font-medium ${
                              item.stock === null
                                ? 'border-line text-sub hover:border-cafe hover:text-cafe-dark'
                                : item.stock === 0
                                  ? 'border-danger/40 text-danger hover:bg-danger-soft'
                                  : 'border-food/40 text-food hover:bg-food-soft'
                            }`}>
                            재고 {item.stock === null ? '무제한' : `${item.stock}개`}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  {items.length === 0 && <p className="text-sub text-sm py-2">메뉴 없음</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── 주문 현황 ── */}
      {tab === 'orders' && (
        <div className="p-6 max-w-4xl mx-auto">
          {activeOrders.length === 0 ? (
            <div className="text-center py-16 text-sub text-xl">진행 중인 주문 없음</div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {activeOrders.sort((a, b) => a.id - b.id).map(order => {
                const cafeList = Object.entries(order.cafeItems).filter(([, n]) => n > 0).map(([n, q]) => q > 1 ? `${n}×${q}` : n).join(', ');
                const foodList = Object.entries(order.foodItems).filter(([, n]) => n > 0).map(([n, q]) => q > 1 ? `${n}×${q}` : n).join(', ');
                const optStr = Object.entries(order.itemOptions ?? {}).map(([, opts]) => formatOpts(opts)).filter(Boolean).join(' / ');
                return (
                  <div key={order.id} className="bg-white rounded-2xl p-4 border border-line">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-2xl font-extrabold text-ink">#{order.number} {paymentBadge(order)}</span>
                      <div className="flex gap-2">
                        <button onClick={() => openOrderEdit(order)}
                          className="text-xs bg-white text-ink border border-line px-3 py-1.5 rounded-lg font-bold hover:bg-soft">
                          수정
                        </button>
                        <button onClick={() => cancelOrder(order)}
                          className="text-xs bg-white text-danger border border-danger/30 px-3 py-1.5 rounded-lg font-bold hover:bg-danger-soft">
                          주문 취소
                        </button>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      {cafeList && (
                        <div className="flex items-start gap-2">
                          <span className="text-xs text-cafe font-bold shrink-0 mt-0.5">음료</span>
                          <div>
                            <p className="text-sm text-ink">{cafeList}</p>
                            <div className="mt-0.5">{statusBadge(order.cafeStatus)}</div>
                          </div>
                        </div>
                      )}
                      {foodList && (
                        <div className="flex items-start gap-2">
                          <span className="text-xs text-food font-bold shrink-0 mt-0.5">음식</span>
                          <div>
                            <p className="text-sm text-ink">{foodList}</p>
                            <div className="mt-0.5">{statusBadge(order.foodStatus)}</div>
                          </div>
                        </div>
                      )}
                      {optStr && <p className="text-xs text-sub mt-1">{optStr}</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 완료된 주문 (오늘) */}
          {pickedOrders.length > 0 && (
            <div className="mt-4">
              <button onClick={() => setShowPicked(o => !o)}
                className="w-full flex items-center justify-between px-4 py-3 bg-soft rounded-xl text-sm font-bold text-sub hover:bg-line">
                <span>완료된 주문 ({pickedOrders.length}건) — 잘못 눌렀으면 여기서 되돌리기</span>
                <span>{showPicked ? '▲' : '▼'}</span>
              </button>
              {showPicked && (
                <div className="grid grid-cols-2 gap-3 mt-3">
                  {pickedOrders.sort((a, b) => a.id - b.id).map(order => {
                    const cafeList = Object.entries(order.cafeItems).filter(([, n]) => n > 0).map(([n, q]) => q > 1 ? `${n}×${q}` : n).join(', ');
                    const foodList = Object.entries(order.foodItems).filter(([, n]) => n > 0).map(([n, q]) => q > 1 ? `${n}×${q}` : n).join(', ');
                    const optStr = Object.entries(order.itemOptions ?? {}).map(([, opts]) => formatOpts(opts)).filter(Boolean).join(' / ');
                    return (
                      <div key={order.id} className="bg-white rounded-2xl p-4 border border-line opacity-70">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xl font-extrabold text-sub">#{order.number} <span className="text-xs font-normal text-sub">수령완료</span> {paymentBadge(order)}</span>
                          <div className="flex gap-2">
                            <button onClick={() => undoPickup(order)}
                              className="text-xs bg-white text-ink border border-line px-3 py-1.5 rounded-lg font-bold hover:bg-soft">
                              ↩ 수령 되돌리기
                            </button>
                            <button onClick={() => cancelOrder(order)}
                              className="text-xs bg-white text-danger border border-danger/30 px-3 py-1.5 rounded-lg font-bold hover:bg-danger-soft">
                              통계 제외
                            </button>
                          </div>
                        </div>
                        <div className="space-y-1">
                          {cafeList && <p className="text-sm text-ink">음료 {cafeList}</p>}
                          {foodList && <p className="text-sm text-ink">음식 {foodList}</p>}
                          {optStr && <p className="text-xs text-sub">{optStr}</p>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── 판매 통계 ── */}
      {tab === 'stats' && (
        <div className="p-6 max-w-3xl mx-auto">
          {/* 날짜 선택 */}
          {(() => {
            const today = todayKST();
            const displayLabel = selectedDate
              ? formatDate(selectedDate) + (selectedDate === today ? ' (오늘)' : '')
              : '전체 기간';
            const [cy, cm] = calMonth.split('-').map(Number);
            const firstDow = (new Date(cy, cm - 1, 1).getDay() + 6) % 7;
            const totalDays = new Date(cy, cm, 0).getDate();
            const cells: (string | null)[] = Array(firstDow).fill(null);
            for (let d = 1; d <= totalDays; d++) cells.push(`${calMonth}-${String(d).padStart(2, '0')}`);
            const availSet = new Set([...availableDates, today]); // 오늘은 항상 선택 가능
            const shiftMonth = (delta: number) => {
              const d = new Date(cy, cm - 1 + delta, 1);
              setCalMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
            };
            const pickDate = (date: string) => { setSelectedDate(date); setCalOpen(false); };
            return (
              <div className="bg-white rounded-2xl border border-line mb-4">
                <div className="flex items-center gap-2 p-3">
                  <button onClick={() => setCalOpen(o => !o)}
                    className="flex-1 flex items-center justify-between px-4 py-2.5 border border-line rounded-xl text-sm font-medium hover:border-cafe transition-colors">
                    <span>{displayLabel}</span>
                    <span className="text-sub text-xs">{calOpen ? '▲' : '▼'}</span>
                  </button>
                  <button onClick={() => { setSelectedDate(''); setCalOpen(false); }}
                    className={`px-4 py-2.5 rounded-xl text-sm font-bold transition-colors shrink-0 ${!selectedDate ? 'bg-ink text-white' : 'bg-soft text-sub hover:bg-line'}`}>
                    전체
                  </button>
                </div>
                {calOpen && (
                  <div className="px-3 pb-3 border-t border-line">
                    <div className="flex items-center justify-between py-2">
                      <button onClick={() => shiftMonth(-1)} className="text-sub hover:text-ink text-xl px-2">‹</button>
                      <span className="text-sm font-bold text-ink">{cy}년 {cm}월</span>
                      <button onClick={() => shiftMonth(1)} className="text-sub hover:text-ink text-xl px-2">›</button>
                    </div>
                    <div className="grid grid-cols-7 text-center mb-0.5">
                      {['월','화','수','목','금','토','일'].map(d => (
                        <div key={d} className="text-xs text-sub font-medium py-1">{d}</div>
                      ))}
                    </div>
                    <div className="grid grid-cols-7 gap-0.5">
                      {cells.map((date, i) => {
                        if (!date) return <div key={i} />;
                        const hasData = availSet.has(date);
                        const isSelected = selectedDate === date;
                        const isToday = date === today;
                        return (
                          <button key={date} disabled={!hasData}
                            onClick={() => pickDate(date)}
                            className={[
                              'py-1.5 rounded-lg text-xs font-bold transition-colors',
                              isSelected ? 'bg-cafe text-white' :
                                hasData ? 'bg-cafe-soft text-cafe-dark hover:bg-soft' :
                                'text-sub cursor-default',
                              isToday && !isSelected ? 'ring-1 ring-cafe' : '',
                            ].join(' ')}>
                            {Number(date.split('-')[2])}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
          {stats ? (
            <>
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div className="bg-white rounded-2xl p-6 border border-line text-center">
                  <p className="text-sub text-base">총 주문</p>
                  <p className="text-4xl font-extrabold tracking-tight tabular-nums my-2">{stats.totalOrders}</p>
                  <p className="text-sub">건</p>
                </div>
                <div className="bg-white rounded-2xl p-6 border border-line text-center">
                  <p className="text-sub text-base">총 매출</p>
                  <p className="text-4xl font-extrabold tracking-tight tabular-nums my-2">{(stats.totalRevenue ?? 0).toLocaleString('ko-KR')}</p>
                  <p className="text-sub">원</p>
                  <div className="flex justify-center gap-4 mt-3 pt-3 border-t border-line text-sm text-sub">
                    <span>현금 <b className="text-ink">{stats.paymentRevenue.cash.toLocaleString('ko-KR')}원</b></span>
                    <span>계좌이체 <b className="text-ink">{stats.paymentRevenue.transfer.toLocaleString('ko-KR')}원</b></span>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 mb-4">
                {[{ label: '카페', items: stats.cafeItems }, { label: '음식', items: stats.foodItems }].map(({ label, items }) => {
                  const subtotal = Object.keys(items).reduce((s, name) => s + (stats.itemRevenue[name] ?? 0), 0);
                  return (
                  <div key={label} className="bg-white rounded-2xl border border-line flex flex-col">
                    <div className="p-5 flex-1">
                      <h3 className="text-base font-bold mb-3 text-ink">{label}</h3>
                      {Object.entries(items).length === 0
                        ? <p className="text-sub text-sm">판매 없음</p>
                        : Object.entries(items).sort(([, a], [, b]) => b - a).map(([name, qty]) => (
                            <div key={name} className="flex items-center justify-between py-2 border-b border-line gap-2">
                              <span className="text-sm text-ink truncate">{name}</span>
                              <div className="flex items-center gap-3 shrink-0">
                                <span className="text-sm font-bold">{qty}개</span>
                                {(stats.itemRevenue[name] ?? 0) > 0 && (
                                  <span className="text-sm text-sub">{stats.itemRevenue[name].toLocaleString('ko-KR')}원</span>
                                )}
                              </div>
                            </div>
                          ))
                      }
                    </div>
                    {subtotal > 0 && (
                      <div className="flex justify-between items-center px-5 py-3 border-t border-line bg-ground rounded-b-2xl">
                        <span className="text-sm font-bold text-sub">소계</span>
                        <span className="text-base font-extrabold text-ink">{subtotal.toLocaleString('ko-KR')}원</span>
                      </div>
                    )}
                  </div>
                  );
                })}
              </div>
              {Object.keys(stats.optionItems ?? {}).length > 0 && (
                <div className="bg-white rounded-2xl p-5 border border-line mb-6">
                  <h3 className="text-base font-bold mb-3 text-ink">세트 옵션 집계</h3>
                  <div className="grid grid-cols-2 gap-x-6">
                    {Object.entries(stats.optionItems).sort(([, a], [, b]) => b - a).map(([name, qty]) => (
                      <div key={name} className="flex justify-between py-2 border-b border-line">
                        <span className="text-sm text-ink truncate mr-2">{name}</span>
                        <span className="text-sm font-bold shrink-0">{qty}개</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex gap-3">
                <button onClick={loadStats} className="flex-1 py-4 rounded-2xl border border-line bg-white text-ink text-base font-bold hover:bg-soft">새로고침</button>
                <a href={`/api/admin/export${selectedDate ? `?date=${selectedDate}` : ''}`} download className="flex-1 py-4 rounded-2xl bg-ink text-white text-base font-bold text-center hover:bg-black">CSV 내려받기</a>
                <button onClick={() => resetOrders(selectedDate || undefined)} className="flex-1 py-4 rounded-2xl border border-danger/40 bg-white text-danger text-base font-bold hover:bg-danger-soft">{selectedDate ? '날짜 초기화' : '전체 초기화'}</button>
                <button onClick={() => resetOrders()} className="flex-1 py-4 rounded-2xl bg-danger text-white text-base font-bold hover:opacity-90">전체 초기화</button>
              </div>

              {/* 구형 주문 가격 복구 */}
              <div className="mt-4 bg-white rounded-2xl border border-line">
                <button
                  onClick={() => { setFixPriceOpen(o => !o); if (!fixPriceOpen) { setUnpricedItems(null); loadUnpriced(selectedDate || undefined); } }}
                  className="w-full flex items-center justify-between px-5 py-4 text-sm font-bold text-ink hover:bg-ground rounded-2xl">
                  <span>구형 주문 가격 복구 {selectedDate ? `(${formatDate(selectedDate)})` : '(전체)'}</span>
                  <span className="text-sub text-xs">{fixPriceOpen ? '▲' : '▼'}</span>
                </button>
                {fixPriceOpen && (
                  <div className="px-5 pb-5 border-t border-line">
                    <p className="text-xs text-sub mt-3 mb-3">가격 스냅샷이 없는 구형 주문들입니다. 가격을 입력하고 적용하면 해당 주문의 통계에 반영됩니다.</p>
                    {unpricedItems === null ? (
                      <p className="text-sm text-sub py-4 text-center">불러오는 중...</p>
                    ) : unpricedItems.length === 0 ? (
                      <p className="text-sm text-food font-bold py-4 text-center">✓ 모든 주문에 가격이 기록되어 있습니다.</p>
                    ) : (
                      <>
                        <div className="space-y-2 mb-4">
                          {unpricedItems.map(item => (
                            <div key={item.name} className="flex items-center gap-3">
                              <span className="flex-1 text-sm font-medium text-ink truncate">{item.name}</span>
                              <span className="text-xs text-sub shrink-0">{item.orderCount}건</span>
                              <div className="flex items-center gap-1 shrink-0">
                                <input
                                  type="number" min="0" step="100"
                                  value={priceEdits[item.name] ?? ''}
                                  onChange={e => setPriceEdits(p => ({ ...p, [item.name]: e.target.value }))}
                                  placeholder="가격 입력"
                                  className="w-28 border border-line rounded-lg px-3 py-1.5 text-sm text-right" />
                                <span className="text-xs text-sub">원</span>
                              </div>
                            </div>
                          ))}
                        </div>
                        <button onClick={applyPrices}
                          className="w-full py-3 rounded-xl bg-cafe text-white text-sm font-bold hover:bg-cafe-dark">
                          가격 적용
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="text-center py-16 text-sub">불러오는 중...</div>
          )}
        </div>
      )}

      {/* ── 주문 수정 모달 ── */}
      {editOrderState && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-line flex items-center justify-between shrink-0">
              <h2 className="text-lg font-bold">주문 #{editOrderState.orderNumber} 수정</h2>
              <button onClick={() => setEditOrderState(null)} className="text-sub hover:text-ink text-2xl">×</button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* 음료 */}
              {Object.entries(editOrderState.cafeItems).filter(([, q]) => q > 0).length > 0 && (
                <div>
                  <p className="text-sm font-bold text-cafe mb-2">음료</p>
                  <div className="space-y-2">
                    {Object.entries(editOrderState.cafeItems).filter(([, q]) => q > 0).map(([name, qty]) => (
                      <div key={name} className="flex items-center gap-3 px-3 py-2 bg-ground rounded-xl">
                        <span className="flex-1 text-sm font-medium">{name}</span>
                        <div className="flex items-center gap-2">
                          <button onClick={() => setEditOrderState(s => s && { ...s, cafeItems: { ...s.cafeItems, [name]: Math.max(1, (s.cafeItems[name] ?? qty) - 1) } })}
                            disabled={qty <= 1} className="w-7 h-7 rounded-full bg-line text-lg font-bold flex items-center justify-center disabled:opacity-30">−</button>
                          <span className="w-6 text-center font-extrabold">{qty}</span>
                          <button onClick={() => setEditOrderState(s => s && { ...s, cafeItems: { ...s.cafeItems, [name]: (s.cafeItems[name] ?? qty) + 1 } })}
                            className="w-7 h-7 rounded-full bg-cafe text-white text-lg font-bold flex items-center justify-center">+</button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 음식 */}
              {Object.entries(editOrderState.foodItems).filter(([, q]) => q > 0).length > 0 && (
                <div>
                  <p className="text-sm font-bold text-food mb-2">음식</p>
                  <div className="space-y-3">
                    {Object.entries(editOrderState.foodItems).filter(([, q]) => q > 0).map(([name, qty]) => {
                      const menuItem = findMenuByOrderName(name);
                      const hasOpts = !!editOrderState.itemOptions[name];
                      return (
                        <div key={name} className="border border-line rounded-xl overflow-hidden">
                          <div className="flex items-center gap-3 px-3 py-2 bg-ground">
                            <span className="flex-1 text-sm font-medium">{name}</span>
                            <div className="flex items-center gap-2">
                              <button onClick={() => setEditOrderState(s => s && { ...s, foodItems: { ...s.foodItems, [name]: Math.max(1, (s.foodItems[name] ?? qty) - 1) } })}
                                disabled={qty <= 1} className="w-7 h-7 rounded-full bg-line text-lg font-bold flex items-center justify-center disabled:opacity-30">−</button>
                              <span className="w-6 text-center font-extrabold">{qty}</span>
                              <button onClick={() => setEditOrderState(s => s && { ...s, foodItems: { ...s.foodItems, [name]: (s.foodItems[name] ?? qty) + 1 } })}
                                className="w-7 h-7 rounded-full bg-cafe text-white text-lg font-bold flex items-center justify-center">+</button>
                            </div>
                          </div>
                          {hasOpts && menuItem && (
                            <div className="p-3 space-y-3 border-t border-line">
                              {menuItem.optionGroups.map(group => {
                                const opts = editOrderState.itemOptions[name]?.[group.name] ?? {};
                                const total = Object.values(opts).reduce((s, q) => s + q, 0);
                                return (
                                  <div key={group.id}>
                                    <div className="flex items-center justify-between mb-1.5">
                                      <span className="text-xs font-bold text-ink">{group.name}</span>
                                      <span className={`text-xs font-bold ${total === group.maxQty ? 'text-cafe-dark' : 'text-cafe'}`}>{total}/{group.maxQty}</span>
                                    </div>
                                    <div className="space-y-1.5">
                                      {group.options.map(opt => {
                                        const optQty = opts[opt.name] ?? 0;
                                        return (
                                          <div key={opt.id} className={`flex items-center gap-2 px-3 py-2 rounded-lg border ${optQty > 0 ? 'border-cafe bg-cafe-soft' : 'border-line'}`}>
                                            <span className="flex-1 text-sm">{opt.name}</span>
                                            <div className="flex items-center gap-2">
                                              <button
                                                onClick={() => setEditOrderState(s => {
                                                  if (!s) return s;
                                                  const cur = s.itemOptions[name]?.[group.name] ?? {};
                                                  const curQty = cur[opt.name] ?? 0;
                                                  return { ...s, itemOptions: { ...s.itemOptions, [name]: { ...s.itemOptions[name], [group.name]: { ...cur, [opt.name]: Math.max(0, curQty - 1) } } } };
                                                })}
                                                disabled={optQty === 0}
                                                className="w-7 h-7 rounded-full bg-line text-lg font-bold flex items-center justify-center disabled:opacity-30">−</button>
                                              <span className="w-5 text-center font-extrabold text-sm">{optQty}</span>
                                              <button
                                                onClick={() => setEditOrderState(s => {
                                                  if (!s) return s;
                                                  const cur = s.itemOptions[name]?.[group.name] ?? {};
                                                  const curTotal = Object.values(cur).reduce((a, b) => a + b, 0);
                                                  if (curTotal >= group.maxQty) return s;
                                                  const curQty = cur[opt.name] ?? 0;
                                                  return { ...s, itemOptions: { ...s.itemOptions, [name]: { ...s.itemOptions[name], [group.name]: { ...cur, [opt.name]: curQty + 1 } } } };
                                                })}
                                                disabled={total >= group.maxQty}
                                                className="w-7 h-7 rounded-full bg-cafe text-white text-lg font-bold flex items-center justify-center disabled:opacity-30">+</button>
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-line flex gap-3 shrink-0">
              <button onClick={() => setEditOrderState(null)} className="flex-1 py-3 rounded-xl bg-soft text-ink font-bold hover:bg-line">취소</button>
              <button onClick={saveOrderEdit} className="flex-1 py-3 rounded-xl bg-cafe text-white font-bold hover:bg-cafe-dark">저장</button>
            </div>
          </div>
        </div>
      )}

      {/* ── 옵션 편집 모달 ── */}
      {optItem && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-line flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-lg font-bold">{optItem.name}</h2>
                <p className="text-sm text-sub">옵션 그룹 편집</p>
              </div>
              <button onClick={() => setOptItem(null)} className="text-sub hover:text-ink text-2xl">×</button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {editGroups.map((group, gi) => (
                <div key={gi} className="border border-line rounded-xl overflow-hidden">
                  <div className="bg-ground px-4 py-3 flex items-center gap-3">
                    <input value={group.name} onChange={e => updateGroup(gi, 'name', e.target.value)}
                      placeholder="그룹 이름 (예: 주먹밥 선택)"
                      className="flex-1 min-w-0 text-sm font-medium bg-transparent border-none outline-none" />
                    <label className="flex items-center gap-1 text-xs text-sub shrink-0">
                      선택 수량
                      <input type="number" min="1" max="10" value={group.maxQty}
                        onChange={e => updateGroup(gi, 'maxQty', Math.max(1, Number(e.target.value) || 1))}
                        className="w-12 border border-line rounded px-1 py-0.5 text-center text-xs ml-1" />
                    </label>
                    <label className="flex items-center gap-1.5 text-xs text-sub shrink-0">
                      <input type="checkbox" checked={group.required}
                        onChange={e => updateGroup(gi, 'required', e.target.checked)}
                        className="accent-cafe" />
                      필수
                    </label>
                    <button onClick={() => removeGroup(gi)} className="text-danger hover:text-danger text-base px-1">✕</button>
                  </div>

                  <div className="p-3 space-y-2">
                    {group.options.map((opt, oi) => (
                      <div key={oi} className="flex items-center gap-2">
                        <input value={opt.name} onChange={e => updateOption(gi, oi, 'name', e.target.value)}
                          placeholder="옵션 이름" className="flex-1 min-w-0 border border-line rounded-lg px-3 py-2 text-sm" />
                        <select
                          value={opt.linkedMenuItemId ?? ''}
                          onChange={e => updateOption(gi, oi, 'linkedMenuItemId', e.target.value ? Number(e.target.value) : null)}
                          className="border border-line rounded-lg px-2 py-2 text-xs text-sub max-w-32">
                          <option value="">연동 없음</option>
                          {menus.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                        </select>
                        <button onClick={() => removeOption(gi, oi)} className="text-danger hover:text-danger text-lg leading-none">×</button>
                      </div>
                    ))}
                    <button onClick={() => addOption(gi)}
                      className="w-full py-2 border border-dashed border-line rounded-lg text-sm text-sub hover:text-cafe-dark hover:border-cafe">
                      + 옵션 추가
                    </button>
                  </div>
                </div>
              ))}
              <button onClick={addGroup}
                className="w-full py-3 border-2 border-dashed border-line rounded-xl text-sub hover:text-cafe-dark hover:border-cafe font-medium">
                + 옵션 그룹 추가
              </button>
            </div>

            <div className="px-6 py-4 border-t border-line flex gap-3 shrink-0">
              <button onClick={() => setOptItem(null)} className="flex-1 py-3 rounded-xl bg-soft text-ink font-bold hover:bg-line">취소</button>
              <button onClick={saveOptions} className="flex-1 py-3 rounded-xl bg-cafe text-white font-bold hover:bg-cafe-dark">저장</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
