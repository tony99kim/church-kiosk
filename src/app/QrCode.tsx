import qrcode from 'qrcode-generator';

/** 글자를 QR 그림으로 보여준다. 둘레의 흰 여백은 카메라가 QR을 찾는 데 필요하다. */
export default function QrCode({ text, className }: { text: string; className?: string }) {
  const qr = qrcode(0, 'M');
  qr.addData(text, 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  let path = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) path += `M${x} ${y}h1v1h-1z`;
  return (
    <svg viewBox={`-4 -4 ${n + 8} ${n + 8}`} className={className} role="img" aria-label="송금 QR 코드" shapeRendering="crispEdges">
      <rect x={-4} y={-4} width={n + 8} height={n + 8} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}
