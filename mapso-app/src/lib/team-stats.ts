// The Standings stat columns (G through RPI), shared by Standings, Home, team pages and game previews.

import type { Game, Standing } from './api';
import { ordinal } from './divisions';
import { teamRatings, type TeamRating } from './ratings';

export type StatRow = Standing & { rating?: TeamRating };

export const STAT_GROUPS = ['Record', 'Totals', 'Per game', 'Ratings'] as const;
export type StatGroup = (typeof STAT_GROUPS)[number];

export interface StatCol {
  key: string;
  /** Long name, for the data dictionary. */
  name: string;
  /** Name inside its group, for lists on a phone ("Points" under "Per game"). */
  short: string;
  group: StatGroup;
  width: number;
  value: (r: StatRow) => number | null;
  text: (r: StatRow) => string;
  bold?: boolean;
  /** Lower is better (L, PA, PA/G). */
  lowFirst?: boolean;
  /** Not better or worse either way (G). */
  neutral?: boolean;
}

const DASH = '--';
const per = (n: number, r: StatRow) => (r.gp ? n / r.gp : null);
const fixed = (v: number | null, d = 1) => (v === null ? DASH : v.toFixed(d));
/** "+5.2", "-3.0", "0.0" (never "-0.0"). */
const signed = (v: number | null, d = 1) => {
  if (v === null) return DASH;
  const s = v.toFixed(d);
  return Number(s) === 0 ? (0).toFixed(d) : Number(s) > 0 ? `+${s}` : s;
};

export const STAT_COLS: StatCol[] = [
  { key: 'G', name: 'Games', short: 'Games', group: 'Record', width: 28, value: r => r.gp, text: r => String(r.gp), neutral: true },
  { key: 'W', name: 'Wins', short: 'Wins', group: 'Record', width: 28, value: r => r.wins, text: r => String(r.wins) },
  { key: 'L', name: 'Losses', short: 'Losses', group: 'Record', width: 28, value: r => r.loss, text: r => String(r.loss), lowFirst: true },
  { key: 'PTS', name: 'Standings points', short: 'Standings points', group: 'Record', width: 40, value: r => r.points, text: r => String(r.points), bold: true },
  { key: '%PTS', name: '% of possible points', short: '% of possible points', group: 'Record', width: 50, value: r => (r.gp ? r.points / (3 * r.gp) : null), text: r => (r.gp ? `${Math.round((100 * r.points) / (3 * r.gp))}%` : DASH) },
  { key: 'PF', name: 'Points for', short: 'Points for', group: 'Totals', width: 42, value: r => r.pf, text: r => String(r.pf) },
  { key: 'PA', name: 'Points against', short: 'Points against', group: 'Totals', width: 42, value: r => r.pa, text: r => String(r.pa), lowFirst: true },
  { key: 'DIF', name: 'Point differential', short: 'Differential', group: 'Totals', width: 46, value: r => r.pf - r.pa, text: r => signed(r.pf - r.pa, 0) },
  { key: 'PF/G', name: 'Points per game', short: 'Points', group: 'Per game', width: 48, value: r => per(r.pf, r), text: r => fixed(per(r.pf, r)) },
  { key: 'PA/G', name: 'Allowed per game', short: 'Allowed', group: 'Per game', width: 48, value: r => per(r.pa, r), text: r => fixed(per(r.pa, r)), lowFirst: true },
  { key: 'DIF/G', name: 'Differential per game', short: 'Differential', group: 'Per game', width: 54, value: r => per(r.pf - r.pa, r), text: r => signed(per(r.pf - r.pa, r)) },
  { key: 'SOS', name: 'Strength of schedule', short: 'Strength of schedule', group: 'Ratings', width: 50, value: r => r.rating?.sos ?? null, text: r => signed(r.rating?.sos ?? null) },
  { key: 'SRS', name: 'Simple Rating System', short: 'SRS', group: 'Ratings', width: 52, value: r => r.rating?.srs ?? null, text: r => signed(r.rating?.srs ?? null) },
  { key: 'SR20', name: 'SRS, blowouts capped', short: 'SRS, capped at 20', group: 'Ratings', width: 52, value: r => r.rating?.sr20 ?? null, text: r => signed(r.rating?.sr20 ?? null) },
  { key: 'xW%', name: 'Expected win %', short: 'Expected win %', group: 'Ratings', width: 58, value: r => r.rating?.xw ?? null, text: r => (r.rating?.xw == null ? DASH : `${(100 * r.rating.xw).toFixed(1)}%`) },
  { key: 'RPI', name: 'Rating Percentage Index', short: 'RPI', group: 'Ratings', width: 50, value: r => r.rating?.rpi ?? null, text: r => (r.rating?.rpi == null ? DASH : r.rating.rpi.toFixed(3).replace(/^0/, '')) },
];

