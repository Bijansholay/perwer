import { useState } from 'react';

const RAISES = '#C2410C';
const LOWERS = '#2563EB';
const ROW = 'grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_3rem] items-center gap-x-4';

// One row per factor: name | bar from a centre line (left/blue lowers risk, right/orange raises it) | effect.
export default function DriversChart({ drivers = [] }) {
  const [hover, setHover] = useState(null);
  if (!drivers.length) return <p className="text-sm text-gray-500">No factors to show.</p>;
  const max = Math.max(0.01, ...drivers.map((driver) => Math.abs(Number(driver.effect) || 0)));

  return (
    <div className="min-w-0">
      <div className={`${ROW} pb-2 mb-1 border-b border-gray-100 text-[11px] font-semibold text-gray-500`}>
        <span>Factor</span>
        <div className="grid grid-cols-2">
          <span className="flex items-center gap-1.5 justify-end pr-2"><i className="inline-block h-2 w-2 rounded-sm" style={{ background: LOWERS }} />← Lowers risk</span>
          <span className="flex items-center gap-1.5 pl-2">Raises risk →<i className="inline-block h-2 w-2 rounded-sm" style={{ background: RAISES }} /></span>
        </div>
        <span className="text-right">Effect</span>
      </div>

      <ul className="divide-y divide-gray-50">
        {drivers.map((driver, index) => {
          const value = Number(driver.effect) || 0;
          const raises = value >= 0;
          const width = Math.max(2, (Math.abs(value) / max) * 50);
          const dimmed = hover != null && hover !== index;
          return (
            <li key={`${driver.signal}-${driver.area}`} className={`${ROW} py-2.5 relative`}
              onMouseEnter={() => setHover(index)} onMouseLeave={() => setHover(null)}>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#111111] truncate" title={driver.signal}>{driver.signal}</p>
                <p className="text-[11px] text-gray-500 truncate">{driver.area} · now {formatNumber(driver.current_value)}</p>
              </div>
              <div className="relative h-2.5">
                <div className="absolute -inset-y-1.5 left-1/2 w-px bg-gray-300" />
                <div className="absolute inset-y-0 rounded-full transition-opacity"
                  style={{ background: raises ? RAISES : LOWERS, width: `${width}%`, left: raises ? '50%' : `${50 - width}%`, opacity: dimmed ? 0.4 : 1 }} />
              </div>
              <span className="text-right font-mono text-xs text-gray-700">{raises ? '+' : '−'}{Math.abs(value).toFixed(2)}</span>
              {hover === index && (
                <div className="pointer-events-none absolute right-0 -top-7 z-10 rounded-lg bg-[#111111] px-2.5 py-1.5 text-[11px] text-white shadow-lg whitespace-nowrap">
                  {raises ? 'Raises' : 'Lowers'} this site's risk · now {formatNumber(driver.current_value)}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function formatNumber(value) {
  const number = Number(value);
  if (value == null || value === '' || !Number.isFinite(number)) return value ?? '—';
  const abs = Math.abs(number);
  const digits = abs >= 100 ? 0 : abs >= 1 ? 1 : 2;
  return number.toLocaleString(undefined, { maximumFractionDigits: digits });
}
