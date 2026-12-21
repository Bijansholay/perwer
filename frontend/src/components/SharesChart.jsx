const BAR = '#287147';

// One series: how much of the risk each area accounts for, as a share of 100%.
export default function SharesChart({ shares = [] }) {
  if (!shares.length) return <p className="text-sm text-gray-500">Nothing is adding to the risk right now.</p>;
  return (
    <ul className="space-y-4">
      {shares.map((share) => {
        const percent = Number(share.percent) || 0;
        return (
          <li key={share.area} title={`${share.area}: ${percent}% of the risk`}>
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className="font-semibold text-[#111111]">{share.area}</span>
              <span className="font-mono text-gray-600">{percent}%</span>
            </div>
            <div className="mt-1.5 h-2.5 rounded-full bg-gray-100">
              <div className="h-full rounded-full" style={{ background: BAR, width: `${Math.max(1.5, Math.min(100, percent))}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
