import { router } from 'expo-router';

import { Game, gameStatus } from './api';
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

/** Gyms where a team plays its home games, most used first. */
export function homeGyms(team: string, games: Game[]): string[] {
  const counts = new Map<string, number>();
  games.filter(g => g.home === team && g.location).forEach(g => counts.set(g.location, (counts.get(g.location) ?? 0) + 1));
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([loc]) => loc);
}
