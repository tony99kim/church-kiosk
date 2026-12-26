/** 눈 내린 밤의 교회 마을. 움직이지 않는 그림이라 화면이 느려지지 않는다. */
const PINES: [x: number, y: number, size: number][] = [
  // 왼쪽은 제목이 놓이는 자리라 비워 둔다
  [540, 238, .8], [598, 236, 1.2],
  [905, 226, 1], [958, 240, 1.500], [1024, 236, .9], [1150, 238, 1.3], [1210, 250, .9], [1330, 240, 1.4], [1392, 252, 1],
];
const FLAKES = Array.from({ length: 90 }, (_, i) => ({ x: (i * 397) % 1440, y: (i * 151 + (i % 7) * 23) % 260, r: 1.2 + (i % 4) * .8 }));

export default function WinterScene({ className = '', align = 'xMidYMax' }: { className?: string; align?: string }) {
  return (
    <svg viewBox="0 0 1440 300" preserveAspectRatio={`${align} slice`} aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="winter-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#152c4d" /><stop offset="1" stopColor="#5580a8" /></linearGradient>
      </defs>
      <rect y="-900" width="1440" height="902" fill="#152c4d" />
      <rect width="1440" height="300" fill="url(#winter-sky)" />
      <path d="M0 210Q180 130 380 190T760 170T1130 180T1440 150V300H0z" fill="#7fa3c4" />
      <path d="M0 236Q220 180 470 226T900 206T1440 214V300H0z" fill="#b6cde0" />
      <g>
        <path d="M724 232v-52l42-30 42 30v52z" fill="#8c5a4a" />
        <path d="M766 150l42 30v52h-42z" fill="#744739" />
        <path d="M714 186l52-40 52 40-6 6-46-34-46 34z" fill="#fff" />
        <path d="M690 232v-86h36v86z" fill="#8c5a4a" /><path d="M708 146h18v86h-18z" fill="#744739" />
        <path d="M684 148l24-50 24 50z" fill="#fff" />
        <path d="M706 78h4v22h-4zM700 84h16v4h-16z" fill="#ffe2a0" />
        <path d="M757 232v-26a9 9 0 0 1 18 0v26zM701 184v-14a7 7 0 0 1 14 0v14zM738 212v-14a6 6 0 0 1 12 0v14zM782 212v-14a6 6 0 0 1 12 0v14z" fill="#ffd27a" />
      </g>
      {PINES.map(([x, y, s]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
          <path d="M-3-6h6V6h-6z" fill="#5a4034" />
          <path d="M0-74L18-44H-18zM0-54L23-22H-23zM0-34L28-2H-28z" fill="#1d5c4a" />
          <path d="M0-74L18-44Q9-50 5-45T-6-47-18-44zM0-46l12 13q-6-2-10 2t-14-2zM0-24l14 13q-7-3-12 1t-16-1z" fill="#fff" />
        </g>
      ))}
      <path d="M0 262Q260 218 560 246T1040 236T1440 256V300H0z" fill="#e6eef5" />
      <g fill="#fff">{FLAKES.map((f, i) => <circle key={i} cx={f.x} cy={f.y} r={f.r} opacity={f.r > 3 ? .95 : .7} />)}</g>
    </svg>
  );
}
