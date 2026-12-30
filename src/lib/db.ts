import postgres from 'postgres';

export type Sql = postgres.Sql | postgres.TransactionSql;

// 메뉴·주문을 바꾸는 작업을 한 줄로 세우는 잠금 번호 (여러 태블릿 동시 주문 대비)
const WRITE_LOCK = 746101;

declare global {
  // eslint-disable-next-line no-var
  var _kioskSql: postgres.Sql | undefined;
  // eslint-disable-next-line no-var
  var _kioskReady: Promise<void> | undefined;
}

function connect(): postgres.Sql {
  // POSTGRES_URL은 Vercel의 Neon 연동이 자동으로 넣어주는 값
  const raw = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!raw) throw new Error('DATABASE_URL(또는 POSTGRES_URL) 환경 변수가 없습니다');
  // 쿼리 파라미터는 서버 설정으로 전달되어 연결이 거부될 수 있으므로 제거 (예: ?channel_binding=...)
  const url = new URL(raw);
  url.search = '';
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  return postgres(url.toString(), {
    ssl: local ? false : 'require',
    prepare: false, // 트랜잭션 단위 커넥션 풀러용
    max: 3,
    idle_timeout: 20,
    connect_timeout: 10,
    onnotice: () => {},
  });
}

type MenuSeed = { name: string; type: 'cafe' | 'food'; price: number; description: string; options?: string[] };

const MENU: MenuSeed[] = [
  { name: '달콤한 초코', type: 'cafe', price: 2000, description: 'ICE / HOT', options: ['ICE', 'HOT'] },
  { name: '향긋한 커피', type: 'cafe', price: 2000, description: 'ICE / HOT', options: ['ICE', 'HOT'] },
  { name: '시원한 아이스티', type: 'cafe', price: 2000, description: 'ICE' },
  { name: '어묵 & 물떡 세트', type: 'food', price: 4000, description: '어묵 2개 + 물떡 1개' },
];
// MENU를 바꾸고 이 값을 올리면, 이미 쓰던 데이터베이스의 메뉴도 첫 접속 때 한 번 새 메뉴로 바뀐다.
const MENU_VERSION = '2';

