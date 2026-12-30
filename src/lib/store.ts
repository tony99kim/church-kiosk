import { getDb, withWriteLock, type Sql } from './db';

export type Status = 'none' | 'preparing' | 'ready' | 'picked';

export interface OptionItem {
  id: number;
  name: string;
  price: number;
  linkedMenuItemId?: number | null;
}

export interface OptionGroup {
  id: number;
  name: string;
  required: boolean;
  maxQty: number;
  options: OptionItem[];
}

export interface MenuItem {
  id: number;
  name: string;
  type: 'cafe' | 'food';
  description: string;  // 주문 화면에서 이름 아래에 보이는 설명 (없으면 빈칸)
  price: number;
  sortOrder: number;
  stock: number | null; // null = 무제한, 0 = 품절
  optionGroups: OptionGroup[];
}

export interface Order {
  id: number;               // 내부 번호 (겹치지 않음)
  number: number;           // 화면에 보이는 주문 번호 (매일 1번부터)
  cafeItems: Record<string, number>;
  foodItems: Record<string, number>;
  cafeStatus: Status;
  foodStatus: Status;
  createdAt: number;
  cafeSlot?: number;        // 카페 준비대 (1-10)
  foodSlot?: number;        // 음식 준비대 (1-10)
  cafePickupSlot?: number;  // 카페 수령대 (1-10)
  foodPickupSlot?: number;  // 음식 수령대 (1-10)
  // itemName → groupName → { optionName: qty }
  itemOptions: Record<string, Record<string, Record<string, number>>>;
  paymentMethod: 'cash' | 'transfer';
}

type Qtys = Record<string, number>;
type ItemOptions = Record<string, Record<string, Record<string, number>>>;

const KST_OFFSET = 9 * 60 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;
const SLOT_COUNT = 10;

type DbRow = {
  id: number; day_number: number; cafe_items: string; food_items: string; item_options: string; item_prices: string;
  cafe_status: Status; food_status: Status; payment_method: 'cash' | 'transfer'; cancelled: boolean;
  created_at: number;
  cafe_slot: number | null; food_slot: number | null; cafe_pickup_slot: number | null; food_pickup_slot: number | null;
};

// ── 공통 도우미 ──────────────────────────────────────────────

function parseJson<T extends object>(text: string): T {
  try { return JSON.parse(text || '{}') ?? {}; } catch { return {} as T; }
}

// "세트메뉴 (2)" → "세트메뉴" (같은 주문에 여러 조합 담을 때 붙는 접미사 제거)
function baseName(name: string): string {
  return name.replace(/ \(\d+\)$/, '');
}

/** 오늘(한국 시간) 0시 */
function todayStart(): number {
  return Math.floor((Date.now() + KST_OFFSET) / DAY) * DAY - KST_OFFSET;
}

const kstDateSql = (db: Sql) =>
  db`to_char(to_timestamp(created_at / 1000.0) AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD')`;

// created_at은 BIGINT라 그대로 읽으면 문자열이 되므로 숫자로 바꿔 읽는다
const orderColumns = (db: Sql) => db`
  id, COALESCE(day_number, id) AS day_number, cafe_items, food_items, item_options, item_prices, cafe_status, food_status, payment_method, cancelled,
  created_at::float8 AS created_at, cafe_slot, food_slot, cafe_pickup_slot, food_pickup_slot`;

async function selectOrders(
  db: Sql,
  { date, includeCancelled = false }: { date?: string; includeCancelled?: boolean } = {}
): Promise<DbRow[]> {
  return db<DbRow[]>`
    SELECT ${orderColumns(db)} FROM kiosk.orders
    WHERE TRUE
      ${includeCancelled ? db`` : db`AND NOT cancelled`}
      ${date ? db`AND ${kstDateSql(db)} = ${date}` : db``}
    ORDER BY id`;
}

async function currentPrices(db: Sql): Promise<Map<string, number>> {
  const rows = await db<{ name: string; price: number }[]>`SELECT name, price FROM kiosk.menu_items`;
  return new Map(rows.map(m => [m.name, m.price]));
}

