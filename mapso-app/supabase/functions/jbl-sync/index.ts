// jbl-sync -- Supabase Edge Function that keeps the Slay Queens / All Map-SO site's league data current.
//
// Deployed in the "mapso" Supabase project (tfpmjybkehqacumxiyux), NOT through Bolt (Bolt's own Supabase
// connection is the empty Bolt Cloud database). Called every 5 minutes by pg_cron (supabase/09_auto_sync_schedule.sql).
// Same rules as scripts/weekly_update.py (the tested manual loader, kept as the fallback).
//
// What one run does (times are New York time, so daylight saving is handled):
//   12:00-4:59 AM   nothing
//   5:00-6:59 AM    runs only at :00 :15 :30 :45
//   7 AM-midnight   runs every 5 minutes (weekend games start early)
//   1. Light check: divisions with a game that started in the last 48 hours and has no final score yet ->
//      one results-page request each. If a score changed: fetch that division's standings and update.
//   2. Full pull (schedule + results + standings, same checks as the Python loader) for each division not yet
//      refreshed since the latest full slot (5 AM, 1 PM, 7 PM). As many as fit in ~100 s; the rest continue
//      on the next run. A division that fails its checks is NOT written (its last good data stays); it is
//      retried on the next runs, at most 3 tries per slot.
//   3. Roster check, once a day: compares the Map-SO teams in the league site's team list with
//      jbl_sync_divisions. A Map-SO team we do not track that has games, or a tracked team that is gone
//      from the list, is logged with kind 'roster', status 'attention'. Listed teams with no games are noted only.
//   4. When a run saved new scores, it calls push-alerts straight away, so final-score alerts go out
//      about a minute after the league posts them instead of at push-alerts' next 5-minute slot.
// Everything is logged in jbl_sync_runs / jbl_sync_log.
//
// Query options (manual testing): ?force=1 ignore the time-of-day window   ?dry=1 do everything except write
//   ?league=G6-Gold full pull of just that division   ?wait=1 wait and return the summary (default: run in background)
//   ?roster=1 run the roster check now even if it already ran today
// The function refuses to start if another run started less than 4 minutes ago, so nobody can make it hit the
// league site more often than the schedule does.

const SEASON = "2026-27";
const TZ = "America/New_York";
const JBL = "https://www.jbl-hoops.com";
const UA = "Mozilla/5.0 (Macintosh; personal team schedule updater)";
const PAUSE_MS = 1000;            // between requests to the league site
const WORK_BUDGET_MS = 100_000;   // stop starting new work after this (free plan wall clock is 150 s)
const MIN_GAP_MINUTES = 4;
const LIGHT_WINDOW_HOURS = 48;
const FULL_SLOT_HOURS = [5, 13, 19];
const MAX_FULL_TRIES = 3;
const ROSTER_EVERY_HOURS = 20;    // roster check: about once a day
const ROSTER_RETRY_HOURS = 1;     // after a failed roster check

type Row = Record<string, string>;
type Standing = { team: string; wins: number; loss: number; tie: number; points: number; pf: number; pa: number };
type Game = {
  game_number: number; game_date: string; game_time: string; ts: string; league: string;
  home_team: string; visiting_team: string; location: string;
  home_score: number; visiting_score: number; home_alt: string; visiting_alt: string;
  status: string; home_result: string; visiting_result: string; is_tie: string; is_forfeit: string;
  winner: string; loser: string; win_pts: number; lose_pts: number;
};
type Division = {
  league: string; schedule_source: string; schedule_division: string | null; enabled: boolean;
  last_full_ok_ny: string | null; last_full_try_ny: string | null; full_tries: number;
};

// ---------- time (New York) --------------------------------------------------------------------
const pad = (n: number) => String(n).padStart(2, "0");

export function nyParts(d: Date) {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  });
  const p: Record<string, string> = {};
  for (const x of f.formatToParts(d)) p[x.type] = x.value;
  return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, s: +p.second };
}

export function nyStamp(d: Date) {
  const p = nyParts(d);
  return `${p.y}-${pad(p.mo)}-${pad(p.d)} ${pad(p.h)}:${pad(p.mi)}:${pad(p.s)}`;
}

