/** 메뉴 이름에 맞는 그림. 관리자가 새로 넣은 메뉴는 이름 속 낱말로 고르고, 없으면 기본 잔·그릇을 쓴다. */

function Glass({ liquid, light, children }: { liquid: string; light: string; children?: React.ReactNode }) {
  return (
    <>
      <ellipse cx="62" cy="91" rx="27" ry="4" fill="#211d1a" opacity=".1" />
      <path d="M66 4h5l-6 40h-5z" fill="#cf4319" />
      <path d="M38 18h44l-5 68a5 5 0 0 1-5 4H48a5 5 0 0 1-5-4z" fill="#fff" />
      <path d="M39.300 34h41.400l-3.900 51a4 4 0 0 1-4 3.500H47.200a4 4 0 0 1-4-3.500z" fill={liquid} />
      <path d="M64 34h16.700l-3.900 51a4 4 0 0 1-4 3.500H64z" fill="#211d1a" opacity=".1" />
      <g fill={light} opacity=".75">
        <rect x="45" y="31" width="13" height="13" rx="3" transform="rotate(-12 51 37)" />
        <rect x="61" y="35" width="13" height="13" rx="3" transform="rotate(14 67 41)" />
        <rect x="49" y="48" width="11" height="11" rx="3" transform="rotate(20 54 53)" />
      </g>
      {children}
      <path d="M46 24l3.500 56" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".55" />
      <rect x="35" y="14" width="50" height="6" rx="3" fill="#fff" stroke="#d5cfc8" strokeWidth="1.500" />
    </>
  );
}

function RiceBall({ filling }: { filling: string }) {
  return (
    <>
      <path d="M60 14c5 0 8 3 11 8l22 40c5 10 0 22-12 22H39c-12 0-17-12-12-22l22-40c3-5 6-8 11-8z" fill="#fff" stroke="#ddd6cd" strokeWidth="1.500" />
      <path d="M71 22l22 40c5 10 0 22-12 22H68c14-14 13-42 3-62z" fill="#211d1a" opacity=".05" />
      <path d="M46 57h28v27H46z" fill="#24352c" />
      <path d="M66 57h8v27h-8z" fill="#17241d" />
      {filling === 'tuna'
        ? <><ellipse cx="60" cy="37" rx="11" ry="8" fill="#d99a6c" /><path d="M52 37q4-5 8 0t8 0" stroke="#fff6dc" strokeWidth="3" fill="none" strokeLinecap="round" /></>
        : filling === 'anchovy'
          ? <g stroke="#9a6a3c" strokeWidth="2.600" strokeLinecap="round" fill="none"><path d="M51 36q4-3 8 0M62 31q4 3 7 0M63 42q4-3 8 0M43 50q3-3 7 0M53 46q3 2 6 0M76 52q3-2 6 1M34 66q3-2 6 1M80 68q3-2 6 1" /></g>
          : null}
    </>
  );
}

function CupNoodle({ soup, top, band }: { soup: string; top: string; band: string }) {
  return (
    <>
      <path d="M26 34h68l-9 48a6 6 0 0 1-6 5H41a6 6 0 0 1-6-5z" fill="#fff" stroke="#ddd6cd" strokeWidth="1.500" />
      <path d="M28.600 48h62.800l-4 21H32.600z" fill={band} />
      <path d="M72 34h22l-9 48a6 6 0 0 1-6 5h-9z" fill="#211d1a" opacity=".08" />
      <ellipse cx="60" cy="34" rx="36" ry="11" fill="#fff" stroke="#ddd6cd" strokeWidth="1.500" />
      <ellipse cx="60" cy="34.500" rx="31" ry="8" fill={soup} />
      <path d="M36 34q6-5 12 0t12 0 12 0 12 0M42 38q5-4 10 0t10 0 10 0" stroke={top} strokeWidth="2.400" fill="none" strokeLinecap="round" />
      <circle cx="50" cy="31" r="2.200" fill="#5d9b55" /><circle cx="72" cy="37" r="2.200" fill="#5d9b55" /><circle cx="64" cy="30" r="1.800" fill="#5d9b55" />
      <path d="M84 6L58 33M91 9L64 34" stroke="#b98556" strokeWidth="3" strokeLinecap="round" />
    </>
  );
}