function toOrder(r: DbRow): Order {
  return {
    id: r.id,
    number: r.day_number,
    cafeItems: parseJson(r.cafe_items),
    foodItems: parseJson(r.food_items),
    cafeStatus: r.cafe_status,
    foodStatus: r.food_status,
    createdAt: r.created_at,
    cafeSlot: r.cafe_slot ?? undefined,
    foodSlot: r.food_slot ?? undefined,
    cafePickupSlot: r.cafe_pickup_slot ?? undefined,
    foodPickupSlot: r.food_pickup_slot ?? undefined,
    itemOptions: parseJson(r.item_options),
    paymentMethod: r.payment_method,
  };
}

// ── 준비대·수령대 배정 ───────────────────────────────────────

const SLOT_RULES = [
  { slot: 'cafeSlot',       status: 'cafeStatus', waiting: ['preparing'] },
  { slot: 'foodSlot',       status: 'foodStatus', waiting: ['preparing'] },
  { slot: 'cafePickupSlot', status: 'cafeStatus', waiting: ['preparing', 'ready'] },
  { slot: 'foodPickupSlot', status: 'foodStatus', waiting: ['preparing', 'ready'] },
] as const;

const isActive = (s: Status) => s === 'preparing' || s === 'ready';

/** 오늘 주문 중 끝난 주문의 자리를 비우고, 빈 자리에 오래 기다린 주문부터 배정한다. */
async function reassignSlots(tx: Sql): Promise<void> {
  const rows = await tx<DbRow[]>`
    SELECT ${orderColumns(tx)} FROM kiosk.orders
    WHERE NOT cancelled AND created_at >= ${todayStart()}::bigint AND (
      cafe_status IN ('preparing', 'ready') OR food_status IN ('preparing', 'ready')
      OR cafe_slot IS NOT NULL OR food_slot IS NOT NULL
      OR cafe_pickup_slot IS NOT NULL OR food_pickup_slot IS NOT NULL)
    ORDER BY created_at, id`;
  const orders = rows.map(toOrder);
  const changed = new Set<Order>();

  for (const { slot, status, waiting } of SLOT_RULES) {
    const used = new Set<number>();
    for (const o of orders) {
      if (!o[slot]) continue;
      if (isActive(o[status])) used.add(o[slot]!);
      else { o[slot] = undefined; changed.add(o); }
    }
    for (const o of orders) {
      if (o[slot] || !(waiting as readonly Status[]).includes(o[status])) continue;
      let n = 1;
      while (used.has(n)) n++;
      if (n > SLOT_COUNT) break;
      used.add(n);
      o[slot] = n;
      changed.add(o);
    }
  }

  for (const o of changed) {
    await tx`
      UPDATE kiosk.orders SET
        cafe_slot = ${o.cafeSlot ?? null}, food_slot = ${o.foodSlot ?? null},
        cafe_pickup_slot = ${o.cafePickupSlot ?? null}, food_pickup_slot = ${o.foodPickupSlot ?? null}
      WHERE id = ${o.id}`;
  }
}

// ── 재고 ─────────────────────────────────────────────────────

/** 옵션 이름 → 재고를 함께 쓰는 메뉴 이름 */
async function linkedMenus(tx: Sql): Promise<Map<string, string>> {
  const rows = await tx<{ option: string; menu: string }[]>`
    SELECT oi.name AS option, mi.name AS menu
    FROM kiosk.option_items oi JOIN kiosk.menu_items mi ON oi.linked_menu_item_id = mi.id
    ORDER BY oi.id DESC`;
  return new Map(rows.map(r => [r.option, r.menu])); // 이름이 겹치면 먼저 만든 옵션이 우선
}

/** 주문 하나가 쓰는 메뉴별 재고 수량 (옵션에 연동된 메뉴 포함) */
function stockUsage(cafeItems: Qtys, foodItems: Qtys, itemOptions: unknown, linked: Map<string, string>): Qtys {
  const usage: Qtys = {};
  for (const [name, qty] of [...Object.entries(cafeItems), ...Object.entries(foodItems)]) {
    if (qty > 0) usage[baseName(name)] = (usage[baseName(name)] ?? 0) + qty;
  }
  for (const [itemName, groupMap] of Object.entries((itemOptions ?? {}) as Record<string, unknown>)) {
    const parentQty = (cafeItems[itemName] ?? 0) + (foodItems[itemName] ?? 0);
    if (parentQty <= 0 || !groupMap || typeof groupMap !== 'object') continue;
    for (const optMap of Object.values(groupMap)) {
      if (!optMap || typeof optMap !== 'object') continue;
      for (const [optName, optQty] of Object.entries(optMap as Qtys)) {
        const menu = linked.get(optName);
        if (menu && optQty > 0) usage[menu] = (usage[menu] ?? 0) + parentQty * optQty;
      }
    }
  }
  return usage;
}

