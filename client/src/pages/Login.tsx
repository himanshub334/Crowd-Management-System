import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ThemeToggle } from '../theme/ThemeContext';
import { useAuth } from '../auth/AuthContext';

export default function Login() {
  const { login, token } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (token) return <Navigate to="/" replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email, password);
      nav((loc.state as { from?: string } | null)?.from || '/', { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <ThemeToggle className="floating" />
      <div className="login-hero">
        <div className="brand big"><span className="brand-mark" aria-hidden>◉</span>Crowd Management</div>
        <h1>Know how busy it is — right now.</h1>
        <p>Live occupancy, footfall, dwell time and visitor demographics, in one place.</p>
      </div>
      <form className="login-card card" onSubmit={submit} noValidate>
        <h2>Welcome to the Crowd Management System</h2>
        <p className="muted">Sign in to your tenant account.</p>

        <label htmlFor="email">Email / Login ID</label>
        <input id="email" type="text" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus required />

        <label htmlFor="password">Password</label>
        <div className="pw">
          <input id="password" type={show ? 'text' : 'password'} autoComplete="current-password" value={password}
            onChange={(e) => setPassword(e.target.value)} required />
          <button type="button" className="toggle" onClick={() => setShow((s) => !s)} aria-pressed={show}
            aria-label={show ? 'Hide password' : 'Show password'}>{show ? 'Hide' : 'Show'}</button>
        </div>

        {error && <div className="form-error" role="alert">{error}</div>}

        <button className="btn primary block" disabled={busy || !email || !password}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  );
}
