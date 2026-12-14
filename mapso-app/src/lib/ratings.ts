// Team ratings for one division, from its Final games.
// Definitions: ~/Desktop/HANDOFF_team-ratings.md (section 3). Forfeits count for wins and losses
// (RPI) but not for points or margins (xW%, SRS, SR20, SOS). Ties are half a win.

export interface RatingGame {
  home: string;
  away: string;
  homeScore: number;
  awayScore: number;
  isForfeit: boolean;
}

export interface TeamRating {
  sos: number | null;
  srs: number | null;
  sr20: number | null;
  xw: number | null; // 0-1
  rpi: number | null; // 0-1
}

const key = (s: string) => s.toLowerCase();

/** Least-squares margin ratings (sum to 0), by damped iteration. Also returns each team's MOV. */
function solve(games: RatingGame[], cap: number) {
  const opps = new Map<string, string[]>();
  const margin = new Map<string, number>();
  const add = (a: string, b: string, m: number) => {
    opps.set(a, [...(opps.get(a) ?? []), b]);
    margin.set(a, (margin.get(a) ?? 0) + Math.max(-cap, Math.min(cap, m)));
  };
  for (const g of games) {
    if (g.isForfeit) continue;
    const h = key(g.home);
    const a = key(g.away);
    add(h, a, g.homeScore - g.awayScore);
    add(a, h, g.awayScore - g.homeScore);
  }
  const teams = [...opps.keys()];
  const mov = new Map(teams.map(t => [t, margin.get(t)! / opps.get(t)!.length]));
  let r = new Map(teams.map(t => [t, 0]));
  for (let i = 0; i < 2000; i++) {
    const next = new Map<string, number>();
    for (const t of teams) {
      const o = opps.get(t)!;
      const sos = o.reduce((n, x) => n + r.get(x)!, 0) / o.length;
      next.set(t, 0.5 * r.get(t)! + 0.5 * (mov.get(t)! + sos));
    }
    const avg = teams.reduce((n, t) => n + next.get(t)!, 0) / (teams.length || 1);
    let change = 0;
    for (const t of teams) {
      const v = next.get(t)! - avg;
      change = Math.max(change, Math.abs(v - r.get(t)!));
      next.set(t, v);
    }
    r = next;
    if (change < 1e-6) break;
  }
  return { rating: r, mov };
}

/** RPI = 25% own win %, 50% opponents' win % (without their games against this team), 25% opponents' OWP. */
function rpi(games: RatingGame[]) {
  // Per team: list of [opponent, result 1 / 0.5 / 0].
  const log = new Map<string, [string, number][]>();
  const add = (a: string, b: string, res: number) => log.set(a, [...(log.get(a) ?? []), [b, res]]);
  for (const g of games) {
    const h = key(g.home);
    const a = key(g.away);
    const res = g.homeScore > g.awayScore ? 1 : g.homeScore < g.awayScore ? 0 : 0.5;
    add(h, a, res);
    add(a, h, 1 - res);
  }
  const wp = (team: string, without?: string) => {
    const l = (log.get(team) ?? []).filter(([o]) => o !== without);
    return l.length ? l.reduce((n, [, r]) => n + r, 0) / l.length : null;
  };
  const owp = new Map<string, number>();
  for (const [team, l] of log) {
    const v = l.map(([o]) => wp(o, team)).filter((x): x is number => x !== null);
    owp.set(team, v.length ? v.reduce((n, x) => n + x, 0) / v.length : 0);
  }
  const out = new Map<string, number>();
  for (const [team, l] of log) {
    const oowp = l.reduce((n, [o]) => n + (owp.get(o) ?? 0), 0) / l.length;
    out.set(team, 0.25 * wp(team)! + 0.5 * owp.get(team)! + 0.25 * oowp);
  }
  return out;
}

/** Ratings keyed by lower-case team name. Teams with no Final games are missing (show "--"). */
export function teamRatings(finals: RatingGame[]): Map<string, TeamRating> {
  const full = solve(finals, Infinity);
  const capped = solve(finals, 20);
  const r = rpi(finals);
  const pts = new Map<string, [number, number]>();
  for (const g of finals) {
    if (g.isForfeit) continue;
    for (const [t, f, a] of [[g.home, g.homeScore, g.awayScore], [g.away, g.awayScore, g.homeScore]] as const) {
      const p = pts.get(key(t)) ?? [0, 0];
      pts.set(key(t), [p[0] + f, p[1] + a]);
    }
  }
  const out = new Map<string, TeamRating>();
  for (const team of r.keys()) {
    const srs = full.rating.get(team);
    const p = pts.get(team);
    const e = 3.5;
    out.set(team, {
      srs: srs ?? null,
      sos: srs !== undefined ? srs - full.mov.get(team)! : null,
      sr20: capped.rating.get(team) ?? null,
      xw: p && p[0] + p[1] > 0 ? p[0] ** e / (p[0] ** e + p[1] ** e) : null,
      rpi: r.get(team) ?? null,
    });
  }
  return out;
}
