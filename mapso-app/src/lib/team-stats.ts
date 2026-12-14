// The Standings stat columns (G through RPI), shared by Standings, Home, team pages and game previews.

import type { Game, Standing } from './api';
import { teamRatings, type TeamRating } from './ratings';

export type StatRow = Standing & { rating?: TeamRating };

export interface StatCol {
  key: string;
  /** Long name, for lists. */
  name: string;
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
  { key: 'G', name: 'Games', width: 28, value: r => r.gp, text: r => String(r.gp), neutral: true },
  { key: 'W', name: 'Wins', width: 28, value: r => r.wins, text: r => String(r.wins) },
  { key: 'L', name: 'Losses', width: 28, value: r => r.loss, text: r => String(r.loss), lowFirst: true },
  { key: 'PTS', name: 'Standings points', width: 40, value: r => r.points, text: r => String(r.points), bold: true },
  { key: '%PTS', name: '% of possible points', width: 50, value: r => (r.gp ? r.points / (3 * r.gp) : null), text: r => (r.gp ? `${Math.round((100 * r.points) / (3 * r.gp))}%` : DASH) },
  { key: 'PF', name: 'Points for', width: 42, value: r => r.pf, text: r => String(r.pf) },
  { key: 'PA', name: 'Points against', width: 42, value: r => r.pa, text: r => String(r.pa), lowFirst: true },
  { key: 'DIF', name: 'Point differential', width: 46, value: r => r.pf - r.pa, text: r => signed(r.pf - r.pa, 0) },
  { key: 'PF/G', name: 'Points per game', width: 48, value: r => per(r.pf, r), text: r => fixed(per(r.pf, r)) },
  { key: 'PA/G', name: 'Allowed per game', width: 48, value: r => per(r.pa, r), text: r => fixed(per(r.pa, r)), lowFirst: true },
  { key: 'DIF/G', name: 'Differential per game', width: 54, value: r => per(r.pf - r.pa, r), text: r => signed(per(r.pf - r.pa, r)) },
  { key: 'SOS', name: 'Strength of schedule', width: 50, value: r => r.rating?.sos ?? null, text: r => signed(r.rating?.sos ?? null) },
  { key: 'SRS', name: 'Simple Rating System', width: 52, value: r => r.rating?.srs ?? null, text: r => signed(r.rating?.srs ?? null) },
  { key: 'SR20', name: 'SRS, blowouts capped', width: 52, value: r => r.rating?.sr20 ?? null, text: r => signed(r.rating?.sr20 ?? null) },
  { key: 'xW%', name: 'Expected win %', width: 58, value: r => r.rating?.xw ?? null, text: r => (r.rating?.xw == null ? DASH : `${(100 * r.rating.xw).toFixed(1)}%`) },
  { key: 'RPI', name: 'Rating Percentage Index', width: 50, value: r => r.rating?.rpi ?? null, text: r => (r.rating?.rpi == null ? DASH : r.rating.rpi.toFixed(3).replace(/^0/, '')) },
];

/** Standings rows (official order) with each team's ratings attached. */
export function statRows(table: Standing[], games: Game[]): StatRow[] {
  const ratings = teamRatings(games.filter(g => g.rawStatus.toLowerCase() === 'final'));
  return table.map(s => ({ ...s, rating: ratings.get(s.team.toLowerCase()) }));
}

/** Rank among teams that have played (1 = best; equal values share a rank). Null for G or no value. */
export function statRank(col: StatCol, row: StatRow, rows: StatRow[]): { rank: number; of: number } | null {
  const v = col.value(row);
  if (col.neutral || v === null || row.gp === 0) return null;
  const vals = rows.filter(r => r.gp > 0).map(col.value).filter((x): x is number => x !== null);
  const better = vals.filter(x => (col.lowFirst ? x < v : x > v) && Math.abs(x - v) > 1e-9).length;
  return { rank: better + 1, of: vals.length };
}

/** Which of two rows leads in a column: -1 first, 1 second, 0 tie / not comparable. */
export function statLeader(col: StatCol, a?: StatRow, b?: StatRow): -1 | 0 | 1 {
  if (col.neutral || !a || !b || a.gp === 0 || b.gp === 0) return 0;
  const va = col.value(a);
  const vb = col.value(b);
  if (va === null || vb === null || Math.abs(va - vb) < 1e-9) return 0;
  return (va > vb) !== !!col.lowFirst ? -1 : 1;
}