/** Should a scheduled run do anything right now? */
export function timeGate(d: Date): { run: boolean; reason: string } {
  const { h, mi } = nyParts(d);
  if (h < 5) return { run: false, reason: "quiet hours (12-5 AM ET)" };
  if (h < 7) return mi % 15 < 5 ? { run: true, reason: "15-minute window" } : { run: false, reason: "5-7 AM: only every 15 minutes" };
  return { run: true, reason: "5-minute window" };
}

/** Start (NY stamp) of the latest full-pull slot at or before d. */
export function slotStart(d: Date) {
  const p = nyParts(d);
  const today = `${p.y}-${pad(p.mo)}-${pad(p.d)}`;
  const past = FULL_SLOT_HOURS.filter((h) => h <= p.h);
  if (past.length) return `${today} ${pad(past[past.length - 1])}:00:00`;
  const y = nyParts(new Date(d.getTime() - 24 * 3600_000));
  return `${y.y}-${pad(y.mo)}-${pad(y.d)} ${pad(FULL_SLOT_HOURS[FULL_SLOT_HOURS.length - 1])}:00:00`;
}

export function fullDue(div: Division, slot: string) {
  if ((div.last_full_ok_ny ?? "") >= slot) return false;
  const triedThisSlot = (div.last_full_try_ny ?? "") >= slot;
  return !(triedThisSlot && div.full_tries >= MAX_FULL_TRIES);
}

// ---------- league site: fetch + parse ---------------------------------------------------------
let requestCount = 0;
let savedScores = 0;   // new or changed scores written this run (not counting dry runs)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get(url: string) {
  requestCount++;
  const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`${url} returned HTTP ${r.status}`);
  const html = await r.text();
  await sleep(PAUSE_MS);
  return html;
}

async function post(url: string, fields: [string, string][]) {
  const send = () => {
    requestCount++;
    return fetch(url, {
      method: "POST",
      headers: { "User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(fields).toString(),
      signal: AbortSignal.timeout(30_000),
    });
  };
  let r: Response;
  try { r = await send(); }
  catch { await sleep(3000); r = await send(); }  // one retry after a dropped connection
  if (!r.ok) throw new Error(`${url} returned HTTP ${r.status}`);
  const html = await r.text();
  await sleep(PAUSE_MS);
  return html;
}

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };
function cellText(s: string) {
  const t = s.replace(/<[^>]*>/g, "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENT[e.toLowerCase()] ?? m;
  });
  return t.replace(/\s+/g, " ").trim();
}

/** Every <table> as rows of cell text. */
export function parseTables(html: string): string[][][] {
  const tables: string[][][] = [];
  for (const t of html.match(/<table[\s\S]*?<\/table>/gi) ?? []) {
    const rows: string[][] = [];
    for (const tr of t.match(/<tr[\s\S]*?<\/tr>/gi) ?? []) {
      const cells = [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) => cellText(m[1]));
      if (cells.length) rows.push(cells);
    }
    tables.push(rows);
  }
  return tables;
}

export function findTable(html: string, required: string[]): Row[] {
  for (const t of parseTables(html)) {
    if (t.length && required.every((h) => t[0].includes(h))) {
      const hdr = t[0];
      return t.slice(1).filter((r) => r.length === hdr.length).map((r) => Object.fromEntries(hdr.map((h, i) => [h, r[i]])));
    }
  }
  throw new Error(`no table with headers ${required.join(", ")} -- the league site layout may have changed`);
}

const SCHED_HEADERS = ["Game Number", "Date", "Time", "Home Team", "Visiting Team"];

export async function fetchSchedule(divLabel: string) {
  return findTable(await post(`${JBL}/schedule`, [["start_date", ""], ["end_date", ""], ["divId[]", divLabel], ["btnSearch", "a"]]), SCHED_HEADERS);
}

export async function fetchScheduleByTeam(teams: string[], league: string) {
  const games = new Map<string, Row>();
  for (const team of teams) {
    const rows = findTable(await post(`${JBL}/schedule`, [["start_date", ""], ["end_date", ""], ["teamId[]", team], ["btnSearch", "a"]]), SCHED_HEADERS);
    for (const r of rows) if ((r["League"] ?? "").trim() === league) games.set(r["Game Number"], r);
  }
  return [...games.values()];
}

export async function fetchStandings(league: string) {
  return findTable(await post(`${JBL}/standings`, [["teamId", ""], ["divId[]", league], ["btnSearch", "a"]]), ["Team", "Wins", "Loss", "PF", "PA"]);
}

