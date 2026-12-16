import { useEffect, useState } from 'react';
import { api } from '../api/endpoints';
import { useSite } from '../sites/SiteContext';
import { useDebounced, useFetch } from '../hooks';
import { fmtDateTime, fmtDuration, startOfToday } from '../format';

const DAY = 24 * 3600_000;
const RANGES = [
  { id: 'today', label: 'Today', from: () => startOfToday() },
  { id: 'yesterday+', label: 'Since yesterday', from: () => startOfToday() - DAY },
  { id: '7d', label: 'Last 7 days', from: () => startOfToday() - 6 * DAY },
] as const;

function pageWindow(page: number, total: number): (number | '…')[] {
  const set = new Set([1, total, page - 1, page, page + 1].filter((p) => p >= 1 && p <= total));
  const arr = [...set].sort((a, b) => a - b);
  const out: (number | '…')[] = [];
  arr.forEach((p, i) => { if (i && p - arr[i - 1] > 1) out.push('…'); out.push(p); });
  return out;
}

export default function Entries() {
  const { site } = useSite();
  const siteId = site!.id;
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [rangeId, setRangeId] = useState<(typeof RANGES)[number]['id']>('today');
  const [insideOnly, setInsideOnly] = useState(false);
  const [search, setSearch] = useState('');
  const q = useDebounced(search);

  useEffect(() => setPage(1), [pageSize, rangeId, insideOnly, q]);

  const { data, error, loading } = useFetch(
    (s) => api.entries({
      siteId, fromUtc: RANGES.find((r) => r.id === rangeId)!.from(), toUtc: Date.now(),
      page, pageSize, insideOnly, search: q,
    }, s),
    [siteId, page, pageSize, rangeId, insideOnly, q],
  );

  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;
  const first = total ? (page - 1) * pageSize + 1 : 0;
  const last = Math.min(page * pageSize, total);

  return (
    <>
      <header className="page-head">
        <div><h1>Crowd Entries</h1><p className="muted">{site!.name} · visit-level entry and exit records</p></div>
      </header>

      <div className="card table-card">
        <div className="toolbar">
          <input type="search" placeholder="Search visitor name…" aria-label="Search visitor name" value={search} onChange={(e) => setSearch(e.target.value)} />
          <select aria-label="Date range" value={rangeId} onChange={(e) => setRangeId(e.target.value as typeof rangeId)}>
            {RANGES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
          <label className="check"><input type="checkbox" checked={insideOnly} onChange={(e) => setInsideOnly(e.target.checked)} /> Still inside only</label>
        </div>

        {error && <div className="banner" role="alert">{error}</div>}

        <div className="table-scroll" aria-busy={loading}>
          <table>
            <thead>
              <tr><th>Visitor</th><th>Gender</th><th>Entry time</th><th>Exit time</th><th>Dwell time</th></tr>
            </thead>
            <tbody className={loading ? 'dim' : ''}>
              {data?.records.map((r) => (
                <tr key={r.id}>
                  <td className="strong">{r.name}</td>
                  <td><span className={`chip ${r.gender.toLowerCase()}`}>{r.gender}</span></td>
                  <td>{fmtDateTime(r.entryTime)}</td>
                  <td>{r.exitTime ? fmtDateTime(r.exitTime) : <span className="chip inside">Inside</span>}</td>
                  <td>{fmtDuration(r.dwellMinutes)}{r.exitTime === null && <small className="muted"> so far</small>}</td>
                </tr>
              ))}
              {data && data.records.length === 0 && <tr><td colSpan={5} className="empty">No entries match these filters.</td></tr>}
              {!data && loading && <tr><td colSpan={5} className="empty">Loading…</td></tr>}
            </tbody>
          </table>
        </div>

        <footer className="pager">
          <span className="muted">{total ? `${first}–${last} of ${total.toLocaleString()}` : '0 results'}</span>
          <div className="pager-ctrl">
            <label className="muted">Rows
              <select value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))}>
                {[10, 25, 50].map((n) => <option key={n}>{n}</option>)}
              </select>
            </label>
            <button className="btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</button>
            {pageWindow(page, totalPages).map((p, i) =>
              p === '…' ? <span key={`g${i}`} className="gap">…</span>
                : <button key={p} className={`btn ${p === page ? 'primary' : ''}`} aria-current={p === page ? 'page' : undefined} onClick={() => setPage(p)}>{p}</button>)}
            <button className="btn" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </footer>
      </div>
    </>
  );
}
