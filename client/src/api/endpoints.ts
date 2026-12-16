import { get, post } from './http';
import type {
  DateRange, DemographicsResponse, DwellResponse, EntriesQuery, EntriesResponse,
  FootfallResponse, LoginResponse, LiveResponse, OccupancyResponse, Site,
} from './types';

// Every backend contract detail lives here, so a Swagger difference is a one-file fix.
export const api = {
  live: (since: number | undefined, s?: AbortSignal) => get<LiveResponse>(`/api/live${since === undefined ? '' : `?since=${since}`}`, s),
  sites: (s?: AbortSignal) => get<{ sites: Site[] }>('/api/sites', s),
  login: (email: string, password: string) => post<LoginResponse>('/api/auth/login', { email, password }),
  footfall: (r: DateRange, s?: AbortSignal) => post<FootfallResponse>('/api/analytics/footfall', r, s),
  dwell: (r: DateRange, s?: AbortSignal) => post<DwellResponse>('/api/analytics/dwell', r, s),
  occupancy: (r: DateRange, s?: AbortSignal) => post<OccupancyResponse>('/api/analytics/occupancy', { ...r, bucketMinutes: 30 }, s),
  demographics: (r: DateRange, s?: AbortSignal) => post<DemographicsResponse>('/api/analytics/demographics', { ...r, bucketMinutes: 30 }, s),
  entries: (q: EntriesQuery, s?: AbortSignal) => post<EntriesResponse>('/api/analytics/entry-exit', q, s),
};