async function insertMenu(tx: postgres.TransactionSql): Promise<void> {
  for (const [i, m] of MENU.entries()) {
    const [{ id }] = await tx<{ id: number }[]>`
      INSERT INTO kiosk.menu_items (name, type, price, description, sort_order)
      VALUES (${m.name}, ${m.type}, ${m.price}, ${m.description}, ${i + 1}) RETURNING id`;
    if (!m.options) continue;
    const [group] = await tx<{ id: number }[]>`
      INSERT INTO kiosk.option_groups (menu_item_id, name) VALUES (${id}, ${m.options.join(' / ')}) RETURNING id`;
    for (const [oi, name] of m.options.entries())
      await tx`INSERT INTO kiosk.option_items (group_id, name, sort_order) VALUES (${group.id}, ${name}, ${oi})`;
  }
  await tx`
    INSERT INTO kiosk.settings (key, value) VALUES ('menu_version', ${MENU_VERSION})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
}

async function isCurrent(sql: Sql): Promise<boolean> {
  const [{ exists }] = await sql<{ exists: boolean }[]>`SELECT to_regclass('kiosk.settings') IS NOT NULL AS exists`;
  if (!exists) return false;
  const [row] = await sql<{ value: string }[]>`SELECT value FROM kiosk.settings WHERE key = 'menu_version'`;
  return Number(row?.value ?? 0) >= Number(MENU_VERSION);
}

/**
 * 이미 쓰던 데이터베이스의 메뉴를 MENU로 바꾼다. 같은 MENU_VERSION에서는 다시 실행되지 않으므로
 * 이후 관리자에서 바꾼 메뉴는 그대로 남는다. 지운 메뉴는 settings의 menu_backup_…에 보관한다.
 * 주문에는 이름과 가격이 따로 저장되어 있어 통계는 바뀌지 않는다.
 */
async function replaceMenu(tx: postgres.TransactionSql): Promise<void> {
  await tx`CREATE TABLE IF NOT EXISTS kiosk.settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`;
  await tx`
    INSERT INTO kiosk.settings (key, value)
    SELECT ${`menu_backup_before_${MENU_VERSION}`}, json_build_object(
      'menu_items',    (SELECT json_agg(m ORDER BY m.id) FROM kiosk.menu_items m),
      'option_groups', (SELECT json_agg(g ORDER BY g.id) FROM kiosk.option_groups g),
      'option_items',  (SELECT json_agg(o ORDER BY o.id) FROM kiosk.option_items o))::text`;
  await tx`DELETE FROM kiosk.menu_items`;
  await insertMenu(tx);
}

// 처음 배포한 뒤에 추가된 열. 이미 만들어진 테이블에도 넣는다.
// day_number: 화면에 보이는 주문 번호(매일 1번부터), request_id: 같은 주문이 다시 전송돼도 한 번만 저장하기 위한 번호
// description: 주문 화면에서 메뉴 이름 아래에 보이는 설명
// 열을 더 추가할 때는 isCurrent의 확인 조건도 새 열을 보도록 바꿔야 실제로 추가된다.
async function addNewColumns(tx: postgres.TransactionSql): Promise<void> {
  await tx`ALTER TABLE kiosk.orders ADD COLUMN IF NOT EXISTS day_number INTEGER, ADD COLUMN IF NOT EXISTS request_id TEXT`;
  await tx`CREATE UNIQUE INDEX IF NOT EXISTS orders_request_id ON kiosk.orders (request_id)`;
  await tx`ALTER TABLE kiosk.menu_items ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT ''`;
}

// 테이블이 없으면 만들고 기본 메뉴를 넣는다.
async function ensureSchema(sql: postgres.Sql): Promise<void> {
  if (await isCurrent(sql)) return;

  await sql.begin(async tx => {
    await tx`SELECT pg_advisory_xact_lock(${WRITE_LOCK}::bigint)`;
    if (await isCurrent(tx)) return; // 기다리는 동안 다른 서버가 끝냈음
    const [again] = await tx<{ ready: boolean }[]>`SELECT to_regclass('kiosk.orders') IS NOT NULL AS ready`;
    if (again.ready) {
      await addNewColumns(tx);
      return replaceMenu(tx);
    }

    await tx`CREATE SCHEMA IF NOT EXISTS kiosk`;
    await tx`
      CREATE TABLE kiosk.menu_items (
        id         INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        name       TEXT    NOT NULL,
        type       TEXT    NOT NULL CHECK (type IN ('cafe', 'food')),
        price      INTEGER NOT NULL DEFAULT 0,
        sort_order INTEGER NOT NULL DEFAULT 0,
        stock      INTEGER,
        description TEXT   NOT NULL DEFAULT ''
      )`;
    await tx`
      CREATE TABLE kiosk.option_groups (
        id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        menu_item_id INTEGER NOT NULL REFERENCES kiosk.menu_items(id) ON DELETE CASCADE,
        name         TEXT    NOT NULL,
        required     BOOLEAN NOT NULL DEFAULT TRUE,
        max_qty      INTEGER NOT NULL DEFAULT 1,
        sort_order   INTEGER NOT NULL DEFAULT 0
      )`;
    await tx`
      CREATE TABLE kiosk.option_items (
        id                  INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        group_id            INTEGER NOT NULL REFERENCES kiosk.option_groups(id) ON DELETE CASCADE,
        name                TEXT    NOT NULL,
        price               INTEGER NOT NULL DEFAULT 0,
        sort_order          INTEGER NOT NULL DEFAULT 0,
        linked_menu_item_id INTEGER
      )`;
    // 품목 순서를 유지하려고 JSON을 jsonb 대신 text로 저장
    await tx`
      CREATE TABLE kiosk.orders (
        id               INTEGER PRIMARY KEY,
        cafe_items       TEXT    NOT NULL,
        food_items       TEXT    NOT NULL,
        item_options     TEXT    NOT NULL DEFAULT '{}',
        item_prices      TEXT    NOT NULL DEFAULT '{}',
        cafe_status      TEXT    NOT NULL,
        food_status      TEXT    NOT NULL,
        payment_method   TEXT    NOT NULL DEFAULT 'cash',
        cancelled        BOOLEAN NOT NULL DEFAULT FALSE,
        created_at       BIGINT  NOT NULL,
        cafe_slot        INTEGER,
        food_slot        INTEGER,
        cafe_pickup_slot INTEGER,
        food_pickup_slot INTEGER
      )`;
    await addNewColumns(tx);

    await tx`CREATE TABLE kiosk.settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`;
    await insertMenu(tx);
  });
}

export async function getDb(): Promise<postgres.Sql> {
  const sql = (globalThis._kioskSql ??= connect());
  globalThis._kioskReady ??= ensureSchema(sql);
  try {
    await globalThis._kioskReady;
  } catch (e) {
    globalThis._kioskReady = undefined; // 다음 요청에서 다시 시도
    throw e;
  }
  return sql;
}

/** 쓰기 작업을 한 번에 하나씩, 전부 성공하거나 전부 취소되도록 실행한다. */
export async function withWriteLock<T>(fn: (tx: postgres.TransactionSql) => Promise<T>): Promise<T> {
  const sql = await getDb();
  return await sql.begin(async tx => {
    await tx`SELECT pg_advisory_xact_lock(${WRITE_LOCK}::bigint)`;
    return fn(tx);
  }) as T;
}