/** 수량이 양수면 재고를 늘리고 음수면 줄인다. 무제한(null) 메뉴는 그대로 둔다. */
async function adjustStock(tx: Sql, delta: Qtys): Promise<void> {
  for (const [name, d] of Object.entries(delta)) {
    if (d !== 0) await tx`UPDATE kiosk.menu_items SET stock = GREATEST(0, stock + ${d}::int) WHERE name = ${name} AND stock IS NOT NULL`;
  }
}

async function restoreStock(tx: Sql, rows: DbRow[]): Promise<void> {
  const linked = await linkedMenus(tx);
  const total: Qtys = {};
  for (const r of rows) {
    const usage = stockUsage(parseJson(r.cafe_items), parseJson(r.food_items), parseJson(r.item_options), linked);
    for (const [name, qty] of Object.entries(usage)) total[name] = (total[name] ?? 0) + qty;
  }
  await adjustStock(tx, total);
}

// ── 주문 ─────────────────────────────────────────────────────

/**
 * 오늘 진행 중인 주문. includeFinishedToday면 수령 완료된 주문도 포함한다.
 * 번호가 매일 1번부터라, 지난 날 끝내지 않은 주문은 번호가 겹치지 않도록 제외한다 (통계에는 남음).
 */
export async function getOrders(includeFinishedToday = false): Promise<Order[]> {
  const db = await getDb();
  const rows = await db<DbRow[]>`
    SELECT ${orderColumns(db)} FROM kiosk.orders
    WHERE NOT cancelled AND created_at >= ${todayStart()}::bigint
      ${includeFinishedToday ? db`` : db`AND (cafe_status IN ('preparing', 'ready') OR food_status IN ('preparing', 'ready'))`}
    ORDER BY id`;
  return rows.map(toOrder);
}

export class SoldOutError extends Error {
  constructor(readonly menu: string, readonly remaining: number) { super(`sold_out:${menu}`); }
}

/** requestId가 같은 주문이 이미 있으면 새로 만들지 않고 그 주문을 돌려준다. */
export async function createOrder(
  cafeItems: Qtys,
  foodItems: Qtys,
  itemOptions: ItemOptions = {},
  paymentMethod: 'cash' | 'transfer' = 'cash',
  requestId: string | null = null
): Promise<Order> {
  return withWriteLock(async tx => {
    if (requestId) {
      // 응답을 못 받고 다시 보낸 주문. 결제 방식은 다시 고른 쪽을 따른다.
      const [saved] = await tx<DbRow[]>`
        UPDATE kiosk.orders SET payment_method = ${paymentMethod} WHERE request_id = ${requestId}
        RETURNING ${orderColumns(tx)}`;
      if (saved) return toOrder(saved);
    }
    const usage = stockUsage(cafeItems, foodItems, itemOptions, await linkedMenus(tx));
    const menus = await tx<{ name: string; price: number; stock: number | null }[]>`
      SELECT name, price, stock FROM kiosk.menu_items ORDER BY id DESC`;
    const byName = new Map(menus.map(m => [m.name, m]));

    for (const [name, qty] of Object.entries(usage)) {
      const stock = byName.get(name)?.stock ?? null;
      if (stock !== null && stock < qty) throw new SoldOutError(name, stock);
    }
    await adjustStock(tx, Object.fromEntries(Object.entries(usage).map(([n, q]) => [n, -q])));

    // 주문 시점 가격 스냅샷 — 이후 메뉴 이름/가격 변경이 기존 통계에 영향 없도록
    const prices = Object.fromEntries(Object.keys(usage).map(n => [n, byName.get(n)?.price ?? 0]));
    const hasCafe = Object.keys(cafeItems).length > 0;
    const hasFood = Object.keys(foodItems).length > 0;
    const [{ id }] = await tx<{ id: number }[]>`
      INSERT INTO kiosk.orders
        (id, cafe_items, food_items, item_options, item_prices, cafe_status, food_status, payment_method, created_at, request_id, day_number)
      SELECT COALESCE(MAX(id), 0) + 1,
        ${JSON.stringify(cafeItems)}, ${JSON.stringify(foodItems)}, ${JSON.stringify(itemOptions)}, ${JSON.stringify(prices)},
        ${hasCafe ? 'preparing' : 'none'}, ${hasFood ? 'preparing' : 'none'}, ${paymentMethod}, ${Date.now()}::bigint, ${requestId},
        COALESCE(MAX(COALESCE(day_number, id)) FILTER (WHERE created_at >= ${todayStart()}::bigint), 0) + 1
      FROM kiosk.orders
      RETURNING id`;
    await reassignSlots(tx);
    const [row] = await tx<DbRow[]>`SELECT ${orderColumns(tx)} FROM kiosk.orders WHERE id = ${id}`;
    return toOrder(row);
  });
}

