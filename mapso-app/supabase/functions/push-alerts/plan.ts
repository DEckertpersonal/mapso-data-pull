// plan.ts -- decides which alerts are due. No network, no database: index.ts loads the inputs and sends.
// Kept separate so it can be tested with real data and fake times (scripts/dry-run-alerts.ts).
//
// All game times are New York local strings "YYYY-MM-DDTHH:MM", compared as strings.

export type Kind = "final" | "gameday" | "change" | "recap" | "standings";
export type Prefs = Record<string, Partial<Record<Kind, boolean>>>;

export interface ClubGame {
  league: string;
  id: string;
  start: string;       // "2026-12-06T10:15" New York time
  homeAway: string;    // "Home" | "Away"
  opponent: string;
  location: string;
  status: string;      // "Final" | "To Be Played" | "Cancelled" ...
  us: number;
  them: number;
  forfeit: boolean;
}
export interface ClubTeam {
  league: string; wins: number; loss: number; tie: number;
  points?: number; rank?: number; teams?: number; // rank by points, then point difference (v2_club_teams)
}
export interface Device { token: string; prefs: Prefs }
export interface Snapshot { league: string; game_id: string; start_ny: string | null; location: string | null; status: string | null }
/** Last announced rank per division, plus a new rank waiting to prove it is stable. */
export interface RankSnapshot { league: string; rank: number; pending_rank: number | null; pending_since: string | null }

export interface Message { to: string; title: string; body: string; data: Record<string, string> }
export interface Event { key: string; league: string | null; kind: Kind; title: string; body: string; data: Record<string, string> }

export interface PlanInput {
  nowNy: string;                   // "2026-12-05T08:03"
  games: ClubGame[];
  teams: ClubTeam[];
  devices: Device[];
  sentKeys: Set<string>;
  snapshot: Snapshot[];
  venueNames: Map<string, string>; // full location -> short gym name
  rankSnapshot?: RankSnapshot[];
}
export interface Plan {
  quiet: boolean;
  events: Event[];                 // alerts due now (each sent to every device that wants it)
  recap: { key: string; perDevice: Message[] } | null;
  snapshotUpserts: Snapshot[];
  rankUpserts: RankSnapshot[];
}

export const QUIET_START_HOUR = 22;  // 10 PM
export const QUIET_END_HOUR = 7;     // 7 AM
const FINAL_LOOKBACK_HOURS = 7 * 24; // the league sometimes posts scores a day or two late
// A new standings rank must hold this long before it is announced, so scores posted one at a time
// on a busy afternoon (2nd -> 3rd -> 2nd) never turn into a string of alerts.
export const RANK_STABLE_MINUTES = 30;

function ordinal(n: number) {
  const m = n % 100;
  if (m >= 11 && m <= 13) return `${n}th`;
  return n + (["th", "st", "nd", "rd"][n % 10] ?? "th");
}
export function divisionName(code: string): string {
  const m = code.match(/^([BG])(\d+)(?:-?(Gold|S|B))?(?:-(E|W|N))?$/i);
  if (!m) return code;
  const tier = !m[3] ? "" : /^g/i.test(m[3]) ? "Gold" : /^s$/i.test(m[3]) ? "Silver" : "Bronze";
  const region = m[4] ? ` (${{ E: "East", W: "West", N: "North" }[m[4].toUpperCase() as "E"]})` : "";
  return [m[1].toUpperCase() === "B" ? "Boys" : "Girls", ordinal(+m[2]), tier].filter(Boolean).join(" ") + region;
}
export const teamName = (league: string) => `Map-SO ${divisionName(league)}`;
const shortTeam = (league: string) => divisionName(league);

// ---- New York time helpers on "YYYY-MM-DDTHH:MM" strings ----
function toUtcMs(ny: string) {
  // Treat the NY wall clock as UTC: fine for differences and day arithmetic.
  return Date.UTC(+ny.slice(0, 4), +ny.slice(5, 7) - 1, +ny.slice(8, 10), +ny.slice(11, 13) || 0, +ny.slice(14, 16) || 0);
}
function fromUtcMs(ms: number) {
  return new Date(ms).toISOString().slice(0, 16);
}
export const addHours = (ny: string, h: number) => fromUtcMs(toUtcMs(ny) + h * 3_600_000);
const weekdayOf = (ny: string) => new Date(toUtcMs(ny)).getUTCDay(); // 0 = Sunday
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function clock(ny: string) {
  const h = +ny.slice(11, 13), mi = ny.slice(14, 16);
  return `${h % 12 || 12}:${mi} ${h < 12 ? "AM" : "PM"}`;
}
export const dayLabel = (ny: string) => `${DAYS[weekdayOf(ny)]} ${MONTHS[+ny.slice(5, 7) - 1]} ${+ny.slice(8, 10)}`;

