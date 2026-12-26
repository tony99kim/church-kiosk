import Link from 'next/link';

const SCREENS = [
  { href: '/kiosk', icon: '🛒', name: '주문', note: '손님이 메뉴를 고르는 화면', color: 'bg-blue-600 active:bg-blue-700' },
  { href: '/display', icon: '📺', name: '현황판', note: '손님에게 번호를 보여주는 화면', color: 'bg-gray-800 active:bg-gray-900' },
  { href: '/cafe', icon: '☕', name: '카페 준비대', note: '음료 만들기', color: 'bg-amber-600 active:bg-amber-700' },
  { href: '/cafe-pickup', icon: '☕', name: '카페 수령대', note: '음료 건네기', color: 'bg-amber-600 active:bg-amber-700' },
  { href: '/food', icon: '🍱', name: '음식 준비대', note: '음식 만들기', color: 'bg-green-700 active:bg-green-800' },
  { href: '/food-pickup', icon: '🍱', name: '음식 수령대', note: '음식 건네기', color: 'bg-green-700 active:bg-green-800' },
  { href: '/admin', icon: '⚙️', name: '관리자', note: '메뉴, 주문 취소, 판매 통계', color: 'bg-slate-600 active:bg-slate-700 col-span-2' },
];

export default function Home() {
  return (
    <main className="min-h-dvh bg-slate-50 flex flex-col items-center justify-center p-5">
      <h1 className="text-3xl font-black text-slate-800 mb-6">교회 키오스크</h1>
      <nav className="grid grid-cols-2 gap-4 w-full max-w-2xl">
        {SCREENS.map(s => (
          <Link key={s.href} href={s.href} className={`rounded-2xl px-3 py-6 text-center break-keep text-white shadow-md ${s.color}`}>
            <span className="block text-xl sm:text-2xl font-black">{s.icon} {s.name}</span>
            <span className="block text-sm mt-1">{s.note}</span>
          </Link>
        ))}
      </nav>
    </main>
  );
}