export const ACTIONS: Record<string, { column: 'cafe_status' | 'food_status'; from: Status; to: Status }> = {
  'cafe-ready':  { column: 'cafe_status', from: 'preparing', to: 'ready' },
  'food-ready':  { column: 'food_status', from: 'preparing', to: 'ready' },
  'cafe-pickup': { column: 'cafe_status', from: 'ready',     to: 'picked' },
  'food-pickup': { column: 'food_status', from: 'ready',     to: 'picked' },
  // 잘못 눌렀을 때 되돌리기
  'cafe-unready':  { column: 'cafe_status', from: 'ready',  to: 'preparing' },
  'food-unready':  { column: 'food_status', from: 'ready',  to: 'preparing' },
  'cafe-unpickup': { column: 'cafe_status', from: 'picked', to: 'ready' },
  'food-unpickup': { column: 'food_status', from: 'picked', to: 'ready' },
};

export async function updateOrder(id: number, action: string): Promise<void> {
  const a = ACTIONS[action];
  if (!a) return;
  await withWriteLock(async tx => {
    const res = await tx`
      UPDATE kiosk.orders SET ${tx(a.column)} = ${a.to}
      WHERE id = ${id} AND NOT cancelled AND ${tx(a.column)} = ${a.from}`;
    if (res.count > 0) await reassignSlots(tx);
  });
}

export async function editOrder(id: number, cafeItems: Qtys, foodItems: Qtys, itemOptions: ItemOptions): Promise<boolean> {
  return withWriteLock(async tx => {
    const [row] = await tx<DbRow[]>`SELECT * FROM kiosk.orders WHERE id = ${id} AND NOT cancelled`;
    if (!row) return false;

    const linked = await linkedMenus(tx);
    const before = stockUsage(parseJson(row.cafe_items), parseJson(row.food_items), parseJson(row.item_options), linked);
    const after = stockUsage(cafeItems, foodItems, itemOptions, linked);
    const delta: Qtys = {};
    for (const n of new Set([...Object.keys(before), ...Object.keys(after)])) delta[n] = (before[n] ?? 0) - (after[n] ?? 0);
    await adjustStock(tx, delta);

    const prices = parseJson<Qtys>(row.item_prices);
    const current = await currentPrices(tx);
    for (const n of [...Object.keys(cafeItems), ...Object.keys(foodItems)].map(baseName)) {
      if (!(n in prices)) prices[n] = current.get(n) ?? 0;
    }
    await tx`
      UPDATE kiosk.orders SET
        cafe_items = ${JSON.stringify(cafeItems)}, food_items = ${JSON.stringify(foodItems)},
        item_options = ${JSON.stringify(itemOptions)}, item_prices = ${JSON.stringify(prices)}
      WHERE id = ${id}`;
    return true;
  });
}

export async function cancelOrder(id: number): Promise<boolean> {
  return withWriteLock(async tx => {
    const rows = await tx<DbRow[]>`
      UPDATE kiosk.orders
      SET cancelled = TRUE, cafe_slot = NULL, food_slot = NULL, cafe_pickup_slot = NULL, food_pickup_slot = NULL
      WHERE id = ${id} AND NOT cancelled RETURNING *`;
    if (rows.length === 0) return false;
    await restoreStock(tx, rows);
    await reassignSlots(tx);
    return true;
  });
}

/** 주문을 삭제하고 재고를 되돌린다. date가 없으면 전체 주문을 삭제한다. */
export async function resetOrders(date?: string): Promise<void> {
  await withWriteLock(async tx => {
    await restoreStock(tx, await selectOrders(tx, { date }));
    await tx`DELETE FROM kiosk.orders WHERE TRUE ${date ? tx`AND ${kstDateSql(tx)} = ${date}` : tx``}`;
    await reassignSlots(tx);
  });
}

