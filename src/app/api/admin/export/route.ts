export const dynamic = 'force-dynamic';
import { NextRequest } from 'next/server';
import { getOrdersForExport, getItemSummary } from '@/lib/store';
import { denyUnlessAdmin } from '@/lib/auth';

export async function GET(req: NextRequest) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const date = req.nextUrl.searchParams.get('date') ?? undefined;
  const summary = await getItemSummary(date);
  const rows = await getOrdersForExport(date);

  const directItems = summary.filter(s => !s.isOption);
  const optionItems = summary.filter(s => s.isOption);

  const summarySection = [
    '[품목별 집계]',
    '품목,단가,수량,소계',
    ...directItems.map(s => {
      const unitPrice = s.qty > 0 ? Math.round(s.subtotal / s.qty) : 0;
      return `${s.name},${unitPrice},${s.qty},${s.subtotal}`;
    }),
    ...(optionItems.length > 0 ? ['[세트 옵션 집계]', '품목,수량', ...optionItems.map(s => `${s.name},${s.qty}`)] : []),
    '',
  ].join('\n');

  const detailHeader = '[주문 상세]\n주문번호,시각,주문내역,옵션,합계금액,결제방식';
  const detailBody = rows
    .map(r => [r.number, r.date, `"${r.items}"`, `"${r.options}"`, r.total, r.payment].join(','))
    .join('\n');

  const csv = `﻿${summarySection}\n${detailHeader}\n${detailBody}`;

  const filename = date
    ? `${date}_판매통계.csv`
    : `${new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10)}_판매통계_전체.csv`;

  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
    },
  });
}