type Score = { hs: number; vs: number; label: string };

/** Posted scores: key(date, time, home, visiting) -> score. "(0)" on both sides = not played. */
export function parseResults(rows: Row[], league: string) {
  const out = new Map<string, Score>();
  for (const r of rows) {
    if ((r["League"] ?? "").trim() !== league) continue;
    const [home, hs] = splitScore(r["Home Team"]);
    const [away, vs] = splitScore(r["Visiting Team"]);
    const m = (r["Date & Time"] ?? "").trim().match(/^(\d{2}-\d{2}-\d{4})\s+(\d{1,2}:\d{2}\s*[AP]M)/i);
    if (!m) continue;
    out.set(resultKey(m[1], m[2], home, away, league), { hs: hs ?? 0, vs: vs ?? 0, label: `${m[1]} ${m[2]} ${away} @ ${home}` });
  }
  return out;
}

export async function fetchResults(league: string) {
  const html = await post(`${JBL}/resultssearch`, [["start_date", ""], ["end_date", ""], ["teamId", ""], ["divId", league], ["btnSearch", "a"]]);
  return parseResults(findTable(html, ["League", "Home Team", "Visiting Team", "Date & Time"]), league);
}

/** Map-SO team names in the schedule page's team picker (spaces tidied, duplicates dropped). */
export function mapSoTeamsInList(html: string): string[] {
  const sel = html.match(/<select[^>]*name="teamId\[\]"[\s\S]*?<\/select>/i)?.[0] ?? "";
  const names = [...sel.matchAll(/<option[^>]*>([\s\S]*?)<\/option>/gi)].map((m) => cellText(m[1]));
  return [...new Set(names.filter((n) => /^map-so\b/i.test(n)))].sort();
}

/** Compare the site's Map-SO teams with the tracked divisions ("Map-SO " + league). */
export function compareRoster(listed: string[], leagues: string[]) {
  const tracked = new Map(leagues.map((l) => [norm(`Map-SO ${l}`), l]));
  const listedNorm = new Set(listed.map(norm));
  return {
    untracked: listed.filter((t) => !tracked.has(norm(t))),
    missing: leagues.filter((l) => !listedNorm.has(norm(`Map-SO ${l}`))),
  };
}

// ---------- shape (same rules as scripts/weekly_update.py) -------------------------------------
export const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const cleanTeam = (name: string, league: string) => name.replace(new RegExp(`\\s*${escRe(league)}\\s*`, "g"), " ").trim();

export function splitScore(cell: string): [string, number | null] {
  const m = cell.match(/\s*\((\d*)\)\s*$/);
  if (!m) return [cell.trim(), null];
  return [cell.slice(0, m.index).trim(), m[1] ? parseInt(m[1], 10) : null];
}

function location(loc: string, sub: string) {
  if (!sub || norm(sub) === "gym" || norm(loc).includes(norm(sub))) return loc;
  return `${loc} (${sub})`;
}

/** "06:30 PM" -> "18:30" */
export function to24(t: string) {
  const m = t.trim().replace(/\s+/g, " ").match(/^(\d{1,2}):(\d{2}) ([AP]M)$/i);
  if (!m) throw new Error(`bad time "${t}"`);
  let h = parseInt(m[1], 10) % 12;
  if (m[3].toUpperCase() === "PM") h += 12;
  return `${pad(h)}:${m[2]}`;
}

export function resultKey(date: string, time: string, home: string, away: string, league: string) {
  return [date.trim(), to24(time), norm(cleanTeam(home, league)), norm(cleanTeam(away, league))].join("|");
}

const toInt = (v: string | undefined) => {
  const n = parseInt(String(v ?? "").replace(/,/g, "").trim(), 10);
  return Number.isFinite(n) ? n : 0;
};