// ── 메뉴 ─────────────────────────────────────────────────────

export async function getMenuItems(): Promise<MenuItem[]> {
  const db = await getDb();
  const [items, groups, options] = await Promise.all([
    db<{ id: number; name: string; type: 'cafe' | 'food'; description: string; price: number; sort_order: number; stock: number | null }[]>`
      SELECT * FROM kiosk.menu_items ORDER BY type, sort_order, id`,
    db<{ id: number; menu_item_id: number; name: string; required: boolean; max_qty: number }[]>`
      SELECT * FROM kiosk.option_groups ORDER BY sort_order, id`,
    db<{ id: number; group_id: number; name: string; price: number; linked_menu_item_id: number | null }[]>`
      SELECT * FROM kiosk.option_items ORDER BY sort_order, id`,
  ]);
  return items.map(m => ({
    id: m.id, name: m.name, type: m.type, description: m.description, price: m.price, sortOrder: m.sort_order, stock: m.stock,
    optionGroups: groups.filter(g => g.menu_item_id === m.id).map(g => ({
      id: g.id, name: g.name, required: g.required, maxQty: g.max_qty,
      options: options.filter(o => o.group_id === g.id)
        .map(o => ({ id: o.id, name: o.name, price: o.price, linkedMenuItemId: o.linked_menu_item_id })),
    })),
  }));
}

export async function addMenuItem(name: string, type: 'cafe' | 'food', price: number, stock: number | null = null, description = ''): Promise<MenuItem> {
  return withWriteLock(async tx => {
    const [m] = await tx<{ id: number; sort_order: number }[]>`
      INSERT INTO kiosk.menu_items (name, type, price, stock, description, sort_order)
      SELECT ${name}, ${type}, ${price}::int, ${stock}::int, ${description}, COALESCE(MAX(sort_order), 0) + 1
      FROM kiosk.menu_items WHERE type = ${type}
      RETURNING id, sort_order`;
    return { id: m.id, name, type, description, price, sortOrder: m.sort_order, stock, optionGroups: [] };
  });
}

export async function setMenuStock(id: number, stock: number | null): Promise<void> {
  await withWriteLock(tx => tx`UPDATE kiosk.menu_items SET stock = ${stock}::int WHERE id = ${id}`);
}

export async function saveMenuOptions(
  menuItemId: number,
  groups: Array<{ name: string; required: boolean; maxQty?: number; options: Array<{ name: string; price: number; linkedMenuItemId?: number | null }> }>
): Promise<void> {
  await withWriteLock(async tx => {
    await tx`DELETE FROM kiosk.option_groups WHERE menu_item_id = ${menuItemId}`;
    for (const [gi, g] of groups.entries()) {
      const [{ id }] = await tx<{ id: number }[]>`
        INSERT INTO kiosk.option_groups (menu_item_id, name, required, max_qty, sort_order)
        VALUES (${menuItemId}, ${g.name}, ${g.required}, ${g.maxQty ?? 1}, ${gi}) RETURNING id`;
      for (const [oi, o] of g.options.entries()) {
        await tx`
          INSERT INTO kiosk.option_items (group_id, name, price, sort_order, linked_menu_item_id)
          VALUES (${id}, ${o.name}, ${o.price}, ${oi}, ${o.linkedMenuItemId ?? null})`;
      }
    }
  });
}

/** 가격 기록이 없는 주문에 주어진 가격을 채운다 (이미 기록된 가격은 바꾸지 않음). */
async function fillMissingPrices(tx: Sql, rows: DbRow[], prices: Qtys): Promise<void> {
  for (const r of rows) {
    const existing = parseJson<Qtys>(r.item_prices);
    const names = Object.keys({ ...parseJson<Qtys>(r.cafe_items), ...parseJson<Qtys>(r.food_items) }).map(baseName);
    const missing = names.filter(n => n in prices && !(n in existing));
    if (missing.length === 0) continue;
    for (const n of missing) existing[n] = prices[n];
    await tx`UPDATE kiosk.orders SET item_prices = ${JSON.stringify(existing)} WHERE id = ${r.id}`;
  }
}

