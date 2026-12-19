export interface BarDatum {
  label: string;
  value: number;
  subLabel?: string;
  color?: string;
}

export interface GroupedBarDatum {
  group: string;
  seriesA: number;
  seriesB: number;
  seriesC?: number;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderHorizontalBarChartSvg(opts: {
  title: string;
  subtitle: string;
  data: BarDatum[];
  maxValue: number;
  unit: string;
  accentColor?: string;
}): string {
  const width = 760;
  const rowHeight = 32;
  const topPad = 76;
  const bottomPad = 36;
  const leftPad = 210;
  const rightPad = 90;
  const height = topPad + opts.data.length * rowHeight + bottomPad;
  const chartWidth = width - leftPad - rightPad;

  const rows = opts.data
    .map((d, i) => {
      const y = topPad + i * rowHeight;
      const clamped = Math.max(0, Math.min(opts.maxValue, d.value));
      const barW = Math.round((clamped / opts.maxValue) * chartWidth);
      const fill = d.color ?? opts.accentColor ?? '#E5FF44';
      const valText = `${d.value.toFixed(1)}${opts.unit}`;

      return `
  <g transform="translate(0, ${y})">
    <text x="${leftPad - 12}" y="19" text-anchor="end" fill="#D1D5DB" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12">${escapeXml(d.label)}</text>
    <rect x="${leftPad}" y="5" width="${chartWidth}" height="18" rx="3" fill="#171A21" stroke="#232732" />
    <rect x="${leftPad}" y="5" width="${Math.max(2, barW)}" height="18" rx="3" fill="${fill}" />
    <text x="${leftPad + chartWidth + 10}" y="19" fill="#F2F4F8" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12">${escapeXml(valText)}</text>
  </g>`;
    })
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(opts.title)}">
  <rect width="${width}" height="${height}" rx="8" fill="#0A0B0E" stroke="#232732" />
  <text x="24" y="34" fill="#F2F4F8" font-family="Inter, ui-sans-serif, system-ui, sans-serif" font-size="16" font-weight="600">${escapeXml(opts.title)}</text>
  <text x="24" y="54" fill="#9CA3B2" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11">${escapeXml(opts.subtitle)}</text>
  ${rows}
</svg>
`;
}

export function renderGroupedBarChartSvg(opts: {
  title: string;
  subtitle: string;
  legend: Array<{ label: string; color: string }>;
  data: GroupedBarDatum[];
  maxValue: number;
  unit: string;
}): string {
  const width = 760;
  const height = 340;
  const leftPad = 64;
  const rightPad = 30;
  const topPad = 92;
  const bottomPad = 56;
  const plotW = width - leftPad - rightPad;
  const plotH = height - topPad - bottomPad;
  const groupW = plotW / opts.data.length;
  const hasC = opts.legend.length === 3;
  const barW = hasC ? Math.min(36, groupW / 4.2) : Math.min(44, groupW / 3.2);

  const gridLines = [0, 0.25, 0.5, 0.75, 1]
    .map((ratio) => {
      const y = topPad + plotH - ratio * plotH;
      const val = Math.round(ratio * opts.maxValue);
      return `
  <line x1="${leftPad}" y1="${y}" x2="${width - rightPad}" y2="${y}" stroke="#1E222D" stroke-dasharray="3,3" />
  <text x="${leftPad - 10}" y="${y + 4}" text-anchor="end" fill="#6B7280" font-family="ui-monospace, monospace" font-size="11">${val}${escapeXml(opts.unit)}</text>`;
    })
    .join('\n');

  const legendItems = opts.legend
    .map((item, idx) => {
      const lx = 24 + idx * 170;
      return `
  <rect x="${lx}" y="64" width="10" height="10" rx="2" fill="${item.color}" />
  <text x="${lx + 16}" y="73" fill="#D1D5DB" font-family="ui-monospace, monospace" font-size="11">${escapeXml(item.label)}</text>`;
    })
    .join('\n');

  const bars = opts.data
    .map((d, idx) => {
      const centerX = leftPad + idx * groupW + groupW / 2;
      const values = hasC
        ? [d.seriesA, d.seriesB, d.seriesC ?? 0]
        : [d.seriesA, d.seriesB];
      const totalBarSpan = values.length * barW + (values.length - 1) * 6;
      const startX = centerX - totalBarSpan / 2;

      const rects = values
        .map((v, sIdx) => {
          const h = Math.max(2, (Math.min(opts.maxValue, v) / opts.maxValue) * plotH);
          const x = startX + sIdx * (barW + 6);
          const y = topPad + plotH - h;
          const color = opts.legend[sIdx]?.color ?? '#E5FF44';
          return `
    <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="3" fill="${color}" />
    <text x="${x + barW / 2}" y="${y - 6}" text-anchor="middle" fill="#F2F4F8" font-family="ui-monospace, monospace" font-size="10">${v.toFixed(0)}${escapeXml(opts.unit)}</text>`;
        })
        .join('\n');

      return `
  <g>
    ${rects}
    <text x="${centerX}" y="${topPad + plotH + 22}" text-anchor="middle" fill="#D1D5DB" font-family="ui-monospace, monospace" font-size="12">${escapeXml(d.group)}</text>
  </g>`;
    })
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(opts.title)}">
  <rect width="${width}" height="${height}" rx="8" fill="#0A0B0E" stroke="#232732" />
  <text x="24" y="32" fill="#F2F4F8" font-family="Inter, ui-sans-serif, system-ui, sans-serif" font-size="16" font-weight="600">${escapeXml(opts.title)}</text>
  <text x="24" y="50" fill="#9CA3B2" font-family="ui-monospace, monospace" font-size="11">${escapeXml(opts.subtitle)}</text>
  ${legendItems}
  ${gridLines}
  ${bars}
</svg>
`;
}
