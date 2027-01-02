/** 해 질 녘 캄보디아 마을: 사탕야자, 논, 물 위의 집, 작은 교회. 움직이지 않는 그림이라 화면이 느려지지 않는다. */
// 왼쪽은 제목이 놓이는 자리라 비워 둔다
const PALMS: [x: number, y: number, size: number, lean: number][] = [
  [566, 262, .95, -3], [628, 272, 1.3, 4], [868, 258, .9, 5],
  [1168, 262, .85, -4], [1292, 274, 1.35, -5], [1352, 264, 1, 4], [1410, 276, 1.15, 7],
];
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
      <rect width="1440" height="222" fill="url(#dusk-sky)" />
      <circle cx="1040" cy="192" r="58" fill="#ffe3a1" />
      <path d="M0 204Q150 186 330 198T640 188T960 200T1240 186T1440 196V224H0z" fill="#8c3b3c" />
      <rect y="218" width="1440" height="40" fill="url(#dusk-water)" />
      <path d="M990 222h100v3h-100zM1004 230h74v3h-74zM1018 238h48v3h-48z" fill="#ffe3a1" />

      {/* 물 위의 집 */}
      <g>
        <path d="M912 200h5v50h-5zM938 200h5v52h-5zM966 200h5v52h-5zM992 200h5v50h-5z" fill="#3d231d" />
        <path d="M904 196h102v7H904z" fill="#5d362a" />
        <path d="M914 166h80v30h-80z" fill="#9a5b3a" /><path d="M960 166h34v30h-34z" fill="#7c452d" />
        <path d="M900 170l22-38h64l22 38z" fill="#5a2a26" /><path d="M960 132h26l22 38h-44z" fill="#47201e" />
        <path d="M924 174h14v14h-14zM968 174h14v14h-14z" fill="#ffd680" /><path d="M945 174h12v22h-12z" fill="#47201e" />
        <path d="M944 202l-14 50h4l14-50zM958 202l-14 50h4l14-50zM941 212h13v2.500h-13zM938 222h13v2.500h-13zM935 232h13v2.500h-13zM932 242h13v2.500h-13z" fill="#5d362a" />
      </g>
      {/* 나룻배 */}
      <g transform="translate(-6 -10)"><path d="M1196 240q48 9 104-3-10 15-30 15h-46q-18 0-28-12z" fill="#3d231d" /><path d="M1224 240q0-20 24-20t24 19z" fill="#7c452d" /></g>

      <path d="M0 246Q260 232 560 244T1040 246T1440 242V290H0z" fill="#7d9a3c" />
      <path d="M0 262Q320 246 720 260T1440 256V290H0z" fill="#587f33" />

      {/* 마을 교회 */}
      <g>
        <path d="M724 252v-54l42-32 42 32v54z" fill="#fbeedb" /><path d="M766 166l42 32v54h-42z" fill="#ecd3b4" />
        <path d="M712 202l54-44 54 44-6 7-48-38-48 38z" fill="#b0452f" />
        <path d="M690 252v-92h36v92z" fill="#fbeedb" /><path d="M708 160h18v92h-18z" fill="#ecd3b4" />
        <path d="M683 163l25-46 25 46z" fill="#b0452f" /><path d="M708 117l25 46h-25z" fill="#8f3526" />
        <path d="M706 94h4v24h-4zM699 101h18v4h-18z" fill="#fff0c4" />
        <path d="M756 252v-26a10 10 0 0 1 20 0v26z" fill="#7c452d" /><path d="M701 200v-13a7 7 0 0 1 14 0v13zM736 226v-13a6 6 0 0 1 12 0v13zM784 226v-13a6 6 0 0 1 12 0v13z" fill="#f2a24a" />
      </g>
      {PALMS.map(([x, y, size, lean]) => <SugarPalm key={x} x={x} y={y} size={size} lean={lean} />)}

      <path d="M0 274Q300 260 640 272T1440 268V290H0z" fill="#3d6328" />
      <g stroke="#9cbb4a" strokeWidth="2.500" strokeLinecap="round">
        {Array.from({ length: 48 }, (_, i) => <path key={i} d={`M${i * 30 + 10} 282l-4-9M${i * 30 + 12} 282v-12M${i * 30 + 14} 282l4-9`} />)}
      </g>
      <rect y="284" width="1440" height="17" fill="url(#krama)" />
    </svg>
  );
}