export async function updateMenuItem(id: number, data: { name?: string; price?: number; description?: string }): Promise<void> {
  await withWriteLock(async tx => {
    const [item] = await tx<{ name: string; price: number }[]>`SELECT name, price FROM kiosk.menu_items WHERE id = ${id}`;
    if (!item) return;
    if (data.price !== undefined) {
      await fillMissingPrices(tx, await selectOrders(tx, { includeCancelled: true }), { [item.name]: item.price });
      await tx`UPDATE kiosk.menu_items SET price = ${data.price} WHERE id = ${id}`;
    }
    if (data.name !== undefined) await tx`UPDATE kiosk.menu_items SET name = ${data.name} WHERE id = ${id}`;
    if (data.description !== undefined) await tx`UPDATE kiosk.menu_items SET description = ${data.description} WHERE id = ${id}`;
  });
}

export async function moveMenuItem(id: number, direction: 'up' | 'down'): Promise<void> {
  await withWriteLock(async tx => {
    const [item] = await tx<{ type: string; sort_order: number }[]>`SELECT type, sort_order FROM kiosk.menu_items WHERE id = ${id}`;
    if (!item) return;
    const [neighbor] = await tx<{ id: number; sort_order: number }[]>`
      SELECT id, sort_order FROM kiosk.menu_items
      WHERE type = ${item.type} AND ${direction === 'up'
        ? tx`sort_order < ${item.sort_order} ORDER BY sort_order DESC`
        : tx`sort_order > ${item.sort_order} ORDER BY sort_order ASC`}
      LIMIT 1`;
    if (!neighbor) return;
    await tx`UPDATE kiosk.menu_items SET sort_order = ${neighbor.sort_order} WHERE id = ${id}`;
    await tx`UPDATE kiosk.menu_items SET sort_order = ${item.sort_order} WHERE id = ${neighbor.id}`;
  });
}

export async function deleteMenuItem(id: number): Promise<void> {
  await withWriteLock(async tx => {
    const [item] = await tx<{ name: string; price: number }[]>`SELECT name, price FROM kiosk.menu_items WHERE id = ${id}`;
    if (!item) return;
    // 삭제하면 현재 가격을 알 수 없게 되므로, 가격 기록이 없는 주문에 먼저 남긴다
    await fillMissingPrices(tx, await selectOrders(tx, { includeCancelled: true }), { [item.name]: item.price });
    await tx`DELETE FROM kiosk.menu_items WHERE id = ${id}`;
  });
}

// ── 계좌이체 안내 ────────────────────────────────────────────

/** 주문 화면에서 계좌이체를 고르면 보이는 정보. qr은 QR 이미지에서 읽은 내용이다. */
export interface PaymentInfo {
  bank: string;
  accountNumber: string;
  holder: string;
  qr: string;
}

export async function getPaymentInfo(): Promise<PaymentInfo> {
  const db = await getDb();
  const [row] = await db<{ value: string }[]>`SELECT value FROM kiosk.settings WHERE key = 'payment'`;
  return { bank: '', accountNumber: '', holder: '', qr: '', ...parseJson<Partial<PaymentInfo>>(row?.value ?? '') };
}

