import type { Game, PastGame } from './api';
import { isMapSo, parseDivisionCode } from './divisions';
import { CURRENT_SEASON } from './supabase';

// Earlier seasons come from the view v_history_games (today: 2025-26, Girls 5th Gold only),
// plus playoff games JBL never posted (view v2_extra_games).

const startYear = (season: string) => parseInt(season.slice(0, 4), 10);

/** "2026-27" -> "2025-26" */
export function previousSeason(season = CURRENT_SEASON): string {
  const y = startYear(season) - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
}

export interface PastTeamSeason {
  season: string;
  league: string;
  games: PastGame[]; // Map-SO's games, newest first
}

/** Every past season and division Map-SO played in, newest first. */
export function mapSoSeasons(history: PastGame[]): PastTeamSeason[] {
  const out = new Map<string, PastTeamSeason>();
  for (const g of history) {
    if (!isMapSo(g.home) && !isMapSo(g.away)) continue;
    const key = `${g.season}|${g.league}`;
    if (!out.has(key)) out.set(key, { season: g.season, league: g.league, games: [] });
    out.get(key)!.games.push(g);
  }
  return [...out.values()].sort((a, b) => b.season.localeCompare(a.season) || a.league.localeCompare(b.league));
}

/** Map-SO's side of a past game. */
export function mapSoResult(g: PastGame) {
  const home = isMapSo(g.home);
  const us = home ? g.homeScore : g.awayScore;
  const them = home ? g.awayScore : g.homeScore;
  return {
    home,
    opponent: home ? g.away : g.home,
    us,
    them,
    result: (g.isTie ? 'T' : us > them ? 'W' : 'L') as 'W' | 'L' | 'T',
  };
}

/**
 * Last season's games between two teams of a current division. Teams move up a grade each year,
 * so this season's G6-Gold teams are compared with last season's girls 5th grade games.
 */
export function lastSeasonMeetings(history: PastGame[], league: string, a: string, b: string, season = CURRENT_SEASON): PastGame[] {
  const now = parseDivisionCode(league);
  if (!now) return [];
  const prev = previousSeason(season);
  const A = a.toLowerCase();
  const B = b.toLowerCase();
  return history.filter(g => {
    if (g.season !== prev) return false;
    const then = parseDivisionCode(g.league);
    if (!then || then.gender !== now.gender || then.grade !== now.grade - 1) return false;
    const teams = [g.home.toLowerCase(), g.away.toLowerCase()];
    return teams.includes(A) && teams.includes(B);
  });
}

export const isPlayoff = (g: PastGame) => g.kind === 'playoff';
export const isNonJbl = (g: PastGame) => g.kind === 'tournament';

/**
 * Non-JBL games in one season between two teams of a current division (only Map-SO's are on file).
 * Only the same Map-SO team's games count: same gender, and the grade it was in that season. Clubs use
 * the same team names in every division, so a girls game against Westfield Blue must not appear in a
 * boys preview against Westfield Blue.
 */
export function nonJblMeetings(games: PastGame[], season: string, league: string, a: string, b: string): PastGame[] {
  const now = parseDivisionCode(league);
  if (!now) return [];
  const grade = now.grade - (startYear(CURRENT_SEASON) - startYear(season));
  const A = a.toLowerCase();
  const B = b.toLowerCase();
  return games.filter(g => {
    const then = parseDivisionCode(g.league);
    if (g.season !== season || !then || then.gender !== now.gender || then.grade !== grade) return false;
    const teams = [g.home.toLowerCase(), g.away.toLowerCase()];
    return teams.includes(A) && teams.includes(B);
  });
}

/** Map-SO's wins and losses in a list of games. */
export function record(games: PastGame[]) {
  const r = games.map(mapSoResult);
  return { w: r.filter(x => x.result === 'W').length, l: r.filter(x => x.result === 'L').length, t: r.filter(x => x.result === 'T').length };
}

/** "Round 1" < "Round 2" < ... < "Final". */
const roundOrder = (round = '') => (round === 'Final' ? 99 : parseInt(round.replace(/\D/g, ''), 10) || 50);

/** Playoff games in the order they were played: Round 1 first. */
export const byRound = (games: PastGame[]) => [...games].sort((a, b) => roundOrder(a.round) - roundOrder(b.round) || a.date.localeCompare(b.date));

/** Map-SO's playoff record and how the run ended; null when there were no playoff games. */
export function playoffSummary(games: PastGame[]): { w: number; l: number; finish: 'Champions' | 'Runner-up' | null } | null {
  const played = games.filter(isPlayoff);
  if (!played.length) return null;
  const results = played.map(mapSoResult);
  const final = played.find(g => g.round === 'Final');
  return {
    w: results.filter(r => r.result === 'W').length,
    l: results.filter(r => r.result === 'L').length,
    finish: final ? (mapSoResult(final).result === 'W' ? 'Champions' : 'Runner-up') : null,
  };
}

/** A playoff game as a Game, for the game report page. JBL has no time for it, so it reads as noon. */
export function pastAsGame(g: PastGame): Game {
  return {
    id: g.id ?? '',
    league: g.league,
    start: new Date(+g.date.slice(0, 4), +g.date.slice(5, 7) - 1, +g.date.slice(8, 10), 12).getTime(),
    week: '',
    location: '',
    home: g.home,
    away: g.away,
    homeScore: g.homeScore,
    awayScore: g.awayScore,
    rawStatus: 'Final',
    isForfeit: false,
  };
}
