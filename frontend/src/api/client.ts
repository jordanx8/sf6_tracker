// Typed access to the local backend. Request shapes come from the generated
// OpenAPI schema (`npm run gen:api`); response shapes are in ./types.ts.
import type { components } from './schema'
import type {
  BattleLogResponse,
  ImportStatus,
  FriendsResponse,
  ImportSummary,
  Meta,
  MonitorData,
  PointsResponse,
  SeasonDetail,
  SeasonList,
  SettingsData,
  SyncStatus,
  WinRateRow,
  HourRow,
  LeagueRow,
  TrendRow,
  UpdateStatus,
  MatchupGrid,
} from './types'

export type Filters = components['schemas']['Filters']
export type ViewMode = components['schemas']['ViewMode']
export type PointType = components['schemas']['PointType']

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) {
    let detail = res.statusText
    try {
      const j = await res.json()
      detail = typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail)
    } catch {
      /* not JSON */
    }
    throw new ApiError(res.status, detail)
  }
  return (await res.json()) as T
}

export const api = {
  meta: () => request<Meta>('GET', '/api/meta'),
  battles: (filters: Filters, mode: ViewMode, page: number, page_size: number) =>
    request<BattleLogResponse>('POST', '/api/battles', { filters, mode, page, page_size }),
  winRatesByCharacter: (filters: Filters) => request<WinRateRow[]>('POST', '/api/winrates/characters', { filters }),
  winRatesByLeague: (filters: Filters) => request<LeagueRow[]>('POST', '/api/winrates/league', { filters }),
  winRateTrend: (filters: Filters) => request<TrendRow[]>('POST', '/api/winrates/trend', { filters }),
  winRatesByHour: (filters: Filters) => request<HourRow[]>('POST', '/api/winrates/hour', { filters }),
  matchups: (filters: Filters) => request<MatchupGrid>('POST', '/api/winrates/matchups', { filters }),
  points: (filters: Filters, point_type: PointType) =>
    request<PointsResponse>('POST', '/api/points', { filters, point_type }),
  monitor: (battle_type: number, session_start?: number | null) =>
    request<MonitorData>(
      'GET',
      `/api/monitor?battle_type=${battle_type}` + (session_start ? `&session_start=${session_start}` : ''),
    ),
  friends: (refresh = false) => request<FriendsResponse>('GET', `/api/friends${refresh ? '?refresh=true' : ''}`),
  seasons: () => request<SeasonList>('GET', '/api/seasons'),
  season: (phaseId: number) => request<SeasonDetail>('GET', `/api/seasons/${phaseId}`),
  settings: () => request<SettingsData>('GET', '/api/settings'),
  updateSettings: (patch: Record<string, unknown>) => request<SettingsData>('PATCH', '/api/settings', patch),
  importStatus: () => request<ImportStatus>('GET', '/api/import/status'),
  runImport: (path: string) => request<ImportSummary>('POST', '/api/import', { path }),
  syncStatus: () => request<SyncStatus>('GET', '/api/sync/status'),
  refresh: () => request<SyncStatus>('POST', '/api/sync/refresh'),
  login: () => request<SyncStatus>('POST', '/api/sync/login'),
  update: () => request<UpdateStatus>('GET', '/api/update'),
  installUpdate: () => request<UpdateStatus>('POST', '/api/update/install'),
  cancelUpdate: () => request<UpdateStatus>('DELETE', '/api/update/install'),
}
