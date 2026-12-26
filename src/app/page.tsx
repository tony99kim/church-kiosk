import Link from 'next/link';
import { isWinter } from '@/lib/look';
import MenuArt from './MenuArt';
import WinterScene from './WinterScene';

const STATIONS = [
  { name: '카페', art: '아이스커피', type: 'cafe', tile: 'bg-cafe-soft', button: 'bg-cafe active:bg-cafe-dark', prep: '/cafe', pickup: '/cafe-pickup', make: '음료 만들기', hand: '음료 건네기' },
  { name: '음식', art: '멸치주먹밥', type: 'food', tile: 'bg-food-soft', button: 'bg-food active:bg-food-dark', prep: '/food', pickup: '/food-pickup', make: '음식 만들기', hand: '음식 건네기' },
] as const;

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col justify-center gap-4 p-5 sm:p-8">
      <h1 className="mb-2 text-3xl font-bold tracking-tight">교회 키오스크</h1>
      <nav className="grid gap-4 md:grid-cols-2">
        <Link href="/kiosk" className="relative flex min-h-56 flex-col justify-end overflow-hidden rounded-3xl bg-accent p-6 text-white active:bg-accent-dark md:row-span-2">
          {isWinter && <WinterScene className="absolute inset-0 h-full w-full" />}
          {!isWinter && <MenuArt name="세트" type="food" className="absolute -top-2 -right-4 w-3/5 md:top-6 md:right-0 md:w-4/5" />}
          <span className={`relative text-4xl font-bold tracking-tight ${isWinter ? 'mb-auto' : ''}`}>주문</span>
          <span className={`relative mt-1 text-lg ${isWinter ? 'font-semibold text-ink' : ''}`}>손님이 메뉴를 고르는 화면</span>
        </Link>
        {STATIONS.map(s => (
          <section key={s.name} className={`rounded-3xl p-5 ${s.tile}`}>
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold">{s.name}</h2>
              <MenuArt name={s.art} type={s.type} className="-my-2 h-20" />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              {[['준비대', s.prep, s.make], ['수령대', s.pickup, s.hand]].map(([name, href, note]) => (
                <Link key={href} href={href} className={`rounded-2xl px-4 py-4 text-white ${s.button}`}>
                  <span className="block text-xl font-bold"><span className="sr-only">{s.name} </span>{name}</span>
                  <span className="block text-sm">{note}</span>
                </Link>
              ))}
            </div>
          </section>
        ))}
        <Link href="/display" className="rounded-3xl bg-ink p-5 text-white active:bg-black">
          <span className="block text-xl font-bold">현황판</span>
          <span className="block text-sm text-white/80">손님에게 번호를 보여주는 화면</span>
        </Link>
        <Link href="/admin" className="rounded-3xl border border-line bg-white p-5 active:bg-soft">
          <span className="block text-xl font-bold">관리자</span>
          <span className="block text-sm text-sub">메뉴, 주문 취소, 판매 통계</span>
        </Link>
      </nav>
    </main>
  );
}