/** Derived fields for a game given its scores (identical to the Python loader). */
function withScores(g: Omit<Game, "home_score" | "visiting_score" | "status" | "home_result" | "visiting_result" | "is_tie" | "is_forfeit" | "winner" | "loser" | "win_pts" | "lose_pts">, hs: number, vs: number): Game {
  const total = hs + vs;
  const final = total > 0;
  const tie = final && hs === vs;
  const forfeit = total === 2 ? "Yes" : total > 2 ? "No" : "TBD";
  const [win, lose] = final && !tie ? (hs > vs ? [g.home_alt, g.visiting_alt] : [g.visiting_alt, g.home_alt]) : ["TBD", "TBD"];
  return {
    ...g, home_score: hs, visiting_score: vs,
    status: final ? "Final" : "To Be Played",
    home_result: final ? (tie ? "Tie" : hs > vs ? "Win" : "Loss") : "TBD",
    visiting_result: final ? (tie ? "Tie" : vs > hs ? "Win" : "Loss") : "TBD",
    is_tie: tie ? "Yes" : "No", is_forfeit: forfeit, winner: win, loser: lose,
    win_pts: final && !tie ? 3 : 0,
    lose_pts: final && !tie ? (forfeit === "Yes" ? 0 : 1) : 0,
  };
}

/** results: from parseResults(); matched keys are removed, so what is left afterwards = unmatched. */
export function shapeGames(raw: Row[], league: string, results?: Map<string, Score>): Game[] {
  const games: Game[] = [];
  for (const r of raw) {
    let [home, hs] = splitScore(r["Home Team"]);
    let [away, vs] = splitScore(r["Visiting Team"]);
    const hAlt = cleanTeam(home, league), vAlt = cleanTeam(away, league);
    if (["", "TBA"].includes(hAlt) || ["", "TBA"].includes(vAlt)) continue;   // playoff placeholders
    if (results) {
      const k = resultKey(r["Date"], r["Time"], home, away, league);
      const s = results.get(k);
      if (s) { hs = s.hs; vs = s.vs; results.delete(k); }
    }
    const [mm, dd, yyyy] = r["Date"].trim().split("-");
    const date = `${yyyy}-${mm}-${dd}`;
    games.push(withScores({
      game_number: parseInt(r["Game Number"], 10), game_date: date, game_time: r["Time"].trim(),
      ts: `${date} ${to24(r["Time"])}:00`, league: (r["League"] ?? "").trim(),
      home_team: home, visiting_team: away,
      location: location((r["Location"] ?? "").trim(), (r["Sub Site"] ?? "").trim()),
      home_alt: hAlt, visiting_alt: vAlt,
    }, hs ?? 0, vs ?? 0));
  }
  games.sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : a.game_number - b.game_number));
  return games;
}

export function shapeStandings(raw: Row[]): Standing[] {
  return raw.filter((r) => !["", "TBA"].includes((r["Team"] ?? "").trim())).map((r) => ({
    team: r["Team"].trim(), wins: toInt(r["Wins"]), loss: toInt(r["Loss"]), tie: toInt(r["Tie"]),
    points: toInt(r["Points"]), pf: toInt(r["PF"]), pa: toInt(r["PA"]),
  }));
}

type Prev = { byNumber: Map<number, { ts: string; location: string }>; finals: Set<string>; scores: Map<string, string> };

/** Same checks as the Python loader. errors = do not load. */
export function checks(games: Game[], standings: Standing[], league: string, prev?: Prev) {
  const errors: string[] = [], notes: string[] = [];
  if (games.length < Math.max(20, 5 * standings.length)) errors.push(`only ${games.length} games for ${standings.length} teams -- pull looks incomplete`);
  if (new Set(games.map((g) => g.game_number)).size !== games.length) errors.push("duplicate game numbers in the pull");
  const other = games.filter((g) => g.league !== league).length;
  if (other) errors.push(`${other} games from another league in the pull`);
  if (standings.length < 10) errors.push(`only ${standings.length} standings rows`);
  const stTeams = new Set(standings.map((s) => s.team));
  const missing = [...new Set(games.flatMap((g) => [g.home_team, g.visiting_team]))].filter((t) => !stTeams.has(t)).sort();
  if (missing.length) errors.push(`teams on the schedule but not in standings: ${missing.join(", ")}`);
  const perTeam = new Map<string, number>();
  for (const g of games) for (const t of [g.home_team, g.visiting_team]) perTeam.set(t, (perTeam.get(t) ?? 0) + 1);
  if (perTeam.size) {
    const counts = [...perTeam.values()].sort((a, b) => a - b);
    const median = counts[Math.floor(counts.length / 2)];
    const short = [...perTeam].filter(([, n]) => n < 0.8 * median).map(([t, n]) => `${t} ${n}`).sort();
    if (short.length) errors.push(`teams with too few games (median ${median}): ${short.join(", ")} -- likely a partial pull`);
  }
  const finals = games.filter((g) => g.status === "Final").length;
  const gpStand = standings.reduce((a, s) => a + s.wins + s.loss + s.tie, 0);
  if (gpStand !== finals * 2) notes.push(`standings show ${gpStand / 2} games played, schedule has ${finals} final scores`);
  let newScores = 0;
  if (prev && prev.byNumber.size) {
    const cur = new Map(games.map((g) => [g.game_number, g]));
    const removed = [...prev.byNumber.keys()].filter((n) => !cur.has(n));
    const added = [...cur.keys()].filter((n) => !prev.byNumber.has(n));
    const moved = [...cur.keys()].filter((n) => prev.byNumber.has(n) && (prev.byNumber.get(n)!.ts !== cur.get(n)!.ts || prev.byNumber.get(n)!.location !== cur.get(n)!.location));
    newScores = games.filter((g) => g.status === "Final" && !prev.finals.has(gameKey(g))).length;
    const corrected = games.filter((g) => g.status === "Final" && prev.finals.has(gameKey(g)) && prev.scores.get(gameKey(g)) !== `${g.home_score}-${g.visiting_score}`).length;
    notes.push(`${newScores} new scores, ${corrected} corrected, ${moved.length} moved, ${added.length} added, ${removed.length} removed`);
    if (removed.length > 10) errors.push(`${removed.length} games disappeared since the last load -- check the league site`);
  }
  return { errors, notes, finals, newScores };
}

