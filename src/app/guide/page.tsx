import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';

export const metadata: Metadata = { title: '사용 설명서' };

const FLOW = [
  { name: '주문', note: '손님이 메뉴를 골라요' },
  { name: '준비대', note: '만들고 준비완료를 눌러요' },
  { name: '현황판', note: '번호가 가져가세요로 옮겨가요' },
  { name: '수령대', note: '건네고 수령완료를 눌러요' },
];

const ROLES = [
  { id: 'order', name: '주문 안내', note: '손님 옆에서 돕기', color: 'bg-accent' },
  { id: 'prep', name: '준비대', note: '음료와 음식 만들기', color: 'bg-cafe' },
  { id: 'pickup', name: '수령대', note: '번호 부르고 건네기', color: 'bg-food' },
  { id: 'help', name: '문제가 생겼을 때', note: '잘못 눌렀을 때, 품절, 취소', color: 'bg-ink' },
];

/** 실제 화면의 버튼과 같은 모양으로 보여주는 이름표 */
function Key({ children, className = 'border border-line bg-white text-ink' }: { children: ReactNode; className?: string }) {
  return <span className={`mx-0.5 inline-block rounded-lg px-2.5 py-0.5 font-bold whitespace-nowrap ${className}`}>{children}</span>;
}

function Steps({ color, items }: { color: string; items: ReactNode[] }) {
  return (
    <ol className="mt-5 space-y-4">
      {items.map((item, i) => (
        <li key={i} className="flex gap-4">
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-lg font-bold text-white ${color}`}>{i + 1}</span>
          <div className="min-w-0 flex-1 pt-0.5 text-lg leading-relaxed">{item}</div>
        </li>
      ))}
    </ol>
  );
}

function Section({ id, title, note, links = [], children }: { id: string; title: string; note: string; links?: [name: string, href: string, color: string][]; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-4 rounded-3xl border border-line bg-white p-5 sm:p-7">
      <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
      <p className="mt-1 text-base text-sub">{note}</p>
      {children}
      {links.length > 0 && (
        <div className="mt-6 flex flex-wrap gap-3">
          {links.map(([name, href, color]) => <Link key={href} href={href} className={`rounded-xl px-5 py-3 text-base font-bold text-white active:opacity-85 ${color}`}>{name} 열기</Link>)}
        </div>
      )}
    </section>
  );
}

function Tip({ children }: { children: ReactNode }) {
  return <p className="mt-5 rounded-2xl bg-soft px-4 py-3 text-base leading-relaxed">{children}</p>;
}

const HELP: [question: string, answer: ReactNode][] = [
  ['준비완료를 잘못 눌렀어요', <>준비대에서 그 번호 칸의 <Key>↩ 되돌리기</Key>를 누르세요.</>],
  ['수령완료를 잘못 눌렀어요', <>1분 안이면 수령대 화면 맨 아래의 <Key>↩ 되돌리기</Key>를 누르세요. 1분이 지났으면 관리자 화면의 주문 현황에서 <b>완료된 주문</b>을 열고 <Key>↩ 수령 되돌리기</Key>를 누르세요. 음료와 음식을 같이 주문한 번호는 둘 다 되돌아옵니다. 완료된 주문에 그 번호가 없으면 화면은 그대로 두고, 손님이 오면 건네기만 하면 됩니다.</>],
  ['재료가 다 떨어졌어요', <>관리자 화면의 메뉴 관리에서 그 메뉴의 <Key>재고 무제한</Key>을 누르고 <b>0</b>을 적은 뒤 <Key className="bg-cafe text-white">저장</Key>을 누르세요. 주문 화면에 품절로 나옵니다. 다시 팔 때는 <Key>재고 0개</Key>를 누르고 숫자를 지운 뒤 저장하세요.</>],
  ['주문을 취소하거나 바꾸고 싶대요', <>관리자 화면의 주문 현황에서 번호를 찾아 <Key className="border border-danger/30 bg-white text-danger">주문 취소</Key>나 <Key>수정</Key>을 누르세요. 받은 돈은 직접 돌려줘야 합니다.</>],
  ['빨간 띠로 인터넷 연결이 끊겼다고 나와요', <>와이파이를 확인하세요. 다시 연결되면 띠가 저절로 사라지고 밀린 주문이 나타납니다.</>],
  ['화면이 이상하거나 멈춘 것 같아요', <>새로고침을 한 번 하세요. 접수된 주문은 지워지지 않습니다. 주문 화면은 담던 메뉴만 비워집니다.</>],
];

export default function GuidePage() {
  return (
    <main className="mx-auto max-w-3xl space-y-5 p-5 pb-12 sm:p-8">
      <Link href="/" className="inline-block rounded-xl border border-line bg-white px-4 py-2.5 text-base font-semibold active:bg-soft">← 메인으로</Link>
      <header>
        <h1 className="text-3xl font-bold tracking-tight">사용 설명서</h1>
        <p className="mt-2 text-lg text-sub">내가 맡은 일만 읽어도 됩니다. 아래에서 골라 누르세요.</p>
      </header>

      <nav aria-label="맡은 일" className="grid grid-cols-2 gap-3">
        {ROLES.map(r => (
          <a key={r.id} href={`#${r.id}`} className={`rounded-2xl px-4 py-4 text-white active:opacity-85 ${r.color}`}>
            <span className="block text-xl font-bold">{r.name}</span>
            <span className="block text-sm">{r.note}</span>
          </a>
        ))}
      </nav>

      <section className="rounded-3xl bg-dusk p-5 text-white sm:p-7">
        <h2 className="text-2xl font-bold tracking-tight">주문은 이렇게 흘러가요</h2>
        <ol className="mt-4 grid gap-3 sm:grid-cols-4">
          {FLOW.map((f, i) => (
            <li key={f.name} className="rounded-2xl bg-white/12 p-4">
              <span className="block text-lg font-bold">{i + 1}. {f.name}</span>
              <span className="mt-1 block text-base leading-snug">{f.note}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-base leading-relaxed">버튼을 누르면 다른 화면도 몇 초 안에 저절로 바뀝니다. 현황판은 손님이 보이는 곳에 켜 두기만 하면 됩니다. 새 주문이 와도 소리는 나지 않으니 화면을 자주 봐 주세요.</p>
      </section>

      <Section id="order" title="주문 안내" note="손님이 직접 누르고, 옆에서 도와주면 됩니다" links={[['주문 화면', '/kiosk', 'bg-accent']]}>
        <Steps color="bg-accent" items={[
          <>메뉴를 누르고 수량을 정한 뒤 <Key className="bg-accent text-white">담기</Key>를 눌러요. ICE와 HOT이 나오면 하나를 먼저 골라야 담겨요.</>,
          <>다 골랐으면 <Key className="bg-accent text-white">주문하기</Key>를 눌러요.</>,
          <><Key className="bg-soft text-ink">현금결제</Key>나 <Key className="bg-soft text-ink">계좌이체</Key>를 골라요. 계좌이체는 돈을 보낸 뒤 <Key className="bg-accent text-white">보냈어요, 주문하기</Key>까지 눌러야 접수돼요.</>,
          <>화면에 크게 나온 <b>주문 번호</b>를 기억하라고 알려 주세요. 10초 뒤 다음 손님 화면으로 돌아가요.</>,
        ]} />
        <Tip>키오스크는 돈이 들어왔는지 모릅니다. 현금을 받았는지, 이체가 됐는지는 사람이 직접 확인해 주세요.</Tip>
      </Section>

      <Section id="prep" title="준비대" note="카페 준비대는 음료만, 음식 준비대는 음식만 나옵니다" links={[['카페 준비대', '/cafe', 'bg-cafe'], ['음식 준비대', '/food', 'bg-food']]}>
        <Steps color="bg-cafe" items={[
          <>번호가 작은 주문부터 만들어요. 메뉴 이름 아래의 <b>ICE, HOT</b>과 <b>×2</b> 같은 수량을 꼭 확인하세요.</>,
          <>다 만들었으면 그 번호의 <Key className="bg-cafe text-white">준비완료</Key>를 눌러요.</>,
          <>만든 것을 <b>번호와 함께</b> 수령대로 넘겨요. 칸에 <b>수령 대기 중</b>이라고 나오면 내 일은 끝이에요.</>,
        ]} />
        <Tip>10칸이 다 차면 새 주문은 아래에 한 줄씩 쌓입니다. 손님이 받아 가면 빈칸으로 저절로 올라옵니다.</Tip>
      </Section>

      <Section id="pickup" title="수령대" note="손님에게 건네는 곳입니다" links={[['카페 수령대', '/cafe-pickup', 'bg-cafe'], ['음식 수령대', '/food-pickup', 'bg-food']]}>
        <Steps color="bg-food" items={[
          <><b>색이 꽉 찬 칸</b>이 준비가 끝난 주문이에요. 흐린 칸은 아직 준비 중이니 기다리세요.</>,
          <>번호를 부르고, 손님 번호와 메뉴가 맞는지 확인한 뒤 건네요.</>,
          <>건넨 다음에 <Key className="border border-food bg-white text-food">수령완료</Key>를 눌러요. 그러면 현황판에서 번호가 사라져요.</>,
        ]} />
        <Tip>음료와 음식을 같이 주문한 손님은 번호가 하나지만, 카페 수령대와 음식 수령대에서 따로 받습니다.</Tip>
      </Section>

      <Section id="help" title="문제가 생겼을 때" note="관리자 화면은 비밀번호가 필요합니다. 모르면 담당 선생님께 부탁하세요" links={[['관리자', '/admin', 'bg-ink']]}>
        <dl className="mt-5 divide-y divide-line">
          {HELP.map(([question, answer]) => (
            <div key={question} className="py-4 first:pt-0 last:pb-0">
              <dt className="text-lg font-bold">{question}</dt>
              <dd className="mt-1.5 text-lg leading-relaxed">{answer}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-5 rounded-2xl bg-danger-soft px-4 py-3 text-base leading-relaxed font-semibold text-danger">관리자 화면의 판매 통계에 있는 <b>날짜 초기화</b>와 <b>전체 초기화</b>는 누르지 마세요. 주문 기록이 지워집니다.</p>
      </Section>
    </main>
  );
}
