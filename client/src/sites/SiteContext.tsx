import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '../api/endpoints';
import type { Site } from '../api/types';

interface SiteState { sites: Site[]; site: Site | null; setSiteId: (id: string) => void; error: string | null }
const Ctx = createContext<SiteState>({ sites: [], site: null, setSiteId: () => {}, error: null });
const KEY = 'cms.site';

export function SiteProvider({ children }: { children: ReactNode }) {
  const [sites, setSites] = useState<Site[]>([]);
  const [id, setId] = useState<string | null>(() => { try { return localStorage.getItem(KEY); } catch { return null; } });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    api.sites(ctrl.signal).then((r) => setSites(r.sites)).catch((e: Error) => { if (e.name !== 'AbortError') setError(e.message); });
    return () => ctrl.abort();
  }, []);

  const setSiteId = useCallback((next: string) => {
    setId(next);
    try { localStorage.setItem(KEY, next); } catch { /* ignore */ }
  }, []);

  const site = useMemo(() => sites.find((s) => s.id === id) ?? sites[0] ?? null, [sites, id]);
  const value = useMemo(() => ({ sites, site, setSiteId, error }), [sites, site, setSiteId, error]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useSite = () => useContext(Ctx);