const gameKey = (g: { ts: string; home_alt: string; visiting_alt: string }) => `${g.ts}|${norm(g.home_alt)}|${norm(g.visiting_alt)}`;

// ---------- database (PostgREST with the service key; never exposed to the site) ----------------
declare const Deno: any;
declare const EdgeRuntime: any;
const env = (k: string) => (typeof Deno !== "undefined" ? Deno.env.get(k) : (globalThis as any).process?.env?.[k]);

function dbHeaders() {
  const key = env("JBL_SYNC_DB_KEY") ?? env("SUPABASE_SERVICE_ROLE_KEY");
  if (!key) throw new Error("no database key: set secret JBL_SYNC_DB_KEY (a secret key from Project Settings > API Keys)");
  const h: Record<string, string> = { apikey: key, "Content-Type": "application/json" };
  if (!key.startsWith("sb_")) h.Authorization = `Bearer ${key}`;   // legacy JWT key
  return h;
}

async function db(path: string, init: RequestInit = {}) {
  const r = await fetch(`${env("SUPABASE_URL")}/rest/v1/${path}`, { ...init, headers: { ...dbHeaders(), ...(init.headers as Record<string, string> ?? {}) } });
  const text = await r.text();
  if (!r.ok) throw new Error(`database ${path.split("?")[0]}: HTTP ${r.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}
const rpc = (fn: string, args: unknown) => db(`rpc/${fn}`, { method: "POST", body: JSON.stringify(args) });
const enc = encodeURIComponent;

async function log(runId: number, league: string, kind: string, status: string, x: { games?: number; finals?: number; new_scores?: number; message?: string } = {}) {
  await db("jbl_sync_log", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ run_id: runId, league, kind, status, ...x }) });
}

async function loadPrev(league: string): Promise<Prev> {
  const sched: any[] = await db(`jbl_schedule_current?select=game_number,game_date,game_time,location&league_filter=eq.${enc(league)}&season=eq.${enc(SEASON)}`);
  const res: any[] = await db(`jbl_results?select=date_time,home_team_alt,visiting_team_alt,home_score,visiting_score,game_status&league=eq.${enc(league)}&season=eq.${enc(SEASON)}`);
  const byNumber = new Map<number, { ts: string; location: string }>();
  for (const s of sched) byNumber.set(Number(s.game_number), { ts: `${s.game_date} ${to24(s.game_time)}:00`, location: s.location });
  const finals = new Set<string>(), scores = new Map<string, string>();
  for (const r of res) {
    const k = gameKey({ ts: String(r.date_time).replace("T", " ").slice(0, 19), home_alt: r.home_team_alt, visiting_alt: r.visiting_team_alt });
    if (r.game_status === "Final") finals.add(k);
    scores.set(k, `${r.home_score}-${r.visiting_score}`);
  }
  return { byNumber, finals, scores };
}

// ---------- the two kinds of work --------------------------------------------------------------
async function lightCheck(runId: number, league: string, dry: boolean) {
  const results = await fetchResults(league);
  const rows: any[] = await db(`jbl_results?select=date_time,home_team,visiting_team,home_team_alt,visiting_team_alt,home_score,visiting_score&league=eq.${enc(league)}&season=eq.${enc(SEASON)}`);
  if (results.size < 0.8 * rows.length) {
    await log(runId, league, "light", "skipped", { message: `results page listed ${results.size} games, database has ${rows.length} -- looked partial` });
    return 0;
  }
  const changed: Game[] = [];
  for (const r of rows) {
    const ts = String(r.date_time).replace("T", " ").slice(0, 19);
    const [date, hm] = [ts.slice(0, 10), ts.slice(11, 16)];
    const [y, mo, d] = date.split("-");
    const h = parseInt(hm.slice(0, 2), 10);
    const time12 = `${pad(h % 12 || 12)}:${hm.slice(3)} ${h < 12 ? "AM" : "PM"}`;
    const s = results.get(resultKey(`${mo}-${d}-${y}`, time12, r.home_team_alt, r.visiting_team_alt, league));
    if (!s || (s.hs === Number(r.home_score) && s.vs === Number(r.visiting_score))) continue;
    changed.push(withScores({
      game_number: 0, game_date: date, game_time: time12, ts, league,
      home_team: splitScore(r.home_team)[0], visiting_team: splitScore(r.visiting_team)[0], location: "",
      home_alt: r.home_team_alt, visiting_alt: r.visiting_team_alt,
    }, s.hs, s.vs));
  }
  if (!changed.length) {
    await log(runId, league, "light", "no-change");
    return 0;
  }
  const standings = shapeStandings(await fetchStandings(league));
  const msg = changed.map((g) => `${g.visiting_alt} ${g.visiting_score} @ ${g.home_alt} ${g.home_score}`).join("; ");
  if (!dry) {
    await rpc("jbl_sync_apply_scores", {
      p_league: league, p_season: SEASON,
      p_results: changed.map(resultRow),
      p_standings: standings.length >= 10 ? standings : [],
    });
  }
  if (!dry) savedScores += changed.length;
  await log(runId, league, "light", dry ? "dry-run" : "updated", { new_scores: changed.length, message: msg + (standings.length < 10 ? " (standings looked partial -- not updated)" : "") });
  return changed.length;
}

function resultRow(g: Game) {
  return {
    home_team: `${g.home_team} (${g.home_score})`, visiting_team: `${g.visiting_team} (${g.visiting_score})`, date_time: g.ts,
    home_alt: g.home_alt, home_score: g.home_score, home_result: g.home_result,
    visiting_alt: g.visiting_alt, visiting_score: g.visiting_score, visiting_result: g.visiting_result,
    winner: g.winner, win_pts: g.win_pts, loser: g.loser, is_tie: g.is_tie, is_forfeit: g.is_forfeit,
    lose_pts: g.lose_pts, status: g.status,
  };
}

async function fullPull(runId: number, div: Division, dry: boolean, nowNy: string, slot: string) {
  const league = div.league;
  let status = "failed", message = "";
  try {
    const standings = shapeStandings(await fetchStandings(league));
    const raw = div.schedule_source === "by_team"
      ? await fetchScheduleByTeam(standings.map((s) => s.team), league)
      : await fetchSchedule(div.schedule_division ?? league);
    const results = await fetchResults(league);
    const games = shapeGames(raw, league, results);
    const unmatched = [...results.values()].filter((s) => s.hs + s.vs > 0 && !/\btba\b/i.test(s.label));
    const prev = await loadPrev(league);
    const c = checks(games, standings, league, prev);
    if (unmatched.length) c.notes.push(`WARNING ${unmatched.length} posted score(s) matched no scheduled game: ${unmatched.slice(0, 3).map((u) => `${u.label} ${u.hs}-${u.vs}`).join("; ")}`);
    if (c.errors.length) {
      message = c.errors.join(" | ");
      status = "stopped";
      await log(runId, league, "full", "stopped", { games: games.length, finals: c.finals, message });
    } else {
      if (!dry) {
        await rpc("jbl_sync_replace_division", {
          p_league: league, p_season: SEASON,
          p_schedule: games.map((g) => ({ game_number: g.game_number, game_date: g.game_date, game_time: g.game_time, home_team: g.home_team, visiting_team: g.visiting_team, location: g.location })),
          p_results: games.map(resultRow),
          p_standings: standings,
        });
      }
      status = dry ? "dry-run" : "loaded";
      if (!dry) savedScores += c.newScores;
      await log(runId, league, "full", status, { games: games.length, finals: c.finals, new_scores: c.newScores, message: c.notes.join(" | ") });
    }
  } catch (e) {
    message = String((e as Error)?.message ?? e);
    await log(runId, league, "full", "failed", { message });
  }
  if (!dry) {
    const tries = (div.last_full_try_ny ?? "") >= slot ? div.full_tries + 1 : 1;
    const patch = status === "loaded" ? { last_full_ok_ny: nowNy, last_full_try_ny: nowNy, full_tries: 0 } : { last_full_try_ny: nowNy, full_tries: tries };
    await db(`jbl_sync_divisions?league=eq.${enc(league)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(patch) });
  }
  return status;
}

