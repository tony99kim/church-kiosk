/** 해 질 녘 앙코르와트와 사탕야자, 물에 비친 모습. 움직이지 않는 그림이라 화면이 느려지지 않는다. */
// 왼쪽은 제목이 놓이는 자리라 낮게 비워 둔다
const PALMS: [x: number, y: number, size: number, lean: number][] = [
  [388, 262, .7, -3], [1130, 264, .8, 4], [1196, 276, 1.2, -4], [1318, 276, 1.45, 5], [1400, 272, 1, 6],
];
const CENTER = 766;
const GROUND = 236;

/** 층층이 좁아지는 연꽃 봉오리 모양 탑의 오른쪽 윤곽 */
function towerSide(base: number, width: number, height: number): [number, number][] {
  const tiers = 9;
  const half = (t: number) => width * Math.pow(1 - Math.pow(t, 2.1), .8);
  return Array.from({ length: tiers }, (_, i): [number, number][] => {
    const y = (k: number) => base - height * k / tiers;
    const w = half(i / tiers);
    return [[w + 1.6, y(i)], [w + 1.6, y(i + .28)], [w - 1, y(i + .36)], [w - 1.6, y(i + 1)]];
  }).flat();
}
const round = (n: number) => Math.round(n * 10) / 10;

function Tower({ x, base, width, height }: { x: number; base: number; width: number; height: number }) {
  const side = towerSide(base, width, height);
  const top = `${x} ${round(base - height - 11)}`;
  const points = (sign: number) => side.map(([w, y]) => `${round(x + sign * Math.max(w, .8))} ${round(y)}`);
  return (
    <>
      <path d={`M${points(-1).join('L')}L${top}L${points(1).reverse().join('L')}z`} fill="#5a2a33" />
      <path d={`M${x} ${base}L${top}L${points(1).reverse().join('L')}z`} fill="#431c29" />
      <path d={side.filter((_, i) => i % 4 === 0).map(([w, y]) => `M${round(x - w)} ${round(y - .8)}h${round(w)}`).join('')} stroke="#a65a48" strokeWidth="1.300" />
      <path d={`M${x - width * .3} ${base}v-${round(height * .17)}l${round(width * .3)}-${round(height * .08)} ${round(width * .3)} ${round(height * .08)}v${round(height * .17)}z`} fill="#2a101a" />
    </>
  );
}

/** 기둥이 늘어선 회랑 한 층 */
function Gallery({ half, top, height, step }: { half: number; top: number; height: number; step: number }) {
  const count = Math.floor((half * 2 - 12) / step);
  const start = CENTER - (count - 1) * step / 2;
  return (
    <>
      <path d={`M${CENTER - half - 3} ${top}l8-6h${half * 2 - 10}l8 6z`} fill="#6e3639" />
      <path d={`M${CENTER - half} ${top}h${half * 2}v${height}h-${half * 2}z`} fill="#5a2a33" />
      <path d={Array.from({ length: count }, (_, i) => `M${round(start + i * step - step * .28)} ${top + 3}h${round(step * .56)}v${height - 3}h-${round(step * .56)}z`).join('')} fill="#2a101a" />
      <path d={`M${CENTER - half - 4} ${top + height}h${half * 2 + 8}v3h-${half * 2 + 8}z`} fill="#8a473f" />
    </>
  );
}

function Angkor() {
  return (
    <>
      <Tower x={CENTER - 152} base={196} width={17} height={62} /><Tower x={CENTER + 152} base={196} width={17} height={62} />
      <Tower x={CENTER - 82} base={186} width={20} height={80} /><Tower x={CENTER + 82} base={186} width={20} height={80} />
      <Tower x={CENTER} base={176} width={25} height={100} />
      <Gallery half={108} top={176} height={14} step={9} />
      <Gallery half={186} top={194} height={15} step={10} />
      <Gallery half={310} top={213} height={16} step={11} />
      {[-310, -186, 186, 310].map(dx => <path key={dx} d={`M${CENTER + dx - 15} 232v-20l15-13 15 13v20z`} fill="#4b2230" />)}
      {/* 가운데 문과 계단 */}
      <path d={`M${CENTER - 30} 232v-22l30-19 30 19v22z`} fill="#6e3639" /><path d={`M${CENTER} 191l30 19v22h-30z`} fill="#4b2230" />
      <path d={`M${CENTER - 8} 232v-14l8-7 8 7v14z`} fill="#2a101a" />
      <path d={`M${CENTER - 322} 232h644v4h-644z`} fill="#431c29" />
    </>
  );
}

