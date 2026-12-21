import type { FlowPoint, GameReport, TeamTotals } from './report';
import { isMapSo } from './divisions';
import { CURRENT_SEASON, supabase } from './supabase';
import { placeOf } from './team-stats';
import { dayKey, parseGameDateTime } from './time';

// Read-only queries against the same views the website uses. Every per-division query
// filters by League + Season (Supabase returns at most 1,000 rows per request).

export interface ClubTeam {
  league: string;
  wins: number;
  loss: number;
  tie: number;
  points: number;
  rank: number;
  /** Another team in the division has the same points ("T-1st"). */
  tied: boolean;
  teams: number;
}

export type GameStatus = 'final' | 'pending' | 'upcoming' | 'cancelled';

export interface Game {
  id: string;
  league: string;
  start: number; // epoch ms (local time)
  week: string;
  location: string;
  home: string;
  away: string;
  homeScore: number;
  awayScore: number;
  rawStatus: string;
  isForfeit: boolean;
}

export interface Standing {
  team: string; // clean name, e.g. "Map-SO", "Chatham Blue"
  gp: number;
  wins: number;
  loss: number;
  tie: number;
  points: number;
  pf: number;
  pa: number;
  diff: number;
  streak: string;
  winPct: string;
}

export interface Venue {
  location: string;
  shortName: string;
  facility: string;
}

const num = (v: unknown) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
};
const str = (v: unknown) => (v == null ? '' : String(v));

/** Final, score pending (should be over, no score yet), upcoming or cancelled. */
export function gameStatus(g: Game, now = Date.now()): GameStatus {
  const s = g.rawStatus.toLowerCase();
  if (s === 'final') return 'final';
  if (/cancel|postpon/.test(s)) return 'cancelled';
  // Games run about 75 minutes; same 2-hour rule as the website.
  if (now > g.start + 2 * 3600 * 1000) return 'pending';
  return 'upcoming';
}

export async function fetchClubTeams(): Promise<ClubTeam[]> {
  // Place and team count come from the standings (points, ties shared), the same rule as Home and
  // game previews; the view's own rank breaks ties and counts JBL's "Team" heading row as a team.
  const [club, table] = await Promise.all([
    supabase.from('v2_club_teams').select('League,Wins,Loss,Tie,Points,Rank,Teams').eq('Season', CURRENT_SEASON),
    supabase.from('v2_standings').select('League,Team_Clean,GP,Wins,Points').eq('Season', CURRENT_SEASON),
  ]);
  if (club.error) throw new Error(club.error.message);
  if (table.error) throw new Error(table.error.message);
  const byLeague = new Map<string, { team: string; gp: number; points: number }[]>();
  for (const r of (table.data ?? []).filter(isTeamRow)) {
    const league = str(r.League);
    if (!byLeague.has(league)) byLeague.set(league, []);
    byLeague.get(league)!.push({ team: str(r.Team_Clean), gp: num(r.GP), points: num(r.Points) });
  }
  return (club.data ?? []).map((r: Record<string, unknown>) => {
    const league = str(r.League);
    const rows = byLeague.get(league) ?? [];
    const us = rows.find(x => isMapSo(x.team));
    const place = us ? placeOf(rows, us.team) : null;
    return {
      league,
      wins: num(r.Wins),
      loss: num(r.Loss),
      tie: num(r.Tie),
      points: num(r.Points),
      rank: place?.rank ?? num(r.Rank),
      tied: place?.tied ?? false,
      teams: rows.length || num(r.Teams),
    };
  });
}

