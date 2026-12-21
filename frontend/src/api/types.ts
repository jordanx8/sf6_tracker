// Response shapes returned by the backend (see backend/sf6_tracker/stats/*).

export interface RecordStats {
  matches: number
  wins: number
  losses: number
  draws: number
  win_rate: number | null
}

export interface Character {
  character_id: number
  alpha: string
  tool_name: string
  sort: number
  name: string
}

export interface Meta {
  version: string
  characters: Character[]
  battle_types: { id: number; label: string }[]
  current_phase: number | null
  battle_count: number
  app_started_at: number
  /** The user's Windows regional format; null fields mean "use the language default". */
  time_format?: TimeFormat | null
}

export interface TimeFormat {
  locale: string | null
  short_time: string | null
  long_time: string | null
  short_date: string | null
  am: string | null
  pm: string | null
  hour12: boolean | null
}

/** A Session battle history entry (live-monitor "Recent battle history and streaks", "Point change per ranked match"). */
export interface RecentBattle extends Battle {
  /** The user's set record against this opponent up to and including this match. */
  set_wins: number
  set_losses: number
  /** LP/MR this Rank match gained or lost; null when unknown, across a phase, a placeholder, or not ranked. */
  lp_change: number | null
  mr_change: number | null
}

export interface Battle {
  replay_id: string
  uploaded_at: number
  battle_type: number
  result: number
  my_character_id: number
  my_input_type: number
  my_lp: number
  my_mr: number
  my_rounds: string
  my_round_wins: number
  opponent_name: string
  opponent_short_id: number
  opponent_character_id: number
  opponent_input_type: number
  opponent_lp: number
  opponent_mr: number
  opponent_league_rank: number
  opponent_round_wins: number
  /** That player picked Random on character select; the character ids are the fighters actually played. */
  my_random_pick: boolean
  opponent_random_pick: boolean
  // aggregated views only
  first_at?: number
  total_battles?: number
  wins?: number
  losses?: number
  draws?: number
}

export interface BattleLogResponse {
  mode: 'matches' | 'sets' | 'opponents'
  summary: RecordStats
  group_summary: RecordStats | null
  total_items: number
  page: number
  page_size: number
  items: Battle[]
}

export interface WinRateRow extends RecordStats {
  character_id: number
}
export interface LeagueRow extends RecordStats {
  league_rank: number
}
export interface TrendRow extends RecordStats {
  date: string
  cumulative_win_rate: number | null
}
export interface HourRow extends RecordStats {
  hour: number
}
export interface MatchupGrid {
  pairs: (RecordStats & { my_character_id: number; opponent_character_id: number })[]
  by_control: (RecordStats & { my_character_id: number; opponent_input_type: number })[]
}

export interface PointSample {
  uploaded_at: number
  value: number
  result: number
  opponent_character_id: number
  my_character_id: number
}

export interface PointsResponse {
  point_type: 'lp' | 'mr'
  summary: RecordStats
  series: PointSample[]
  stats: {
    current: number | null
    change: number | null
    min: { value: number; at: number } | null
    max: { value: number; at: number } | null
    avg: number | null
  }
  by_opponent_character: WinRateRow[]
  streaks: { max_win_streak: number; max_lose_streak: number }
}

export interface CharacterUsage {
  season_id: number
  character_id: number
  battle_count: number
  win_count: number
  win_rate: number | null
  master_rating: number | null
  max_master_rating: number | null
  league_point: number | null
  league_rank: number | null
}

export interface ProfileSummary {
  short_id: number | null
  fighter_id: string | null
  home_name?: string | null
  favorite_character_id?: number | null
  play_counts?: { rank: number | null; casual: number | null; hub: number | null; custom: number | null }
  battle_stats?: Record<string, number | string>
}

export interface RankingEntry {
  label: string
  scope: 'region' | 'character' | 'all'
  character_id: number | null
  rank: number | null
  total: number | null
}

/** Highest MR in a phase for one character (live-monitor "Phase peak MR source"). */
export interface PhasePeak {
  peak_mr: number
  source: 'buckler' | 'matches'
}

export interface MonitorData {
  now: number
  phase: number | null
  session_start: number
  battle_type: number | null
  me: {
    short_id: number | null
    fighter_id: string | null
    character_id: number | null
    lp: number | null
    mr: number | null
    start_lp: number | null
    start_mr: number | null
    lp_delta: number | null
    mr_delta: number | null
    phase_peak?: PhasePeak | null
  }
  session: RecordStats & { max_win_streak: number; max_lose_streak: number }
  last_100: RecordStats & { character_id: number | null }
  matchup: (RecordStats & { my_character_id: number; opponent_character_id: number; phase: number | null }) | null
  vs_all: RecordStats & { my_character_id: number | null; phase: number | null }
  recent: RecentBattle[]
  opponent: {
    short_id: number
    name: string
    character_id: number
    input_type: number
    lp: number
    mr: number
    head_to_head: RecordStats
    profile: ProfileSummary | null
    character_usage: CharacterUsage[] | null
    profile_fetched_at: number | null
  } | null
  ranking: RankingEntry[] | null
  battle_stats: Record<string, number | string> | null
  profile_fetched_at: number | null
}

