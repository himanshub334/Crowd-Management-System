import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '../api/endpoints';
import { setUnauthorizedHandler, tokenStore } from '../api/http';
import type { User } from '../api/types';

interface AuthState {
  user: User | null;
  token: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}
const Ctx = createContext<AuthState | null>(null);
const USER_KEY = 'cms.user';

function loadUser(): User | null {
  try { return JSON.parse(sessionStorage.getItem(USER_KEY) || 'null'); } catch { return null; }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(tokenStore.get());
  const [user, setUser] = useState<User | null>(loadUser());

  const logout = useCallback(() => {
    tokenStore.clear();
    try { sessionStorage.removeItem(USER_KEY); } catch { /* ignore */ }
    setToken(null); setUser(null);
  }, []);

  useEffect(() => { setUnauthorizedHandler(logout); }, [logout]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.login(email.trim(), password);
    tokenStore.set(res.token);
    try { sessionStorage.setItem(USER_KEY, JSON.stringify(res.user)); } catch { /* ignore */ }
    setToken(res.token); setUser(res.user);
  }, []);

  const value = useMemo(() => ({ user, token, login, logout }), [user, token, login, logout]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth outside AuthProvider');
  return c;
}