const LEAVES = Array.from({ length: 15 }, (_, i) => -126 + i * 18);

function SugarPalm({ x, y, size, lean }: { x: number; y: number; size: number; lean: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <path d={`M-4 0Q${lean - 3}-60 ${lean * 2 - 2.5}-118h5Q${lean + 3}-60 4 0z`} fill="#4a2a22" />
      <g transform={`translate(${lean * 2} -120)`}>
        <path d="M-9 4L-4 20 0 6 5 21 9 4z" fill="#8a5a2c" />
        {LEAVES.map((angle, i) => (
          <path key={angle} d="M0 0L-7-21-4-20-3-29 0-23 3-29 4-20 7-21z" transform={`rotate(${angle})`} fill={i % 2 ? '#24502f' : '#356b35'} />
        ))}
        <circle r="7" fill="#1c3f27" />
      </g>
    </g>
  );
}

export default function CambodiaScene({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 1440 300" preserveAspectRatio="xMidYMax slice" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="dusk-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6a1f33" /><stop offset=".45" stopColor="#a8352f" /><stop offset=".78" stopColor="#e57a3a" /><stop offset="1" stopColor="#f8bd63" />
        </linearGradient>
        <linearGradient id="dusk-water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f3a552" /><stop offset="1" stopColor="#b9553c" /></linearGradient>
        {/* 캄보디아 전통 체크 목도리 크로마 무늬 */}
        <pattern id="krama" width="16" height="16" patternUnits="userSpaceOnUse" y="284">
          <path d="M0 0h16v16H0z" fill="#fff6ea" /><path d="M0 0h8v16H0zM0 0h16v8H0z" fill="#b3261e" opacity=".55" /><path d="M0 0h8v8H0z" fill="#8f1a17" />
        </pattern>
      </defs>
      <rect y="-900" width="1440" height="902" fill="#6a1f33" />
      <rect width="1440" height="238" fill="url(#dusk-sky)" />
      <circle cx={CENTER} cy="150" r="104" fill="#f9c56c" opacity=".35" /><circle cx={CENTER} cy="150" r="80" fill="#ffe3a1" />
      <path d="M0 214Q150 200 330 210T640 206T960 210T1240 200T1440 208V238H0z" fill="#7a3038" />
      <path d="M0 226q20-9 44-4 20-10 46-2 24-9 50 0 30-8 54 1 22-8 46 0 28-9 52 0 26-8 50 0 30-6 52 2v15H0zM1110 226q22-10 46-4 22-8 48-1 26-10 52 0 24-8 48-1 30-9 56 1 26-8 50-1 16-3 30 0v17H1110z" fill="#3f4a25" />
      <Angkor />
      <rect y={GROUND} width="1440" height="46" fill="url(#dusk-water)" />
      <ellipse cx={CENTER} cy={GROUND + 18} rx="92" ry="20" fill="#ffe3a1" opacity=".6" />
      <g transform={`translate(0 ${GROUND * 1.3}) scale(1 -.3)`} opacity=".6"><Angkor /></g>
      <path d="M470 246h120M620 254h90M840 250h150M560 263h130M800 264h120M180 250h110M1020 260h90M300 260h80" stroke="#ffe3a1" strokeWidth="1.600" strokeLinecap="round" opacity=".6" />
      {PALMS.map(([x, y, size, lean]) => <SugarPalm key={x} x={x} y={y} size={size} lean={lean} />)}

      {/* 연꽃 */}
      {[[500, 268, 1], [548, 272, .7], [960, 267, .9], [1012, 272, 1.1]].map(([x, y, k]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${k})`}>
          <ellipse cy="3" rx="17" ry="4" fill="#3d6328" />
          <path d="M0 2Q-14-1-13-10-5-8 0 2 5-8 13-10 14-1 0 2z" fill="#f29ab0" /><path d="M0 2Q-9-8 0-17 9-8 0 2z" fill="#ffd3dc" />
        </g>
      ))}
      <path d="M0 274Q300 260 640 272T1440 268V290H0z" fill="#3d6328" />
      <g stroke="#9cbb4a" strokeWidth="2.500" strokeLinecap="round">
        {Array.from({ length: 48 }, (_, i) => <path key={i} d={`M${i * 30 + 10} 282l-4-9M${i * 30 + 12} 282v-12M${i * 30 + 14} 282l4-9`} />)}
      </g>
      <rect y="284" width="1440" height="17" fill="url(#krama)" />
    </svg>
  );
}
