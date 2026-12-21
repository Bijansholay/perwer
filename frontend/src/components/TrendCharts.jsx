import { useEffect, useRef, useState } from 'react';

// [key, label, kind] — 'share' values are fractions (0–1) shown as percentages on a fixed 0–100% axis.
const SIGNALS = [
  ['fuel_level_l', 'Fuel level', 'litres'],
  ['fuel_cover_days', 'Fuel cover', 'days'],
  ['battery_share', 'Running on battery', 'share'],
  ['gen_share', 'Running on generator', 'share'],
];

const HEIGHT = 190;
const MARGIN = { top: 12, right: 14, bottom: 26, left: 46 };
const LINE_COLOR = '#287147';

export default function TrendCharts({ history }) {
  const dates = history?.dates || [];
  const charts = SIGNALS.map(([key, label, kind]) => ({ key, label, kind, values: history?.series?.[key] }))
    .filter(({ values }) => Array.isArray(values) && values.some((value) => value != null));
  if (!charts.length) return <p className="text-sm text-gray-500">No trend data yet.</p>;
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 min-w-0">
      {charts.map((chart) => <TrendChart key={chart.key} {...chart} dates={dates} />)}
    </div>
  );
}

function TrendChart({ label, kind, dates, values = [] }) {
  const boxRef = useRef(null);
  const width = useWidth(boxRef);
  const [hover, setHover] = useState(null);

  const points = values
    .map((value, index) => (value == null || !Number.isFinite(Number(value)) ? null : { index, value: Number(value) }))
    .filter(Boolean);
  const latest = points[points.length - 1];

  const [lo, hi] = kind === 'share' ? [0, 1] : paddedExtent(points.map((p) => p.value));
  const ticks = kind === 'share' ? [0, 0.25, 0.5, 0.75, 1] : niceTicks(lo, hi, 4);
  const yMin = ticks[0];
  const yMax = ticks[ticks.length - 1];

  const plotW = Math.max(0, width - MARGIN.left - MARGIN.right);
  const plotH = HEIGHT - MARGIN.top - MARGIN.bottom;
  const x = (index) => MARGIN.left + (dates.length <= 1 ? plotW / 2 : (index / (dates.length - 1)) * plotW);
  const y = (value) => MARGIN.top + plotH - ((value - yMin) / (yMax - yMin || 1)) * plotH;
  const coords = points.map((p) => ({ ...p, cx: x(p.index), cy: y(p.value) }));

  function onMove(event) {
    if (!coords.length) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const mouseX = event.clientX - rect.left;
    let nearest = coords[0];
    for (const point of coords) if (Math.abs(point.cx - mouseX) < Math.abs(nearest.cx - mouseX)) nearest = point;
    setHover(nearest);
  }

  const xLabels = dates.length > 2 ? [0, Math.floor((dates.length - 1) / 2), dates.length - 1] : dates.map((_, i) => i);

  return (
    <div className="rounded-2xl border border-gray-100 p-4 min-w-0">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <strong className="text-[#111111]">{label}</strong>
        {latest && <span className="text-gray-500">Latest: <span className="font-semibold text-[#111111]">{formatValue(latest.value, kind)}</span></span>}
      </div>
      <div ref={boxRef} className="relative mt-2" style={{ height: HEIGHT }}>
        {width > 0 && (
          <svg width={width} height={HEIGHT} role="img" aria-label={`${label} from ${dates[0] || ''} to ${dates[dates.length - 1] || ''}`}>
            {ticks.map((tick) => (
              <g key={tick}>
                <line x1={MARGIN.left} x2={width - MARGIN.right} y1={y(tick)} y2={y(tick)} stroke="#EEF1EE" strokeWidth="1" />
                <text x={MARGIN.left - 8} y={y(tick)} dy="0.32em" textAnchor="end" fontSize="10" fill="#8A948D">{formatTick(tick, kind)}</text>
              </g>
            ))}
            {xLabels.map((index, i) => (
              <text key={index} x={x(index)} y={HEIGHT - 6} fontSize="10" fill="#8A948D"
                textAnchor={i === 0 ? 'start' : i === xLabels.length - 1 ? 'end' : 'middle'}>{dates[index]}</text>
            ))}
            <path d={smoothPath(coords)} fill="none" stroke={LINE_COLOR} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            {coords.length === 1 && <circle cx={coords[0].cx} cy={coords[0].cy} r="4" fill={LINE_COLOR} />}
            {hover && (
              <g pointerEvents="none">
                <line x1={hover.cx} x2={hover.cx} y1={MARGIN.top} y2={MARGIN.top + plotH} stroke="#C9D1CB" strokeWidth="1" strokeDasharray="3 3" />
                <circle cx={hover.cx} cy={hover.cy} r="4.5" fill={LINE_COLOR} stroke="#fff" strokeWidth="2" />
              </g>
            )}
            <rect x={MARGIN.left} y={MARGIN.top} width={plotW} height={plotH} fill="transparent"
              onMouseMove={onMove} onMouseLeave={() => setHover(null)} />
          </svg>
        )}
        {hover && (
          <div className="pointer-events-none absolute z-10 rounded-lg bg-[#111111] px-2.5 py-1.5 text-[11px] text-white shadow-lg whitespace-nowrap"
            style={{ left: Math.min(Math.max(hover.cx, 60), width - 60), top: Math.max(hover.cy - 44, 0), transform: 'translateX(-50%)' }}>
            <div className="text-gray-300">{dates[hover.index]}</div>
            <div className="font-semibold">{formatValue(hover.value, kind)}</div>
          </div>
        )}
      </div>
    </div>
  );
}