/** Daily roster check. Returns a short summary for jbl_sync_runs. */
export async function rosterCheck(runId: number, leagues: string[], dry: boolean) {
  try {
    const listed = mapSoTeamsInList(await get(`${JBL}/schedule`));
    if (!listed.length) throw new Error("no Map-SO teams in the league site's team list -- the layout may have changed");
    const { untracked, missing } = compareRoster(listed, leagues);
    const withGames: string[] = [], noGames: string[] = [];
    for (const team of untracked) {
      const rows = findTable(await post(`${JBL}/schedule`, [["start_date", ""], ["end_date", ""], ["teamId[]", team], ["btnSearch", "a"]]), SCHED_HEADERS);
      const n = rows.filter((r) => [r["Home Team"], r["Visiting Team"]].some((c) => norm(splitScore(c ?? "")[0]) === norm(team))).length;
      (n ? withGames : noGames).push(n ? `${team} (${n} games${rows[0]?.["League"] ? `, ${rows[0]["League"].trim()}` : ""})` : team);
    }
    const parts: string[] = [];
    if (withGames.length) parts.push(`NOT TRACKED, has games: ${withGames.join("; ")}`);
    if (missing.length) parts.push(`tracked but no longer listed: ${missing.map((l) => `Map-SO ${l}`).join(", ")}`);
    if (noGames.length) parts.push(`listed with no games (ignored): ${noGames.join(", ")}`);
    const status = withGames.length || missing.length ? "attention" : "ok";
    const message = `${listed.length} Map-SO teams listed, ${leagues.length} tracked` + (parts.length ? ` | ${parts.join(" | ")}` : "");
    if (!dry) await log(runId, "*", "roster", status, { message });
    return { status, message };
  } catch (e) {
    const message = String((e as Error)?.message ?? e);
    if (!dry) await log(runId, "*", "roster", "failed", { message });
    return { status: "failed", message };
  }
}

