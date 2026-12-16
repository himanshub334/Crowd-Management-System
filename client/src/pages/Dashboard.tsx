import { useMemo } from 'react';
import {
  Area, AreaChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ReferenceLine,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { api } from '../api/endpoints';
import { useFetch } from '../hooks';
import { useSite } from '../sites/SiteContext';
import { useLive } from '../socket/SocketProvider';
import KpiCard, { Delta } from '../components/KpiCard';
import { fmtDuration, fmtTime, startOfToday } from '../format';

const MALE = '#3b82f6';
const FEMALE = '#ec4899';
const REFRESH_MS = 60_000;

export default function Dashboard() {
  // Today so far, compared against the same period yesterday (-24h)
  const range = () => {
    const fromUtc = startOfToday(), toUtc = Date.now(), DAY = 24 * 3600_000;
    return { siteId, fromUtc, toUtc, compareFromUtc: fromUtc - DAY, compareToUtc: toUtc - DAY };
  };
  const { site } = useSite();
  const siteId = site!.id;
  const { liveBySite, alerts: allAlerts } = useLive();
  const live = liveBySite[siteId];
  const alerts = useMemo(() => allAlerts.filter((a) => a.siteId === siteId).slice(0, 30), [allAlerts, siteId]);

  const footfall = useFetch((s) => api.footfall(range(), s), [siteId], REFRESH_MS);
  const dwell = useFetch((s) => api.dwell(range(), s), [siteId], REFRESH_MS);
  const occ = useFetch((s) => api.occupancy(range(), s), [siteId], REFRESH_MS);
  const demo = useFetch((s) => api.demographics(range(), s), [siteId], REFRESH_MS);

  const liveCount = live?.count ?? occ.data?.live;
  const capacity = occ.data?.capacity ?? live?.capacity ?? site!.capacity;

  const occPoints = useMemo(() => {
    const pts = occ.data?.points ?? [];
    if (live && pts.length && live.timestamp > pts[pts.length - 1].time) return [...pts, { time: live.timestamp, count: live.count }];
    return pts;
  }, [occ.data, live]);

  const pie = demo.data ? [{ name: 'Male', value: demo.data.male }, { name: 'Female', value: demo.data.female }] : [];
  const totalVisitors = (demo.data?.male ?? 0) + (demo.data?.female ?? 0);

  return (
    <>
      <header className="page-head">
        <div><h1>{site!.name} <small className="muted">· {site!.city}</small></h1><p className="muted">Overview · today so far, compared with the same period yesterday</p></div>
      </header>

      <div className="kpis">
        <KpiCard title="Live Occupancy" live loading={liveCount === undefined}
          value={<>{liveCount}{capacity ? <small> / {capacity}</small> : null}</>}
          sub={<Delta pct={occ.data?.changePercent} label="vs yesterday, same time" />} />
        <KpiCard title="Today's Footfall" loading={footfall.loading && !footfall.data}
          value={footfall.data?.footfall.toLocaleString()}
          sub={<Delta pct={footfall.data?.changePercent} label="vs yesterday" />} />
        <KpiCard title="Average Dwell Time" loading={dwell.loading && !dwell.data}
          value={dwell.data ? fmtDuration(dwell.data.avgDwellMinutes) : ''}
          sub={<Delta pct={dwell.data?.changePercent} label="vs yesterday" />} />
      </div>
      {[footfall, dwell, occ, demo].some((q) => q.error) && (
        <div className="banner" role="alert">Some data failed to load: {[footfall, dwell, occ, demo].find((q) => q.error)?.error}</div>
      )}

      <div className="grid-2">
        <section className="card chart-card">
          <h3>Occupancy over time</h3>
          <div className="chart">
            <ResponsiveContainer>
              <AreaChart data={occPoints} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                <defs>
                  <linearGradient id="occ" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0d9488" stopOpacity={0.35} /><stop offset="100%" stopColor="#0d9488" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)" />
                <XAxis dataKey="time" tickFormatter={fmtTime} tick={{ fontSize: 12 }} minTickGap={32} />
                <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
                <Tooltip labelFormatter={(t) => fmtTime(Number(t))} formatter={(v) => [v, 'People']} />
                {capacity && <ReferenceLine y={capacity} stroke="#dc2626" strokeDasharray="4 4" label={{ value: 'Capacity', fontSize: 11, fill: '#dc2626', position: 'insideTopRight' }} />}
                <Area type="monotone" dataKey="count" stroke="#0d9488" strokeWidth={2} fill="url(#occ)" isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card feed">
          <h3>Live alerts <span className="dot-live" /></h3>
          {alerts.length === 0 && <p className="muted">Waiting for movement events…</p>}
          <ul>
            {alerts.map((a) => (
              <li key={a.id} className={`sev-${a.severity}`}>
                <span className={`chip ${a.action}`}>{a.action === 'entry' ? 'Entry' : 'Exit'}</span>
                <div><strong>{a.zone}</strong><small>{a.site}{a.visitor ? ` · ${a.visitor}` : ''}</small></div>
                <time>{fmtTime(a.timestamp)}</time>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="grid-2 demo">
        <section className="card chart-card">
          <h3>Demographics over time <small className="muted">(people inside)</small></h3>
          <div className="chart">
            <ResponsiveContainer>
              <LineChart data={demo.data?.points ?? []} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)" />
                <XAxis dataKey="time" tickFormatter={fmtTime} tick={{ fontSize: 12 }} minTickGap={32} />
                <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
                <Tooltip labelFormatter={(t) => fmtTime(Number(t))} />
                <Legend />
                <Line type="monotone" dataKey="male" name="Male" stroke={MALE} strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="female" name="Female" stroke={FEMALE} strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card chart-card">
          <h3>Gender split <small className="muted">(today's visitors)</small></h3>
          <div className="chart">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={pie} dataKey="value" nameKey="name" innerRadius={62} outerRadius={92} paddingAngle={2} isAnimationActive={false}>
                  <Cell fill={MALE} /><Cell fill={FEMALE} />
                </Pie>
                <Tooltip formatter={(v, n) => [`${v} (${totalVisitors ? Math.round((Number(v) / totalVisitors) * 100) : 0}%)`, n]} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </>
  );
}
