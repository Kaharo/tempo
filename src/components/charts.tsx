/** Compact monochrome charts used on the overview. */
export function Bars({ values }: { values: number[] }) {
  const max = Math.max(...values, 1);
  return <div className="bars" role="img" aria-label="Значения по периодам">{values.map((v, i) => <i key={i} style={{ height: `${Math.max(6, (v / max) * 100)}%` }} />)}</div>;
}