/** Every game in one division (both Map-SO and other teams). */
export async function fetchDivisionGames(league: string, season = CURRENT_SEASON): Promise<Game[]> {
  const { data, error } = await supabase
    .from('v2_schedule')
    .select('*')
    .eq('League', league)
    .eq('Season', season);
  if (error) throw new Error(error.message);
  return (data ?? [])
    .map((r: Record<string, unknown>): Game | null => {
      const start = parseGameDateTime(str(r.Date), str(r.Time));
      if (!start || !str(r['Home Team']) || !str(r['Visiting Team'])) return null;
      const hs = num(r['Home Score']);
      const as = num(r['Visiting Score']);
      return {
        id: str(r['Game ID']),
        league,
        start: start.getTime(),
        week: str(r['Week of Season']),
        location: str(r.Location),
        home: str(r['Home Team']),
        away: str(r['Visiting Team']),
        homeScore: hs,
        awayScore: as,
        rawStatus: str(r.Game_Status),
        isForfeit: str(r.Game_Status).toLowerCase() === 'final' && hs + as === 2,
      };
    })
    .filter((g): g is Game => g !== null)
    .sort((a, b) => a.start - b.start);
}

/** Every Map-SO game across all 13 divisions (~180 a season). */
export async function fetchClubGames(): Promise<Game[]> {
  const { data, error } = await supabase
    .from('v2_club_games')
    .select('*')
    .eq('Season', CURRENT_SEASON);
  if (error) throw new Error(error.message);
  return (data ?? [])
    .map((r: Record<string, unknown>): Game | null => {
      const start = parseGameDateTime(str(r.Start) || str(r['Date ISO']));
      const opponent = str(r.Opponent).replace(/^\s*(?:vs\.?|@)\s+/i, '');
      if (!start || !opponent) return null;
      const isHome = str(r['Home/Away']).toLowerCase() === 'home';
      const us = num(r['Map-SO Score']);
      const them = num(r['Opponent Score']);
      return {
        id: str(r['Game ID']),
        league: str(r.League),
        start: start.getTime(),
        week: str(r['Week of Season']),
        location: str(r.Location),
        home: isHome ? 'Map-SO' : opponent,
        away: isHome ? opponent : 'Map-SO',
        homeScore: isHome ? us : them,
        awayScore: isHome ? them : us,
        rawStatus: str(r.Game_Status),
        isForfeit: /^(true|1)$/i.test(str(r['Is Forfeit'])),
      };
    })
    .filter((g): g is Game => g !== null)
    .sort((a, b) => a.start - b.start);
}

/**
 * JBL's standings page repeats its heading row inside the table, and the sync stores it as a team
 * called "Team" with no games. Leave it out.
 */
const isTeamRow = (r: Record<string, unknown>) => !(str(r.Team_Clean).trim().toLowerCase() === 'team' && num(r.GP ?? r.Wins) === 0);

export async function fetchStandings(league: string, season = CURRENT_SEASON): Promise<Standing[]> {
  const { data, error } = await supabase
    .from('v2_standings')
    .select('Team_Clean,GP,Wins,Loss,Tie,Points,PF,PA,Diff,Streak,"Win %"')
    .eq('League', league)
    .eq('Season', season);
  if (error) throw new Error(error.message);
  return (data ?? [])
    .filter(isTeamRow)
    .map((r: Record<string, unknown>) => ({
      team: str(r.Team_Clean),
      gp: num(r.GP),
      wins: num(r.Wins),
      loss: num(r.Loss),
      tie: num(r.Tie),
      points: num(r.Points),
      pf: num(r.PF),
      pa: num(r.PA),
      diff: num(r.Diff),
      streak: str(r.Streak) === 'TBD' ? '' : str(r.Streak),
      winPct: str(r['Win %']),
    }))
    .sort((a, b) => b.points - a.points || b.wins - a.wins || b.diff - a.diff || a.team.localeCompare(b.team));
}

/** One team's current record, for every division at once. */
export interface TeamRecord {
  league: string;
  team: string; // Team_Clean, same as the schedule's team names
  wins: number;
  loss: number;
  tie: number;
}

export async function fetchRecords(season = CURRENT_SEASON): Promise<TeamRecord[]> {
  const { data, error } = await supabase
    .from('v2_standings')
    .select('League,Team_Clean,Wins,Loss,Tie')
    .eq('Season', season);
  if (error) throw new Error(error.message);
  return (data ?? []).filter(isTeamRow).map((r: Record<string, unknown>) => ({
    league: str(r.League),
    team: str(r.Team_Clean),
    wins: num(r.Wins),
    loss: num(r.Loss),
    tie: num(r.Tie),
  }));
}

