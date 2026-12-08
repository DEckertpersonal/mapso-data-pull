import { router } from 'expo-router';

import { Game, gameStatus, Standing } from './api';
import { isMapSo } from './divisions';

/** Opens a team's page: Map-SO teams have their own page, every other team gets a profile. */
export function openTeam(league: string, name: string) {
  if (isMapSo(name)) router.push({ pathname: '/team/[league]', params: { league } });
  else router.push({ pathname: '/profile/[league]/[team]', params: { league, team: name } });
}

export interface TeamResult {
  game: Game;
  opponent: string;
  home: boolean;
  us: number;
  them: number;
  result: 'W' | 'L' | 'T';
}

/** One team's side of a game. */
export function sideOf(g: Game, team: string): Omit<TeamResult, 'result'> & { result: TeamResult['result'] | null } {
  const home = g.home === team;
  const us = home ? g.homeScore : g.awayScore;
  const them = home ? g.awayScore : g.homeScore;
  const final = gameStatus(g) === 'final';
  return {
    game: g,
    opponent: home ? g.away : g.home,
    home,
    us,
    them,
    result: final ? (us > them ? 'W' : us < them ? 'L' : 'T') : null,
  };
}

export interface RankedStat {
  label: string;
  value: string;
  rank: number | null; // 1 = best in the division
  of: number;
}

const perGame = (n: number, gp: number) => (gp > 0 ? n / gp : null);
const winPct = (s: Standing) => (s.gp > 0 ? (s.wins + s.tie / 2) / s.gp : null);

/** Rank of `mine` among `all` (1 = best). Teams without a value are left out. */
function rankOf(mine: number | null, all: (number | null)[], higherIsBetter: boolean): number | null {
  if (mine == null) return null;
  const vals = all.filter((v): v is number => v != null);
  return 1 + vals.filter(v => (higherIsBetter ? v > mine : v < mine)).length;
}

/** Average winning percentage of the opponents a team has already played. */
function strengthOfSchedule(team: string, games: Game[], table: Standing[]): number | null {
  const byName = new Map(table.map(s => [s.team, s]));
  const opps = games
    .filter(g => (g.home === team || g.away === team) && gameStatus(g) === 'final')
    .map(g => byName.get(g.home === team ? g.away : g.home))
    .map(s => (s ? winPct(s) : null))
    .filter((v): v is number => v != null);
  return opps.length ? opps.reduce((a, b) => a + b, 0) / opps.length : null;
}

/** Season numbers for one team, each ranked within the division. */
export function rankedStats(team: string, games: Game[], table: Standing[]): RankedStat[] {
  const me = table.find(s => s.team === team);
  if (!me || me.gp === 0) return [];
  const played = table.filter(s => s.gp > 0);
  const of = played.length;
  const fmt = (n: number | null, digits = 1) => (n == null ? '--' : n.toFixed(digits));
  const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
  const sos = (t: string) => strengthOfSchedule(t, games, table);
  const mySos = sos(team);
  return [
    { label: 'Points per game', value: fmt(perGame(me.pf, me.gp)), rank: rankOf(perGame(me.pf, me.gp), played.map(s => perGame(s.pf, s.gp)), true), of },
    { label: 'Allowed per game', value: fmt(perGame(me.pa, me.gp)), rank: rankOf(perGame(me.pa, me.gp), played.map(s => perGame(s.pa, s.gp)), false), of },
    { label: 'Point difference', value: signed(me.diff), rank: rankOf(me.diff, played.map(s => s.diff), true), of },
    {
      label: 'Strength of schedule',
      value: mySos == null ? '--' : `${Math.round(mySos * 100)}%`,
      rank: rankOf(mySos, played.map(s => sos(s.team)), true),
      of,
    },
  ];
}

/** Gyms where a team plays its home games, most used first. */
export function homeGyms(team: string, games: Game[]): string[] {
  const counts = new Map<string, number>();
  games.filter(g => g.home === team && g.location).forEach(g => counts.set(g.location, (counts.get(g.location) ?? 0) + 1));
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([loc]) => loc);
}
