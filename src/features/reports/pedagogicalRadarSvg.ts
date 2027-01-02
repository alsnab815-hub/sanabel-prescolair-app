import type { ChildRadarAxisDto } from '../../domain/officialTypes';

function esc(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * توليد مخطط عنكبوتي (Radar Chart) خفيف بـ SVG صرف للمجالات التربوية الثمانية
 * يعمل بدقة عالية على الشاشات وفي طباعة/تنزيل PDF دون أي مكتبة رسوم ثقيلة.
 */
export function renderEightDomainRadarSvgHtml(
  axes: ChildRadarAxisDto[],
  size = 280
): string {
  if (!axes || axes.length === 0) return '';
  const cx = 160;
  const cy = 150;
  const maxR = 96;
  const n = axes.length;
  const levels = [25, 50, 75, 100];

  const pointAt = (index: number, pct: number) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / n;
    const r = (Math.max(0, Math.min(100, pct)) / 100) * maxR;
    return {
      x: Number((cx + r * Math.cos(angle)).toFixed(1)),
      y: Number((cy + r * Math.sin(angle)).toFixed(1)),
    };
  };

  const ringsHtml = levels
    .map((lv) => {
      const pts = Array.from({ length: n }, (_, i) => {
        const p = pointAt(i, lv);
        return `${p.x},${p.y}`;
      }).join(' ');
      return `<polygon points="${pts}" fill="${lv === 100 ? '#F8FAFC' : 'none'}" stroke="#CBD5E1" stroke-width="${lv === 100 ? '1.3' : '0.8'}" stroke-dasharray="${lv === 100 ? '' : '3 3'}" />`;
    })
    .join('');

  const spokesHtml = axes
    .map((_, i) => {
      const end = pointAt(i, 100);
      return `<line x1="${cx}" y1="${cy}" x2="${end.x}" y2="${end.y}" stroke="#CBD5E1" stroke-width="0.9" />`;
    })
    .join('');

  const dataPts = axes
    .map((ax, i) => {
      const p = pointAt(i, ax.percent ?? 0);
      return `${p.x},${p.y}`;
    })
    .join(' ');

  const dotsHtml = axes
    .map((ax, i) => {
      if (ax.percent === null) return '';
      const p = pointAt(i, ax.percent);
      const dotColor =
        ax.percent >= 75 ? '#15803D' : ax.percent >= 45 ? '#0284C7' : '#EA580C';
      return `<circle cx="${p.x}" cy="${p.y}" r="4.2" fill="${dotColor}" stroke="#FFFFFF" stroke-width="1.5" />`;
    })
    .join('');

  const labelsHtml = axes
    .map((ax, i) => {
      const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      const labelR = maxR + 24;
      const lx = Number((cx + labelR * Math.cos(angle)).toFixed(1));
      const ly = Number((cy + labelR * Math.sin(angle)).toFixed(1));
      const pctText = ax.percent !== null ? `${ax.percent}%` : '—';
      return `<g>
        <text x="${lx}" y="${ly}" text-anchor="middle" dominant-baseline="middle" fill="#5C1224" font-size="9.5" font-weight="800" font-family="'Noto Sans Arabic','Cairo',Tahoma,sans-serif">${esc(ax.shortLabelAr)}</text>
        <text x="${lx}" y="${ly + 11.5}" text-anchor="middle" dominant-baseline="middle" fill="#0369A1" font-size="8.5" font-weight="700" font-family="'Inter',Arial,sans-serif">${esc(pctText)}</text>
      </g>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 306" width="${size}" height="${Math.round((size * 306) / 320)}" style="display:block;max-width:100%;height:auto;margin:0 auto;">
    ${ringsHtml}
    ${spokesHtml}
    <polygon points="${dataPts}" fill="#7A1C32" fill-opacity="0.18" stroke="#7A1C32" stroke-width="2.2" stroke-linejoin="round" />
    ${dotsHtml}
    ${labelsHtml}
  </svg>`;
}