export async function fetchVenues(): Promise<Venue[]> {
  const { data, error } = await supabase.from('ref_venues').select('location,short_name_alt,facility');
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: Record<string, unknown>) => ({
    location: str(r.location),
    shortName: str(r.short_name_alt),
    facility: str(r.facility),
  }));
}

/** Names from the hand-made ref_teams table, for one season. */
export interface TeamNames {
  league: string;
  name: string;    // clean name as the schedule writes it, e.g. "Newark - N Star Acad"
  compact: string; // short_name_alt, e.g. "Newark Star", "Madison-M"
  town: string;    // e.g. "Newark"
}

export async function fetchTeamNames(season = CURRENT_SEASON): Promise<TeamNames[]> {
  const { data, error } = await supabase
    .from('ref_teams')
    .select('league,short_name,short_name_alt,town_name')
    .eq('season', season);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: Record<string, unknown>) => ({
    league: str(r.league),
    name: str(r.short_name),
    compact: str(r.short_name_alt),
    town: str(r.town_name),
  }));
}

/**
 * A completed game from an earlier season: JBL's (view v_history_games), plus playoff games
 * JBL never posted (view v2_extra_games), which carry their round and report ID.
 */
export interface PastGame {
  season: string; // "2025-26"
  league: string; // "G5-Gold"
  date: string;   // "2025-12-17"
  home: string;
  away: string;
  homeScore: number;
  awayScore: number;
  isTie: boolean;
  isForfeit: boolean;
  /** Missing in data saved by earlier versions: treat as "league". */
  kind?: 'league' | 'playoff' | 'tournament';
  round?: string; // "Round 1" ... "Final"
  id?: string;    // playoff and tournament games: the Game ID
  hasReport?: boolean; // tournament games: false when only the score is known
}

export async function fetchHistory(): Promise<PastGame[]> {
  const [jbl, extra] = await Promise.all([
    supabase.from('v_history_games').select('*').limit(1000),
    supabase.from('v2_extra_games').select('*').eq('game_type', 'playoff').neq('season', CURRENT_SEASON),
  ]);
  if (jbl.error) throw new Error(jbl.error.message);
  // Playoff games are extra: if their view does not exist, last season still shows JBL's games.
  // Any other error fails the request, so a weak connection keeps the saved copy that has them.
  if (extra.error && !['42P01', 'PGRST205'].includes(extra.error.code)) throw new Error(extra.error.message);
  const playoffs = (extra.error ? [] : extra.data ?? []).map((r: Record<string, unknown>): PastGame => ({
    season: str(r.season),
    league: str(r.league),
    date: str(r.game_date),
    home: str(r.home),
    away: str(r.away),
    homeScore: num(r.home_score),
    awayScore: num(r.away_score),
    isTie: num(r.home_score) === num(r.away_score),
    isForfeit: false,
    kind: 'playoff',
    round: str(r.round),
    id: str(r.game_id),
  }));
  return [...(jbl.data ?? [])
    .map((r: Record<string, unknown>): PastGame => ({
      season: str(r.Season),
      league: str(r.League),
      date: str(r.Date),
      home: str(r['Home Team']),
      away: str(r['Visiting Team']),
      homeScore: num(r['Home Score']),
      awayScore: num(r['Visiting Score']),
      isTie: /^yes$/i.test(str(r['Is Tie'])),
      isForfeit: /^yes$/i.test(str(r['Is Forfeit'])),
      kind: 'league',
    })), ...playoffs]
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** Map-SO's non-JBL games (tournaments), every season, newest first (view v2_extra_games). */
export async function fetchNonJblGames(): Promise<PastGame[]> {
  const { data, error } = await supabase.from('v2_extra_games').select('*').eq('game_type', 'tournament');
  if (error) throw new Error(error.message);
  return (data ?? [])
    .map((r: Record<string, unknown>): PastGame => ({
      season: str(r.season),
      league: str(r.league),
      date: str(r.game_date),
      home: str(r.home),
      away: str(r.away),
      homeScore: num(r.home_score),
      awayScore: num(r.away_score),
      isTie: num(r.home_score) === num(r.away_score),
      isForfeit: false,
      kind: 'tournament',
      id: str(r.game_id),
      hasReport: r.has_report === true,
    }))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id!.localeCompare(a.id!));
}

