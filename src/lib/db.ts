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

const SEED_MENU: [name: string, type: 'cafe' | 'food', price: number, sortOrder: number][] = [
  ['아이스티', 'cafe', 2000, 1], ['아이스커피', 'cafe', 2000, 2],
  ['매실차', 'cafe', 2000, 3],   ['생과일바나나주스', 'cafe', 3000, 4],
  ['멸치주먹밥', 'food', 2000, 1], ['참치마요주먹밥', 'food', 2000, 2],
  ['짜장범벅', 'food', 2000, 3],   ['육개장', 'food', 2000, 4],
  ['세트메뉴(주먹밥2+컵라면1)', 'food', 5000, 5],
];
const SEED_SET_OPTIONS: [group: string, maxQty: number, options: string[]][] = [
  ['주먹밥 선택', 2, ['멸치주먹밥', '참치마요주먹밥']],
  ['컵라면 선택', 1, ['짜장컵라면', '육개장컵라면']],
];

// 처음 배포한 뒤에 추가된 열. 이미 만들어진 테이블에도 넣는다.
// day_number: 화면에 보이는 주문 번호(매일 1번부터), request_id: 같은 주문이 다시 전송돼도 한 번만 저장하기 위한 번호
// description: 주문 화면에서 메뉴 이름 아래에 보이는 설명
// 열을 더 추가할 때는 ensureSchema의 첫 확인 조건도 새 열을 보도록 바꿔야 실제로 추가된다.
async function addNewColumns(tx: postgres.TransactionSql): Promise<void> {
  await tx`ALTER TABLE kiosk.orders ADD COLUMN IF NOT EXISTS day_number INTEGER, ADD COLUMN IF NOT EXISTS request_id TEXT`;
  await tx`CREATE UNIQUE INDEX IF NOT EXISTS orders_request_id ON kiosk.orders (request_id)`;
  await tx`ALTER TABLE kiosk.menu_items ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT ''`;
}

// 테이블이 없으면 만들고 기본 메뉴를 넣는다.
async function ensureSchema(sql: postgres.Sql): Promise<void> {
  const [{ ready }] = await sql<{ ready: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM pg_attribute
      WHERE attrelid = to_regclass('kiosk.menu_items') AND attname = 'description' AND NOT attisdropped
    ) AS ready`;
  if (ready) return;

  await sql.begin(async tx => {
    await tx`SELECT pg_advisory_xact_lock(${WRITE_LOCK}::bigint)`;
    const [again] = await tx<{ ready: boolean }[]>`SELECT to_regclass('kiosk.orders') IS NOT NULL AS ready`;
    if (again.ready) return addNewColumns(tx);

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

    let setMenuId = 0;
    for (const [name, type, price, sortOrder] of SEED_MENU) {
      const [row] = await tx<{ id: number }[]>`
        INSERT INTO kiosk.menu_items (name, type, price, sort_order)
        VALUES (${name}, ${type}, ${price}, ${sortOrder}) RETURNING id`;
      setMenuId = row.id; // 마지막 항목이 세트메뉴
    }
    for (const [gi, [name, maxQty, options]] of SEED_SET_OPTIONS.entries()) {
      const [g] = await tx<{ id: number }[]>`
        INSERT INTO kiosk.option_groups (menu_item_id, name, max_qty, sort_order)
        VALUES (${setMenuId}, ${name}, ${maxQty}, ${gi}) RETURNING id`;
      for (const [oi, opt] of options.entries())
        await tx`INSERT INTO kiosk.option_items (group_id, name, sort_order) VALUES (${g.id}, ${opt}, ${oi})`;
    }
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
