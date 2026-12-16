export interface User { email: string; name: string; tenant: string }
export interface LoginResponse { token: string; user: User }
export interface Site { id: string; name: string; city: string; zone: string; capacity: number; live: number }
export interface DateRange { siteId?: string; fromUtc: number; toUtc: number; compareFromUtc?: number; compareToUtc?: number }

export interface FootfallResponse { footfall: number; previousFootfall: number; changePercent: number | null }
export interface DwellResponse { avgDwellMinutes: number; previousAvgDwellMinutes: number; changePercent: number | null }
export interface OccupancyPoint { time: number; count: number }
export interface OccupancyResponse {
  live: number; capacity: number; previousLive: number; changePercent: number | null; points: OccupancyPoint[];
}
export interface DemographicPoint { time: number; male: number; female: number }
export interface DemographicsResponse { male: number; female: number; points: DemographicPoint[] }

export interface EntryRecord {
  id: number; name: string; gender: 'Male' | 'Female';
  entryTime: number; exitTime: number | null; dwellMinutes: number; status: 'inside' | 'exited';
}
export interface EntriesResponse {
  page: number; pageSize: number; total: number; totalPages: number; records: EntryRecord[];
}
export interface EntriesQuery extends DateRange { page: number; pageSize: number; insideOnly?: boolean; search?: string }

export interface AlertEvent {
  id: string; seq?: number; siteId: string; action: 'entry' | 'exit'; visitor?: string; zone: string; site: string;
  severity: 'info' | 'warning' | 'critical'; timestamp: number;
}
export interface LiveOccupancyEvent { siteId: string; site: string; zone: string; count: number; capacity?: number; timestamp: number }
export interface LiveResponse { live: LiveOccupancyEvent[]; alerts: AlertEvent[]; seq: number }