function HotCup() {
  return (
    <>
      <ellipse cx="58" cy="86" rx="40" ry="6" fill="#fff" stroke="#ddd6cd" strokeWidth="1.500" />
      <path d="M82 46h6a11 11 0 0 1 0 22h-8" fill="none" stroke="#fff" strokeWidth="7" />
      <path d="M30 38h54v20a25 25 0 0 1-25 25h-4a25 25 0 0 1-25-25z" fill="#fff" stroke="#ddd6cd" strokeWidth="1.500" />
      <ellipse cx="57" cy="38" rx="27" ry="7" fill="#75462a" stroke="#fff" strokeWidth="3" />
      <path d="M48 24q-5-6 0-11M60 24q-5-6 0-11" stroke="#c9bfb4" strokeWidth="3" fill="none" strokeLinecap="round" />
    </>
  );
}

function Bowl() {
  return (
    <>
      <path d="M34 40a26 24 0 0 1 52 0z" fill="#fff" stroke="#ddd6cd" strokeWidth="1.500" />
      <path d="M20 40h80a40 40 0 0 1-26 42v5H46v-5a40 40 0 0 1-26-42z" fill="#1f6a4c" />
      <path d="M72 40h28a40 40 0 0 1-26 42v5H62c10-12 13-30 10-47z" fill="#144d36" />
    </>
  );
}

const SOY = { soup: '#2f1d14', top: '#6d4630', band: '#4a2d1f' };
const SPICY = { soup: '#c23a1c', top: '#f1c27a', band: '#cf4319' };

function draw(name: string, type: 'cafe' | 'food') {
  if (type === 'food') {
    if (/세트/.test(name)) return (
      <>
        <g transform="translate(46 -2) scale(.74)"><CupNoodle {...SPICY} /></g>
        <g transform="translate(-14 22) scale(.68)"><RiceBall filling="anchovy" /></g>
        <g transform="translate(22 32) scale(.6)"><RiceBall filling="tuna" /></g>
      </>
    );
    if (/주먹밥|김밥/.test(name)) return <RiceBall filling={/참치/.test(name) ? 'tuna' : /멸치/.test(name) ? 'anchovy' : 'plain'} />;
    if (/짜장|짜파/.test(name)) return <CupNoodle {...SOY} />;
    if (/육개장|라면|우동|국수/.test(name)) return <CupNoodle {...SPICY} />;
    return <Bowl />;
  }
  if (/바나나/.test(name)) return (
    <>
      <Glass liquid="#f3d777" light="#fbeebb" />
      <path d="M78 60c4 14 16 22 32 18 3-1 4 3 2 5-14 12-38 6-42-14-1-5 7-13 8-9z" fill="#f0bf2f" />
      <path d="M72 70c5 15 22 22 39 14-14 11-37 5-41-15z" fill="#d79c17" />
      <path d="M78 60l-2-6-5 1 1 9z" fill="#7a5a22" />
    </>
  );
  if (/매실/.test(name)) return (
    <>
      <Glass liquid="#b9c65a" light="#e9efbf" />
      <circle cx="90" cy="77" r="13" fill="#8fae3f" />
      <path d="M95 65a13 13 0 0 1-10 24 13 13 0 0 0 10-24z" fill="#6f8d2c" />
      <path d="M90 65q1-8 9-9 1 8-9 9z" fill="#4f7a35" />
    </>
  );
  if (/티|차|유자|레몬|에이드/.test(name)) return (
    <>
      <Glass liquid="#c8742c" light="#f3c892" />
      <circle cx="84" cy="24" r="14" fill="#f2c62f" /><circle cx="84" cy="24" r="11" fill="#fff3b8" />
      <path d="M84 14v20M74 24h20M77 17l14 14M91 17L77 31" stroke="#f2c62f" strokeWidth="2" />
    </>
  );
  if (/주스|스무디/.test(name)) return <Glass liquid="#ec8f3c" light="#fad3a6" />;
  if (/아이스|아아|콜드/.test(name)) return <Glass liquid="#4a2a19" light="#b98c6d" />;
  return <HotCup />;
}

export default function MenuArt({ name, type, className = '' }: { name: string; type: 'cafe' | 'food'; className?: string }) {
  return <svg viewBox="0 0 120 96" aria-hidden="true" className={className}>{draw(name, type)}</svg>;
}
