export default function RiskBadge({ level }) {
  const tone = (level || 'Normal').toLowerCase().replaceAll(' ', '-');
  return <span className={`risk-badge risk-${tone}`}>{level || 'Normal'}</span>;
}