/** Earlier seasons' games that have a report: pastGameKey -> Game ID. */
export async function fetchPastReportIds(): Promise<Record<string, string>> {
  const reports = await supabase.from('v2_report_games').select('season,league,game_id').neq('season', CURRENT_SEASON);
  if (reports.error) throw new Error(reports.error.message);
  const rows = reports.data ?? [];
  const divisions = [...new Map(rows.map(r => [`${r.season}|${r.league}`, r])).values()];
  const out: Record<string, string> = {};
  for (const { season, league } of divisions) {
    const ids = new Set(rows.filter(r => r.season === season && r.league === league).map(r => str(r.game_id)));
    for (const g of await fetchDivisionGames(league, season)) {
      if (ids.has(g.id)) out[pastGameKey({ season, league, date: dayKey(new Date(g.start)), home: g.home, away: g.away })] = g.id;
    }
  }
  return out;
}

export const pastGameKey = (g: Pick<PastGame, 'season' | 'league' | 'date' | 'home' | 'away'>) =>
  [g.season, g.league, g.date, g.home, g.away].join('|').toLowerCase();

/** Every game report in a division and season. Team totals only. */
export async function fetchReports(league: string, season = CURRENT_SEASON): Promise<GameReport[]> {
  const read = (view: string) => supabase.from(view).select('*').eq('league', league).eq('season', season);
  const [games, periods, totals] = await Promise.all([
    read('v2_report_games'),
    read('v2_report_periods').order('period_number'),
    read('v2_report_team_totals'),
  ]);
  const error = games.error ?? periods.error ?? totals.error;
  if (error) throw new Error(error.message);
  const maybe = (v: unknown) => (v == null ? null : num(v));
  const side = (gameId: unknown, which: string): TeamTotals | null => {
    const r: Record<string, unknown> | undefined = totals.data?.find(x => x.game_id === gameId && x.side === which);
    if (!r) return null;
    return {
      pts: num(r.pts), fgm: num(r.fgm), fga: num(r.fga), threePm: num(r.three_pm), threePa: num(r.three_pa),
      ftm: num(r.ftm), fta: num(r.fta), oreb: num(r.oreb), dreb: num(r.dreb), reb: num(r.reb),
      tov: num(r.tov), pf: num(r.pf), ast: maybe(r.ast), stl: maybe(r.stl), blk: maybe(r.blk),
    };
  };
  return (games.data ?? []).flatMap((g: Record<string, unknown>): GameReport[] => {
    const us = side(g.game_id, 'mapso');
    const them = side(g.game_id, 'opponent');
    if (!us || !them) return [];
    return [{
      gameId: str(g.game_id),
      gameType: g.game_type === 'playoff' || g.game_type === 'tournament' ? g.game_type : 'league',
      periodType: g.period_type === 'half' ? 'half' : 'quarter',
      periods: (periods.data ?? []).filter(p => p.game_id === g.game_id).map(p => ({ us: num(p.mapso_points), them: num(p.opponent_points) })),
      us,
      them,
      leadChanges: num(g.lead_changes),
      ties: num(g.ties),
      ourLargestLead: num(g.largest_mapso_lead),
      theirLargestLead: num(g.largest_opponent_lead),
    }];
  });
}

/** The running score of one game, in order. */
export async function fetchScoreFlow(league: string, gameId: string, season = CURRENT_SEASON): Promise<FlowPoint[]> {
  const { data, error } = await supabase
    .from('v2_report_score_flow')
    .select('progress,mapso_score,opponent_score')
    .eq('league', league)
    .eq('season', season)
    .eq('game_id', gameId)
    .order('flow_sequence');
  if (error) throw new Error(error.message);
  return (data ?? []).map(r => ({ x: num(r.progress), us: num(r.mapso_score), them: num(r.opponent_score) }));
}