export async function savePaymentInfo(info: PaymentInfo): Promise<void> {
  const db = await getDb();
  await db`
    INSERT INTO kiosk.settings (key, value) VALUES ('payment', ${JSON.stringify(info)})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
}

// ── 통계 / 내보내기 ──────────────────────────────────────────

export async function getUnpricedItems(date?: string): Promise<{ name: string; currentPrice: number | null; orderCount: number }[]> {
  const db = await getDb();
  const rows = await selectOrders(db, { date });
  const current = await currentPrices(db);
  const count: Qtys = {};
  for (const r of rows) {
    const prices = parseJson<Qtys>(r.item_prices);
    for (const n of Object.keys({ ...parseJson<Qtys>(r.cafe_items), ...parseJson<Qtys>(r.food_items) }).map(baseName)) {
      if (!(n in prices) && !current.has(n)) count[n] = (count[n] ?? 0) + 1;
    }
  }
  return Object.entries(count)
    .map(([name, orderCount]) => ({ name, currentPrice: null, orderCount }))
    .sort((a, b) => b.orderCount - a.orderCount);
}

export async function applyLegacyPrices(prices: Qtys, date?: string): Promise<void> {
  await withWriteLock(async tx => fillMissingPrices(tx, await selectOrders(tx, { date }), prices));
}

export async function getAvailableDates(): Promise<string[]> {
  const db = await getDb();
  const rows = await db<{ d: string }[]>`
    SELECT DISTINCT ${kstDateSql(db)} AS d FROM kiosk.orders WHERE NOT cancelled ORDER BY d DESC`;
  return rows.map(r => r.d);
}

export async function getStats(date?: string) {
  const db = await getDb();
  const rows = await selectOrders(db, { date });
  // 현재 가격은 item_prices 없는 구형 주문의 fallback용
  const fallbackPriceMap = await currentPrices(db);
  const cafeItems: Record<string, number> = {};
  const foodItems: Record<string, number> = {};
  const optionItems: Record<string, number> = {};
  const itemRevenue: Record<string, number> = {};
  const paymentRevenue = { cash: 0, transfer: 0 };
  let totalRevenue = 0;

  for (const row of rows) {
    const revenueBefore = totalRevenue;
    let rowPrices: Record<string, number> = {};
    try { rowPrices = JSON.parse(row.item_prices || '{}'); } catch {}
    const price = (k: string) => k in rowPrices ? rowPrices[k] : (fallbackPriceMap.get(k) ?? 0);

    try {
      for (const [n, q] of Object.entries(JSON.parse(row.cafe_items) as Record<string, number>))
        if (q > 0) { const k = baseName(n); cafeItems[k] = (cafeItems[k] ?? 0) + q; const rev = price(k) * q; totalRevenue += rev; itemRevenue[k] = (itemRevenue[k] ?? 0) + rev; }
    } catch {}
    try {
      for (const [n, q] of Object.entries(JSON.parse(row.food_items) as Record<string, number>))
        if (q > 0) { const k = baseName(n); foodItems[k] = (foodItems[k] ?? 0) + q; const rev = price(k) * q; totalRevenue += rev; itemRevenue[k] = (itemRevenue[k] ?? 0) + rev; }
    } catch {}
    paymentRevenue[row.payment_method] += totalRevenue - revenueBefore;
    let perRowCafe: Record<string, number> = {};
    let perRowFood: Record<string, number> = {};
    try { perRowCafe = JSON.parse(row.cafe_items); } catch {}
    try { perRowFood = JSON.parse(row.food_items); } catch {}
    try {
      const opts = JSON.parse(row.item_options || '{}') as Record<string, unknown>;
      for (const [itemName, groupMap] of Object.entries(opts)) {
        if (!groupMap || typeof groupMap !== 'object' || Array.isArray(groupMap)) continue;
        const parentQty = Math.max(1, (perRowCafe[itemName] ?? 0) + (perRowFood[itemName] ?? 0));
        for (const [, optMap] of Object.entries(groupMap as Record<string, unknown>)) {
          if (typeof optMap === 'string') {
            optionItems[optMap] = (optionItems[optMap] ?? 0) + parentQty;
          } else if (optMap && typeof optMap === 'object' && !Array.isArray(optMap)) {
            for (const [optName, qty] of Object.entries(optMap as Record<string, number>))
              if (qty > 0) { const k = `${baseName(itemName)} ${optName}`; optionItems[k] = (optionItems[k] ?? 0) + qty * parentQty; }
          }
        }
      }
    } catch {}
  }
  return { totalOrders: rows.length, cafeItems, foodItems, optionItems, totalRevenue, paymentRevenue, itemRevenue };
}

export async function getItemSummary(date?: string): Promise<{ name: string; qty: number; subtotal: number; isOption: boolean }[]> {
  const db = await getDb();
  const rows = await selectOrders(db, { date });
  // 현재 가격은 item_prices 없는 구형 주문의 fallback용
  const fallback = await currentPrices(db);
  const direct: Record<string, number> = {};
  const directRev: Record<string, number> = {};
  const options: Record<string, number> = {};

  for (const row of rows) {
    let cafe: Record<string, number> = {};
    let food: Record<string, number> = {};
    let opts: Record<string, unknown> = {};
    let prices: Record<string, number> = {};
    try { cafe = JSON.parse(row.cafe_items); } catch {}
    try { food = JSON.parse(row.food_items); } catch {}
    try { opts = JSON.parse(row.item_options || '{}'); } catch {}
    try { prices = JSON.parse(row.item_prices || '{}'); } catch {}
    const price = (k: string) => k in prices ? prices[k] : (fallback.get(k) ?? 0);

    for (const [n, q] of Object.entries(cafe)) if (q > 0) { const k = baseName(n); direct[k] = (direct[k] ?? 0) + q; directRev[k] = (directRev[k] ?? 0) + price(k) * q; }
    for (const [n, q] of Object.entries(food)) if (q > 0) { const k = baseName(n); direct[k] = (direct[k] ?? 0) + q; directRev[k] = (directRev[k] ?? 0) + price(k) * q; }

    for (const [itemName, groupMap] of Object.entries(opts)) {
      if (!groupMap || typeof groupMap !== 'object' || Array.isArray(groupMap)) continue;
      const parentQty = Math.max(1, (cafe[itemName] ?? 0) + (food[itemName] ?? 0));
      for (const [, optMap] of Object.entries(groupMap as Record<string, unknown>)) {
        if (typeof optMap === 'string') {
          options[optMap] = (options[optMap] ?? 0) + parentQty;
        } else if (optMap && typeof optMap === 'object' && !Array.isArray(optMap)) {
          for (const [optName, qty] of Object.entries(optMap as Record<string, number>))
            if (qty > 0) { const k = `${baseName(itemName)} ${optName}`; options[k] = (options[k] ?? 0) + qty * parentQty; }
        }
      }
    }
  }

  return [
    ...Object.entries(direct).map(([name, qty]) => ({ name, qty, subtotal: directRev[name] ?? 0, isOption: false })),
    ...Object.entries(options).map(([name, qty]) => ({ name, qty, subtotal: 0, isOption: true })),
  ];
}

export async function getOrdersForExport(date?: string) {
  const db = await getDb();
  const fallbackPriceMap = await currentPrices(db);
  const rows = await selectOrders(db, { date, includeCancelled: true });

  return rows.map(r => {
    const d = new Date(r.created_at + KST_OFFSET); // 서버 시간대와 무관하게 한국 시간으로 표시
    const dateStr = `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;

    const payment = r.payment_method === 'transfer' ? '계좌이체' : '현금';
    if (r.cancelled) return { number: r.day_number, date: dateStr, items: '취소', options: '', total: 0, payment };

    let cafeItems: Record<string, number> = {};
    let foodItems: Record<string, number> = {};
    try { cafeItems = JSON.parse(r.cafe_items); } catch {}
    try { foodItems = JSON.parse(r.food_items); } catch {}
    let rawOpts: Record<string, unknown> = {};
    try { rawOpts = JSON.parse(r.item_options || '{}'); } catch { /* empty */ }
    let rowPrices: Record<string, number> = {};
    try { rowPrices = JSON.parse(r.item_prices || '{}'); } catch {}
    const price = (k: string) => k in rowPrices ? rowPrices[k] : (fallbackPriceMap.get(k) ?? 0);

    let total = 0;
    for (const [n, q] of Object.entries(cafeItems)) if (q > 0) total += price(baseName(n)) * q;
    for (const [n, q] of Object.entries(foodItems)) if (q > 0) total += price(baseName(n)) * q;

    // baseName으로 (2)/(3) suffix 항목을 합산해서 표시
    const mergedItems: Record<string, number> = {};
    for (const [n, q] of [...Object.entries(cafeItems), ...Object.entries(foodItems)])
      if (q > 0) { const k = baseName(n); mergedItems[k] = (mergedItems[k] ?? 0) + q; }
    const itemsList = Object.entries(mergedItems).map(([n, q]) => q > 1 ? `${n}×${q}` : n).join(', ');

    const optionsStr = Object.entries(rawOpts)
      .filter(([, v]) => v && typeof v === 'object' && !Array.isArray(v))
      .map(([, v]) => Object.entries(v as Record<string, unknown>).map(([gk, gv]) => {
        if (typeof gv === 'string') return `${gk}:${gv}`;
        if (gv && typeof gv === 'object' && !Array.isArray(gv)) {
          const parts = Object.entries(gv as Record<string, number>).filter(([, q]) => q > 0).map(([n, q]) => q > 1 ? `${n}×${q}` : n).join('+');
          return parts ? `${gk}:${parts}` : null;
        }
        return null;
      }).filter(Boolean).join(', '))
      .join('; ');

    return { number: r.day_number, date: dateStr, items: itemsList, options: optionsStr, total, payment };
  });
}