const isFinal = (s: string) => s.toLowerCase() === "final";
const isCancelled = (s: string) => /cancel|postpon/i.test(s);

function record(teams: ClubTeam[], league: string) {
  const t = teams.find(x => x.league === league);
  return t ? `${t.wins}-${t.loss}${t.tie ? `-${t.tie}` : ""}` : "";
}

export function plan(input: PlanInput): Plan {
  const { nowNy, games, teams, devices, sentKeys, snapshot, venueNames, rankSnapshot = [] } = input;
  const hour = +nowNy.slice(11, 13);
  const quiet = hour >= QUIET_START_HOUR || hour < QUIET_END_HOUR;
  // Overnight nothing is sent and the snapshot is left alone, so changes are still noticed after 7 AM.
  if (quiet) return { quiet, events: [], recap: null, snapshotUpserts: [], rankUpserts: [] };

  const events: Event[] = [];
  const gym = (loc: string) => venueNames.get(loc) || loc;
  const vs = (g: ClubGame) => (g.homeAway.toLowerCase() === "home" ? "vs" : "@");
  const add = (e: Event) => {
    if (!sentKeys.has(e.key)) events.push(e);
  };

  // 1. Final scores
  const finalSince = addHours(nowNy, -FINAL_LOOKBACK_HOURS);
  for (const g of games) {
    if (!isFinal(g.status) || g.start < finalSince) continue;
    const result = g.us > g.them ? "beat" : g.us < g.them ? "lost to" : "tied";
    const rec = record(teams, g.league);
    add({
      key: `final:${g.league}:${g.id}`,
      league: g.league,
      kind: "final",
      title: `${teamName(g.league)} ${result} ${g.opponent} ${g.us}-${g.them}`,
      body: [g.forfeit ? "Final (forfeit)" : "Final", rec ? `now ${rec}` : "", divisionName(g.league)].filter(Boolean).join(" · "),
      data: { league: g.league, gameId: g.id },
    });
  }

  // 2. Game day (from 7 AM, for games later today)
  const today = nowNy.slice(0, 10);
  for (const g of games) {
    if (g.start.slice(0, 10) !== today || g.start <= nowNy || isFinal(g.status) || isCancelled(g.status)) continue;
    add({
      key: `gameday:${g.league}:${g.id}`,
      league: g.league,
      kind: "gameday",
      title: `Game day: ${shortTeam(g.league)} ${vs(g)} ${g.opponent}`,
      body: `${clock(g.start)} at ${gym(g.location)}`,
      data: { league: g.league, gameId: g.id },
    });
  }

  // 3. Schedule changes (future games whose time, gym or status changed since the last run)
  const snap = new Map(snapshot.map(s => [`${s.league}|${s.game_id}`, s]));
  const snapshotUpserts: Snapshot[] = [];
  for (const g of games) {
    if (g.start <= nowNy || isFinal(g.status)) continue;
    const before = snap.get(`${g.league}|${g.id}`);
    const now: Snapshot = { league: g.league, game_id: g.id, start_ny: g.start, location: g.location, status: g.status };
    if (!before) {
      snapshotUpserts.push(now); // first time seen: remember it, no alert
      continue;
    }
    const moved = before.start_ny !== g.start;
    const newGym = (before.location ?? "") !== g.location;
    const cancelled = isCancelled(g.status) && !isCancelled(before.status ?? "");
    if (!moved && !newGym && !cancelled && before.status === g.status) continue;
    snapshotUpserts.push(now);
    if (!moved && !newGym && !cancelled) continue; // other status wording change: just remember it
    const what = cancelled
      ? `${g.status}: ${dayLabel(before.start_ny ?? g.start)} ${clock(before.start_ny ?? g.start)}`
      : [moved ? `Now ${dayLabel(g.start)} at ${clock(g.start)}` : "", newGym ? `New gym: ${gym(g.location)}` : ""].filter(Boolean).join(" · ");
    add({
      key: `change:${g.league}:${g.id}:${g.start}|${g.location}|${g.status}`,
      league: g.league,
      kind: "change",
      title: `Schedule change: ${shortTeam(g.league)} ${vs(g)} ${g.opponent}`,
      body: what,
      data: { league: g.league, gameId: g.id },
    });
  }

  // 4. Weekly recap (Monday from 8 AM): last Monday-Sunday's finals, one message per phone
  let recap: Plan["recap"] = null;
  if (weekdayOf(nowNy) === 1 && hour >= 8) {
    const key = `recap:${today}`;
    if (!sentKeys.has(key)) {
      const weekStart = addHours(`${today}T00:00`, -7 * 24);
      const lastWeek = games.filter(g => isFinal(g.status) && g.start >= weekStart && g.start < `${today}T00:00`);
      const byLeague = new Map<string, { w: number; l: number; t: number }>();
      for (const g of lastWeek) {
        const r = byLeague.get(g.league) ?? { w: 0, l: 0, t: 0 };
        if (g.us > g.them) r.w++; else if (g.us < g.them) r.l++; else r.t++;
        byLeague.set(g.league, r);
      }
      const club = [...byLeague.values()].reduce((a, r) => ({ w: a.w + r.w, l: a.l + r.l }), { w: 0, l: 0 });
      const fmt = (r: { w: number; l: number; t: number }) => `${r.w}-${r.l}${r.t ? `-${r.t}` : ""}`;
      const perDevice: Message[] = [];
      for (const d of devices) {
        const mine = Object.entries(d.prefs)
          .filter(([league, p]) => p.recap && byLeague.has(league))
          .map(([league]) => `${shortTeam(league)} ${fmt(byLeague.get(league)!)}`);
        if (mine.length === 0) continue;
        perDevice.push({
          to: d.token,
          title: `Weekly recap: Map-SO went ${club.w}-${club.l}`,
          body: mine.join(" · "),
          data: { screen: "club" },
        });
      }
      if (lastWeek.length > 0) recap = { key, perDevice };
    }
  }

  // 5. Standings: only when a team's rank (by points) changes, and only once the new rank has held
  //    for RANK_STABLE_MINUTES. The first time a division is seen, its rank is just remembered.
  const ranks = new Map(rankSnapshot.map(r => [r.league, r]));
  const rankUpserts: RankSnapshot[] = [];
  const stableSince = addHours(nowNy, -RANK_STABLE_MINUTES / 60);
  for (const t of teams) {
    if (!t.rank || t.wins + t.loss + t.tie === 0) continue; // no games yet: everyone is "1st"
    const before = ranks.get(t.league);
    if (!before) {
      rankUpserts.push({ league: t.league, rank: t.rank, pending_rank: null, pending_since: null });
      continue;
    }
    if (t.rank === before.rank) {
      if (before.pending_rank !== null) rankUpserts.push({ ...before, pending_rank: null, pending_since: null });
      continue;
    }
    if (before.pending_rank !== t.rank || !before.pending_since) {
      rankUpserts.push({ ...before, pending_rank: t.rank, pending_since: nowNy }); // start the clock
      continue;
    }
    if (before.pending_since > stableSince) continue; // still waiting
    rankUpserts.push({ league: t.league, rank: t.rank, pending_rank: null, pending_since: null });
    const up = t.rank < before.rank;
    const rec = record(teams, t.league);
    add({
      key: `standings:${t.league}:${before.rank}>${t.rank}:${nowNy}`,
      league: t.league,
      kind: "standings",
      title: `${teamName(t.league)} ${up ? "moved up to" : "slipped to"} ${ordinal(t.rank)}`,
      body: [t.teams ? `Out of ${t.teams} teams` : "", t.points !== undefined ? `${t.points} pts` : "", rec, `was ${ordinal(before.rank)}`]
        .filter(Boolean).join(" · "),
      data: { league: t.league, screen: "standings" },
    });
  }

  return { quiet, events, recap, snapshotUpserts, rankUpserts };
}

/** Each event goes to every phone that follows its division with that alert on. */
export function messagesFor(events: Event[], devices: Device[]): Map<string, Message[]> {
  const out = new Map<string, Message[]>();
  for (const e of events) {
    const list: Message[] = [];
    for (const d of devices) {
      const p = e.league ? d.prefs[e.league] : undefined;
      // Phones on app 1.0 have no "standings" switch yet: they get it if final scores are on.
      const on = p?.[e.kind] ?? (e.kind === "standings" ? p?.final : undefined);
      if (on) list.push({ to: d.token, title: e.title, body: e.body, data: e.data });
    }
    out.set(e.key, list);
  }
  return out;
}
