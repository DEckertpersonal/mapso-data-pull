// Post Game Report: types and the numbers behind it. Team stats only, nothing about players.

/** The one division with scorebook data this season. */
export const REPORT_LEAGUE = 'G6-Gold';

export interface TeamTotals {
  pts: number;
  fgm: number;
  fga: number;
  threePm: number;
  threePa: number;
  ftm: number;
  fta: number;
  oreb: number;
  dreb: number;
  reb: number;
  tov: number;
  pf: number;
  /** Not recorded for opponents. */
  ast: number | null;
  stl: number | null;
  blk: number | null;
}

export interface GameReport {
  gameId: string;
  /** League, playoff or tournament. Missing in saved data and before supabase/19: treat as league. */
  gameType?: 'league' | 'playoff' | 'tournament';
  periodType: 'half' | 'quarter';
  /** Points in each period, in order. */
  periods: { us: number; them: number }[];
  us: TeamTotals;
  them: TeamTotals;
  leadChanges: number;
  ties: number;
  ourLargestLead: number;
  theirLargestLead: number;
}

/** The running score after one moment of the game. `x` counts periods: 1.5 is midway through the second. */
export interface FlowPoint {
  x: number;
  us: number;
  them: number;
}

/** "Q1", "H2" or, past the usual count, "OT". */
export function periodLabel(type: GameReport['periodType'], index: number): string {
  const regular = type === 'half' ? 2 : 4;
  if (index < regular) return `${type === 'half' ? 'H' : 'Q'}${index + 1}`;
  return index === regular ? 'OT' : `${index - regular + 1}OT`;
}

const DASH = '--';
const pct = (made: number, tried: number) => (tried > 0 ? (100 * made) / tried : null);

/** One row of a two-team stat table. */
export interface ReportRow {
  key: string;
  /** Short name, as on a stat sheet. Explained in stat-glossary.ts. */
  label: string;
  /** Long name, read aloud by VoiceOver. */
  name: string;
  group: string;
  us: string;
  them: string;
  /** Which side has the better number: 1 us, -1 them, 0 neither. */
  better: number;
}

/**
 * Team stats side by side. Pass several games for season numbers: counts become per-game
 * averages, and percentages come from all makes and attempts together.
 */
export function reportRows(games: Pick<GameReport, 'us' | 'them'>[]): ReportRow[] {
  const n = games.length;
  if (n === 0) return [];
  const sum = (side: 'us' | 'them', k: keyof TeamTotals) => games.reduce((a, g) => a + (g[side][k] ?? 0), 0);
  const avg = (v: number) => (n === 1 ? String(v) : (v / n).toFixed(1));

  const count = (key: keyof TeamTotals, label: string, name: string, group: string, good: 1 | -1): ReportRow => {
    const [a, b] = [sum('us', key), sum('them', key)];
    return { key, label, name, group, us: avg(a), them: avg(b), better: Math.sign(a - b) * good || 0 };
  };
  const shots = (label: string, name: string, made: keyof TeamTotals, tried: keyof TeamTotals): ReportRow[] => {
    const [am, at, bm, bt] = [sum('us', made), sum('us', tried), sum('them', made), sum('them', tried)];
    const [a, b] = [pct(am, at), pct(bm, bt)];
    const text = (p: number | null) => (p == null ? DASH : `${p.toFixed(1)}%`);
    return [
      { key: made, label: `${label}M`, name: `${name}s made`, group: 'Scoring', us: avg(am), them: avg(bm), better: 0 },
      { key: tried, label: `${label}A`, name: `${name}s attempted`, group: 'Scoring', us: avg(at), them: avg(bt), better: 0 },
      { key: `${made}%`, label: `${label}%`, name: `${name} percentage`, group: 'Scoring', us: text(a), them: text(b), better: a == null || b == null ? 0 : Math.sign(a - b) },
    ];
  };
  // Recorded for Map-SO only, so the opponent's side is a dash.
  const oursOnly = (key: 'ast' | 'stl' | 'blk', label: string, name: string): ReportRow[] => {
    const kept = games.map(g => g.us[key]).filter((v): v is number => v != null);
    if (kept.length === 0) return [];
    const total = kept.reduce((a, b) => a + b, 0);
    return [{ key, label, name, group: 'Other', us: n === 1 ? String(total) : (total / kept.length).toFixed(1), them: DASH, better: 0 }];
  };

  return [
    ...(n > 1 ? [count('pts', 'PPG', 'Points per game', 'Scoring', 1)] : []),
    ...shots('FG', 'Field goal', 'fgm', 'fga'),
    ...shots('3P', 'Three-pointer', 'threePm', 'threePa'),
    ...shots('FT', 'Free throw', 'ftm', 'fta'),
    count('reb', 'REB', 'Rebounds', 'Rebounds', 1),
    count('oreb', 'OREB', 'Offensive rebounds', 'Rebounds', 1),
    count('dreb', 'DREB', 'Defensive rebounds', 'Rebounds', 1),
    count('tov', 'TO', 'Turnovers', 'Other', -1),
    count('pf', 'FOUL', 'Fouls', 'Other', -1),
    ...oursOnly('ast', 'AST', 'Assists'),
    ...oursOnly('stl', 'STL', 'Steals'),
    ...oursOnly('blk', 'BLK', 'Blocks'),
  ];
}