function useWidth(ref) {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

// Monotone cubic interpolation (Fritsch–Carlson): smooth, passes through every point, never overshoots.
function smoothPath(pts) {
  if (pts.length < 2) return '';
  const n = pts.length;
  const dx = [], slope = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1].cx - pts[i].cx);
    slope.push((pts[i + 1].cy - pts[i].cy) / (dx[i] || 1));
  }
  const tangent = [slope[0]];
  for (let i = 1; i < n - 1; i++) {
    tangent.push(slope[i - 1] * slope[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) /
      ((2 * dx[i] + dx[i - 1]) / slope[i - 1] + (dx[i] + 2 * dx[i - 1]) / slope[i]));
  }
  tangent.push(slope[n - 2]);
  let d = `M${pts[0].cx},${pts[0].cy}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += `C${pts[i].cx + h},${pts[i].cy + tangent[i] * h} ${pts[i + 1].cx - h},${pts[i + 1].cy - tangent[i + 1] * h} ${pts[i + 1].cx},${pts[i + 1].cy}`;
  }
  return d;
}

function paddedExtent(values) {
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) { const pad = Math.abs(min) * 0.1 || 1; min -= pad; max += pad; }
  if (min >= 0 && min - (max - min) * 0.1 < 0) min = 0;
  return [min, max];
}

function niceTicks(min, max, count) {
  const step0 = (max - min) / count;
  const magnitude = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= step0) || 10 * magnitude;
  const start = Math.floor(min / step) * step;
  const ticks = [];
  for (let t = start; ticks.length < 2 || ticks[ticks.length - 1] < max - step * 1e-9; t += step) ticks.push(Number(t.toFixed(10)));
  return ticks;
}

function formatTick(value, kind) {
  if (kind === 'share') return `${Math.round(value * 100)}%`;
  return Math.abs(value) >= 1000 ? `${(value / 1000).toFixed(value % 1000 ? 1 : 0)}k` : String(value);
}

function formatValue(value, kind) {
  if (kind === 'share') return `${(value * 100).toFixed(0)}%`;
  if (kind === 'litres') return `${Math.round(value).toLocaleString()} L`;
  if (kind === 'days') return `${value.toFixed(1)} days`;
  return String(value);
}
