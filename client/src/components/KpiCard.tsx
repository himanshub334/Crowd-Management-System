import type { ReactNode } from 'react';

export function Delta({ pct, label, invert = false }: { pct: number | null | undefined; label: string; invert?: boolean }) {
  if (pct === null || pct === undefined) return <span className="delta flat">No comparison data</span>;
  const up = pct > 0;
  const good = invert ? !up : up;
  const cls = pct === 0 ? 'flat' : good ? 'good' : 'bad';
  return (
    <span className={`delta ${cls}`}>
      <b aria-hidden>{pct === 0 ? '–' : up ? '▲' : '▼'}</b> {Math.abs(pct)}% <em>{label}</em>
    </span>
  );
}

export default function KpiCard(props: { title: string; value: ReactNode; sub?: ReactNode; loading?: boolean; live?: boolean }) {
  return (
    <section className="card kpi" aria-busy={props.loading}>
      <header>{props.title}{props.live && <span className="dot-live" title="Updating live" />}</header>
      <div className="kpi-value">{props.loading ? <span className="skeleton" /> : props.value}</div>
      <footer>{props.sub}</footer>
    </section>
  );
}