/**
 * Some games were scored by entering made shots and few or no misses. No team makes more than 4 of
 * every 5 shots, so a side that seems to marks such a game. Only its made shots can be trusted.
 */
export function madeShotsOnly(r: Pick<GameReport, 'us' | 'them'>): boolean {
  return [r.us, r.them].some(s => s.fga > 0 && s.fgm / s.fga > 0.8);
}

/** The rows that hold up in such a game. */
export const madeShotRows = (rows: ReportRow[]) => rows.filter(r => ['fgm', 'threePm', 'ftm'].includes(r.key));

/** Points a scorekeeper added or took away by hand, which no shot accounts for. Usually 0. */
export const scoreCorrection = (s: TeamTotals) => s.pts - (2 * s.fgm + s.threePm + s.ftm);

/** Logged as one long period, so there is no score by period or at halftime. */
export const onePeriod = (r: Pick<GameReport, 'periods'>) => r.periods.length < 2;

/** One to three plain sentences, built from the numbers by fixed rules. */
export function recap(r: GameReport, opponent: string): string {
  const [us, them] = [r.us.pts, r.them.pts];
  const out: string[] = [];

  if (us > them) {
    out.push(`Map-SO beat ${opponent} ${us}-${them}${r.theirLargestLead === 0 ? ' and never trailed' : r.theirLargestLead >= 5 ? ` after trailing by as many as ${r.theirLargestLead}` : ''}.`);
  } else if (us < them) {
    out.push(`${opponent} beat Map-SO ${them}-${us}${r.ourLargestLead >= 5 ? `, after Map-SO led by as many as ${r.ourLargestLead}` : ''}.`);
  } else {
    out.push(`Map-SO and ${opponent} tied ${us}-${them}.`);
  }

  if (onePeriod(r)) {
    if (r.leadChanges > 1) out.push(`The lead changed hands ${r.leadChanges} times.`);
    return out.join(' ');
  }

  const firstHalf = r.periods.slice(0, r.periodType === 'half' ? 1 : 2);
  const [hu, ht] = [firstHalf.reduce((a, p) => a + p.us, 0), firstHalf.reduce((a, p) => a + p.them, 0)];
  if (hu === ht) {
    out.push(`It was ${hu}-${ht} at halftime.`);
  } else {
    const weLed = hu > ht;
    const lead = Math.max(hu, ht) - Math.min(hu, ht);
    // The winner's largest lead, when it grew past the halftime one.
    const most = weLed && us > them ? r.ourLargestLead : !weLed && them > us ? r.theirLargestLead : 0;
    out.push(`${weLed ? 'Map-SO' : opponent} led ${Math.max(hu, ht)}-${Math.min(hu, ht)} at halftime${most > lead ? ` and by as many as ${most} overall` : ''}.`);
  }

  if (madeShotsOnly(r)) return out.join(' ');

  // The wider gap of turnovers and rebounds, if either is worth a mention.
  const tov = r.them.tov - r.us.tov;
  const reb = r.us.reb - r.them.reb;
  if (Math.max(Math.abs(tov), Math.abs(reb)) >= 3) {
    if (Math.abs(tov) >= Math.abs(reb)) {
      out.push(tov > 0 ? `${opponent} had ${r.them.tov} turnovers to Map-SO’s ${r.us.tov}.` : `Map-SO had ${r.us.tov} turnovers to ${opponent}’s ${r.them.tov}.`);
    } else {
      out.push(`${reb > 0 ? 'Map-SO' : opponent} had more rebounds, ${Math.max(r.us.reb, r.them.reb)}-${Math.min(r.us.reb, r.them.reb)}.`);
    }
  }
  return out.join(' ');
}

/** The point of the game at `x`: the last score at or before it. */
export function flowIndexAt(flow: FlowPoint[], x: number): number {
  let i = 0;
  while (i + 1 < flow.length && flow[i + 1].x <= x) i++;
  return i;
}