export interface SeasonList {
  current: number | null
  phases: { phase_id: number; start_at: number; end_at: number; closed: boolean; has_snapshot: boolean }[]
}

export interface SeasonDetail {
  phase_id: number
  snapshot: {
    type_id: number
    mode_id: number
    character_id: number
    league_point: number | null
    league_rank: number | null
    master_league: number | null
    master_rating: number | null
    master_rating_ranking: number | null
    peak_mr?: number | null
    peak_source?: PhasePeak['source'] | null
  }[]
  snapshot_source: string | null
  totals: RecordStats
  by_battle_type: (RecordStats & { battle_type: number })[]
  by_character: (RecordStats & { character_id: number })[]
}

export interface SettingsData {
  window: { width: number; height: number; x: number | null; y: number | null; maximized: boolean }
  monitor: { point_type: 'lp' | 'mr'; show_opponent_name: boolean; session_start: number | null; battle_type: number }
  sync: { interval_sec: number }
  filters: Record<string, Record<string, unknown>>
  nav: { panel_open: boolean; last_screen: string }
  update: { check_on_launch: boolean; skipped_version: string | null }
  /** theme: "system" follows the Windows light/dark app mode (Match Windows). */
  ui?: { theme: 'system' | 'night' | 'day' }
}

export interface ImportStatus {
  battle_count: number
  default_path: string | null
  last_import: { status: string; started_at: number; message: string | null; battles_added: number | null } | null
}

export interface ImportSummary {
  source_path: string
  backup_path: string
  short_id: number
  battles_in_source: number
  battles_added: number
  battles_skipped: number
  snapshots_in_source: number
  snapshots_added: number
  wins: number
  losses: number
  draws: number
  first_match_at: number | null
  last_match_at: number | null
  checks: string[]
}

export interface SyncStatus {
  state: 'disabled' | 'logged_out' | 'login_in_progress' | 'idle' | 'syncing' | 'error' | 'session_expired' | 'offline'
  logged_in: boolean
  fighter_id: string | null
  last_success_at: number | null
  last_error: string | null
  next_run_at: number | null
  message?: string | null
  progress?: number | null
}

export interface UpdateStatus {
  state: 'not_checked' | 'disabled' | 'checking' | 'up_to_date' | 'available' | 'failed'
  current: string
  latest: string | null
  url: string | null
  notes: string | null
  published_at: string | null
  checked_at: number | null
  error: string | null
  skipped_version: string | null
  /** In-app install (app-self-update); absent in older test fixtures. */
  can_self_update?: boolean
  self_update_reason?: string | null
  install?: InstallState
  last_update?: UpdateResult | null
  /** A failed update to report once, on the first launch after it. */
  failed_update?: UpdateResult | null
}

export interface InstallState {
  state: 'idle' | 'downloading' | 'verifying' | 'ready' | 'failed'
  version: string | null
  progress: { done: number; total: number | null } | null
  error: string | null
  error_kind: string | null
}

export interface UpdateResult {
  from: string
  to: string
  ok: boolean
  detail: string | null
  at: number
  url?: string
}

/** Where an online friend is (friends-list "Online status and location"). */
export type FriendLocation =
  | { kind: 'hub'; region: string | null; server: string | null }
  | { kind: 'room'; passcode: boolean }

export interface FriendRecord {
  total: RecordStats
  /** Battle type id (as a string key) -> record. */
  by_type: Record<string, RecordStats>
}

export interface Friend {
  short_id: number
  fighter_id: string
  platform: string | null
  online: boolean
  status_code: number | null
  /** Buckler's own status text, e.g. "Offline" or "Menu". */
  status_name: string
  location: FriendLocation | null
  /** Last *played*, epoch seconds - not last online. */
  last_play_at: number | null
  friend_since: number | null
  character_id: number | null
  character_name: string | null
  league_point: number | null
  master_rating: number | null
  /** The user's all-time record against this friend; null if never played. */
  record: FriendRecord | null
}

export interface FriendsResponse {
  state: 'ok' | 'logged_out' | 'session_expired' | 'disabled' | 'offline' | 'error'
  error: string | null
  /** When the shown list was fetched from Buckler (null if never). */
  fetched_at: number | null
  friends: Friend[]
}
