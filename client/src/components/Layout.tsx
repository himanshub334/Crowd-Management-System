import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useSite } from '../sites/SiteContext';
import { ThemeToggle } from '../theme/ThemeContext';
import { useLive } from '../socket/SocketProvider';

export default function Layout() {
  const { user, logout } = useAuth();
  const { connected } = useLive();
  const { sites, site, setSiteId, error } = useSite();
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark" aria-hidden>◉</span><span>Crowd<br />Management</span></div>
        <div className="site-picker">
          <label htmlFor="site">Mall</label>
          <select id="site" value={site?.id ?? ''} onChange={(e) => setSiteId(e.target.value)} disabled={!sites.length}>
            {!sites.length && <option>{error ? 'Failed to load' : 'Loading…'}</option>}
            {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <nav aria-label="Main">
          <NavLink to="/" end>Overview</NavLink>
          <NavLink to="/entries">Crowd Entries</NavLink>
        </nav>
        <div className="sidebar-foot">
          <div className={`live-pill ${connected ? 'on' : ''}`}><i />{connected ? 'Live' : 'Reconnecting…'}</div>
          <div className="who">
            <strong>{user?.name}</strong>
            <span>{user?.tenant}</span>
          </div>
          <ThemeToggle />
          <button className="btn ghost" onClick={logout}>Log out</button>
        </div>
      </aside>
      <main className="content">{site ? <Outlet key={site.id} /> : <p className="muted">{error ?? 'Loading malls…'}</p>}</main>
    </div>
  );
}
