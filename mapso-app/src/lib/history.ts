import { PastGame } from './api';
import { isMapSo, parseDivisionCode } from './divisions';
import { CURRENT_SEASON } from './supabase';

// Earlier seasons come from the view v_history_games (today: 2025-26, Girls 5th Gold only).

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