/** Standings rows (official order) with each team's ratings attached. */
export function statRows(table: Standing[], games: Game[]): StatRow[] {
  const ratings = teamRatings(games.filter(g => g.rawStatus.toLowerCase() === 'final'));
  return table.map(s => ({ ...s, rating: ratings.get(s.team.toLowerCase()) }));
}

/**
 * Rank among teams that have played (1 = best). Teams that show the same value share a rank, and
 * the next team counts everyone ahead of it: two teams tied for 1st, then 3rd. `tied` says another
 * team shares the rank ("T-1st"). Values are compared as shown, so 42.4 and 42.4 tie even if the
 * unrounded averages differ. Null for G or no value.
 */
export function statRank(col: StatCol, row: StatRow, rows: StatRow[]): { rank: number; of: number; tied: boolean } | null {
  const v = col.value(row);
  if (col.neutral || v === null || row.gp === 0) return null;
  const shown = col.text(row);
  const others = rows.filter(r => r.gp > 0 && r !== row && col.value(r) !== null);
  const same = others.filter(r => col.text(r) === shown);
  const better = others.filter(r => {
    const x = col.value(r)!;
    return col.text(r) !== shown && (col.lowFirst ? x < v : x > v);
  });
  return { rank: better.length + 1, of: others.length + 1, tied: same.length > 0 };
}

/** Which of two rows leads in a column: -1 first, 1 second, 0 tie / not comparable. */
export function statLeader(col: StatCol, a?: StatRow, b?: StatRow): -1 | 0 | 1 {
  if (col.neutral || !a || !b || a.gp === 0 || b.gp === 0) return 0;
  const va = col.value(a);
  const vb = col.value(b);
  if (va === null || vb === null || Math.abs(va - vb) < 1e-9) return 0;
  return (va > vb) !== !!col.lowFirst ? -1 : 1;
}

/**
 * A team's place by standings points: 1 + the teams with more points, among teams that have played.
 * Teams with the same points share a place ("T-1st"), and the next team counts everyone ahead of it
 * (two tied for 1st, then 3rd). Null before the team's first game. Used everywhere a place is shown
 * (Home, team pages, game previews, the Map-SO tab), so they always agree.
 */
export function placeOf(table: { team: string; gp: number; points: number }[], team: string): { rank: number; tied: boolean; text: string } | null {
  const me = table.find(s => s.team.toLowerCase() === team.toLowerCase());
  if (!me || me.gp === 0) return null;
  const played = table.filter(s => s.gp > 0 && s !== me);
  const rank = played.filter(s => s.points > me.points).length + 1;
  const tied = played.some(s => s.points === me.points);
  return { rank, tied, text: `${tied ? 'T-' : ''}${ordinal(rank)}` };
}

/** placeOf as text ("T-1st"), or null before the team's first game. */
export const placeByPoints = (table: { team: string; gp: number; points: number }[], team: string) => placeOf(table, team)?.text ?? null;