async function rosterDue(now: Date) {
  const last: any[] = await db(`jbl_sync_log?select=logged_at,status&kind=eq.roster&order=logged_at.desc&limit=20`);
  const ageH = (r: any) => (now.getTime() - new Date(r.logged_at).getTime()) / 3600_000;
  if (last.length && ageH(last[0]) < ROSTER_RETRY_HOURS) return false;
  const good = last.find((r) => r.status !== "failed");
  return !good || ageH(good) >= ROSTER_EVERY_HOURS;
}

/** Ask push-alerts to run now (it decides what, if anything, is due). Never fails the sync. */
async function triggerAlerts() {
  try {
    const r = await fetch(`${env("SUPABASE_URL")}/functions/v1/push-alerts`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: "{}", signal: AbortSignal.timeout(20_000),
    });
    const j = await r.json().catch(() => ({}));
    return r.ok ? { messages: j.messages ?? 0, events: (j.events ?? []).length, quiet: !!j.quiet } : { error: `HTTP ${r.status}` };
  } catch (e) {
    return { error: String((e as Error)?.message ?? e) };
  }
}

// ---------- one run ----------------------------------------------------------------------------
type Opts = { dry: boolean; force: boolean; league: string | null; roster: boolean };

async function runSync(runId: number, now: Date, o: Opts) {
  const deadline = Date.now() + WORK_BUDGET_MS;
  const nowNy = nyStamp(now), slot = slotStart(now);
  let alerted = 0;
  const summary: Record<string, unknown> = { now_ny: nowNy, slot, dry: o.dry, light: {}, full: {} };
  try {
    let divs: Division[] = await db(`jbl_sync_divisions?select=*&enabled=eq.true&season=eq.${enc(SEASON)}&order=league`);
    if (o.league) {
      divs = divs.filter((d) => d.league === o.league);
      if (!divs.length) throw new Error(`division ${o.league} is not in jbl_sync_divisions (or is disabled)`);
      for (const d of divs) (summary.full as any)[d.league] = await fullPull(runId, d, o.dry, nowNy, slot);
    } else {
      // 1. light checks: games started in the last 48 h with no final score yet
      const from = nyStamp(new Date(now.getTime() - LIGHT_WINDOW_HOURS * 3600_000));
      const pending: any[] = await db(`jbl_results?select=league&season=eq.${enc(SEASON)}&game_status=eq.${enc("To Be Played")}&date_time=gte.${enc(from)}&date_time=lte.${enc(nowNy)}`);
      const enabled = new Set(divs.map((d) => d.league));
      const lightLeagues = [...new Set(pending.map((p) => p.league as string))].filter((l) => enabled.has(l)).sort();
      for (const l of lightLeagues) {
        if (Date.now() > deadline) break;
        try { (summary.light as any)[l] = await lightCheck(runId, l, o.dry); }
        catch (e) { (summary.light as any)[l] = "failed"; await log(runId, l, "light", "failed", { message: String((e as Error)?.message ?? e) }); }
      }
      if (savedScores > 0) { summary.alerts = await triggerAlerts(); alerted = savedScores; }
      // roster check (about once a day; a few requests)
      if (o.roster || o.dry || await rosterDue(now)) summary.roster = await rosterCheck(runId, divs.map((d) => d.league), o.dry);
      // 2. full pulls due since the latest slot (oldest first), as many as fit
      const due = divs.filter((d) => fullDue(d, slot)).sort((a, b) => (a.last_full_ok_ny ?? "").localeCompare(b.last_full_ok_ny ?? ""));
      for (const d of due) {
        const estimate = d.schedule_source === "by_team" ? 30_000 : 8_000;
        if (Date.now() + estimate > deadline) { (summary.full as any)[d.league] = "next run"; continue; }
        (summary.full as any)[d.league] = await fullPull(runId, d, o.dry, nowNy, slot);
      }
    }
  } catch (e) {
    summary.error = String((e as Error)?.message ?? e);
  }
  if (savedScores > alerted) summary.alerts_after_full = await triggerAlerts();   // scores found by full pulls
  summary.requests_to_league_site = requestCount;
  await db(`jbl_sync_runs?id=eq.${runId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ finished_at: new Date().toISOString(), summary }) });
  return summary;
}

async function handler(req: Request): Promise<Response> {
  const u = new URL(req.url);
  const o: Opts = { dry: u.searchParams.get("dry") === "1", force: u.searchParams.get("force") === "1", league: u.searchParams.get("league"), roster: u.searchParams.get("roster") === "1" };
  const now = new Date();
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body, null, 2), { status, headers: { "Content-Type": "application/json" } });
  const gate = timeGate(now);
  if (!gate.run && !o.force && !o.league) return json({ skipped: gate.reason, now_ny: nyStamp(now) });
  try {
    requestCount = 0;
    savedScores = 0;
    const runId = await rpc("jbl_sync_claim_run", {
      p_mode: o.league ? `league:${o.league}` : o.force ? "forced" : "scheduled", p_dry: o.dry, p_started_ny: nyStamp(now), p_min_gap_minutes: MIN_GAP_MINUTES,
    });
    if (!runId) return json({ skipped: `another run started less than ${MIN_GAP_MINUTES} minutes ago` });
    const work = runSync(Number(runId), now, o);
    if (u.searchParams.get("wait") !== "1" && typeof EdgeRuntime !== "undefined") {
      EdgeRuntime.waitUntil(work);
      return json({ started: Number(runId), now_ny: nyStamp(now), see: "table jbl_sync_log" }, 202);
    }
    return json({ run: Number(runId), summary: await work });
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
}

if (typeof Deno !== "undefined") Deno.serve(handler);
