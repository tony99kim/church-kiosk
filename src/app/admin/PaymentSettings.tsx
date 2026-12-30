'use client';
import { useEffect, useState } from 'react';
import type { PaymentInfo } from '@/lib/store';
import QrCode from '../QrCode';

/** 이미지 속 QR의 내용을 읽는다. 휴대폰 화면 캡처처럼 QR이 작게 들어 있어도 되도록 여러 크기로 찾는다. */
async function readQr(file: File): Promise<string | null> {
  const [{ default: jsQR }, bitmap] = await Promise.all([import('jsqr'), createImageBitmap(file)]);
  const longest = Math.max(bitmap.width, bitmap.height);
  for (const size of [1200, 800, 2000, 500]) {
    const scale = Math.min(1, size / longest);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff'; // 배경이 투명한 이미지 대비
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const found = jsQR(data, width, height)?.data;
    if (found) return found;
  }
  return null;
}

export default function PaymentSettings() {
  const [info, setInfo] = useState<PaymentInfo | null>(null);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch('/api/payment').then(r => (r.ok ? r.json() : Promise.reject())).then(setInfo)
      .catch(() => setMessage('계좌 정보를 불러오지 못했습니다. 새로고침해주세요.'));
  }, []);

  if (!info) return <p className="mb-6 rounded-2xl border border-line bg-white p-6 text-sub">{message || '계좌 정보를 불러오는 중...'}</p>;

  const change = (part: Partial<PaymentInfo>) => { setInfo({ ...info, ...part }); setMessage('저장을 눌러야 적용됩니다.'); };

  const pickQr = async (file: File | undefined) => {
    if (!file) return;
    const qr = await readQr(file).catch(() => null);
    if (qr) change({ qr });
    else setMessage('이미지에서 QR을 찾지 못했습니다. QR 부분만 크게 잘라서 다시 올려주세요.');
  };

  const save = async () => {
    if (!info.accountNumber.trim() && (info.bank.trim() || info.holder.trim())) { setMessage('계좌번호를 넣어주세요.'); return; }
    setSaving(true);
    try {
      const res = await fetch('/api/payment', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(info),
      });
      if (res.status === 401) { location.reload(); return; }
      if (!res.ok) throw new Error();
      setInfo(await res.json());
      setMessage('저장했습니다. 주문 화면에서 계좌이체를 누르면 보입니다.');
    } catch {
      setMessage('저장하지 못했습니다. 잠시 후 다시 시도해주세요.');
    } finally {
      setSaving(false);
    }
  };

  const input = 'min-w-0 border border-line rounded-xl px-4 py-3 text-base';
  return (
    <section className="mb-6 rounded-2xl border border-line bg-white p-6">
      <h2 className="text-lg font-bold">계좌이체 안내</h2>
      <p className="mt-1 mb-4 text-sm text-sub">손님이 계좌이체를 고르면 보입니다. 비워두면 안내 없이 바로 주문됩니다.</p>
      <div className="flex flex-wrap gap-3">
        <input value={info.bank} onChange={e => change({ bank: e.target.value })} maxLength={30} placeholder="은행" aria-label="은행" className={`${input} w-32`} />
        <input value={info.accountNumber} onChange={e => change({ accountNumber: e.target.value })} maxLength={40} placeholder="계좌번호" aria-label="계좌번호" className={`${input} flex-1 basis-48`} />
        <input value={info.holder} onChange={e => change({ holder: e.target.value })} maxLength={40} placeholder="예금주" aria-label="예금주" className={`${input} w-40`} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        {info.qr && <QrCode text={info.qr} className="h-32 w-32 rounded-xl border border-line" />}
        <div className="min-w-0 flex-1 basis-60">
          <div className="flex flex-wrap gap-2">
            <label className="cursor-pointer rounded-xl border border-line px-4 py-3 text-base font-bold hover:bg-soft focus-within:outline-3 focus-within:outline-accent">
              {info.qr ? 'QR 이미지 바꾸기' : 'QR 이미지 올리기'}
              <input type="file" accept="image/*" className="sr-only" onChange={e => { pickQr(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            {info.qr && <button type="button" onClick={() => change({ qr: '' })} className="rounded-xl px-4 py-3 text-base font-bold text-danger hover:bg-danger-soft">QR 빼기</button>}
          </div>
          <p className="mt-2 text-sm text-sub">카카오페이나 토스에서 받은 송금 QR의 화면 캡처를 올리세요.</p>
          {info.qr && <p className="mt-1 truncate text-sm text-sub">QR 내용: {info.qr}</p>}
        </div>
      </div>
      <div className="mt-4 flex items-center gap-4">
        <button type="button" onClick={save} disabled={saving} className="rounded-xl bg-cafe px-6 py-3 text-base font-bold text-white hover:bg-cafe-dark disabled:opacity-50">{saving ? '저장 중...' : '저장'}</button>
        <p role="status" className="text-sm text-sub">{message}</p>
      </div>
    </section>
  );
}
