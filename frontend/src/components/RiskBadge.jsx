export default function RiskBadge({ level, meta }) {
  const tone = (level || 'Normal').toLowerCase().replaceAll(' ', '-');
  const config = (meta?.levels || []).find((item) => item.level === level);
  return <span className={`risk-badge risk-${tone}`} style={config?.color ? { '--risk-color': config.color } : undefined}>{level || 'Normal'}</span>;
}
