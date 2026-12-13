// push-alerts -- Supabase Edge Function that sends the MAPSO Hoops app's push alerts.
//
// Deployed in the "mapso" project (tfpmjybkehqacumxiyux). Called every 5 minutes by pg_cron
// (13_push_alerts_schedule.sql), 2 minutes after jbl-sync. Each run:
//   1. loads Map-SO games (v2_club_games), records (v2_club_teams), gym names (ref_venues),
//      phones (push_devices), alerts already sent (push_sent) and the schedule snapshot
//   2. plan.ts decides what is due: final scores, game day, schedule changes, Monday recap,
//      standings rank changes (push_rank_snapshot remembers the last announced rank)
//      (nothing between 10 PM and 7 AM New York time)
//   3. claims each alert in push_sent BEFORE sending, so two overlapping runs never send twice
//   4. sends through Expo's push service; phones that deleted the app are switched off
// The very first run (push_runs empty) only records what is already due, without sending, so turning
// alerts on never floods phones with last week's scores.
//
// ?dry=1      work out what would be sent and return it; sends nothing, writes nothing
// ?now=2026-12-07T08:05   (dry runs only) pretend it is this New York time
// jbl-sync also calls this right after it saves new scores, so finals go out without waiting for the
// next 5-minute slot. Two runs at once are safe: every alert is claimed in push_sent before sending.
//
// Uses the same database secret as jbl-sync (JBL_SYNC_DB_KEY, else SUPABASE_SERVICE_ROLE_KEY).

import { ClubGame, ClubTeam, Device, Message, messagesFor, plan, RankSnapshot, Snapshot } from "./plan.ts";

declare const Deno: any;
const SEASON = "2026-27";
const TZ = "America/New_York";
const EXPO_PUSH = "https://exp.host/--/api/v2/push/send";

const env = (k: string) => (typeof Deno !== "undefined" ? Deno.env.get(k) : (globalThis as any).process?.env?.[k]);

function dbHeaders() {
  const key = env("JBL_SYNC_DB_KEY") ?? env("SUPABASE_SERVICE_ROLE_KEY");
  if (!key) throw new Error("no database key");
  const h: Record<string, string> = { apikey: key, "Content-Type": "application/json" };
  if (!key.startsWith("sb_")) h.Authorization = `Bearer ${key}`;
  return h;
}

async function db(path: string, init: RequestInit = {}) {
  const r = await fetch(`${env("SUPABASE_URL")}/rest/v1/${path}`, {
    ...init,
    headers: { ...dbHeaders(), ...((init.headers as Record<string, string>) ?? {}) },
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`database ${path.split("?")[0]}: HTTP ${r.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}
const enc = encodeURIComponent;

export function nyNow(d = new Date()): string {
  const p: Record<string, string> = {};
  for (const x of new Intl.DateTimeFormat("en-US", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(d)) p[x.type] = x.value;
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export function toClubGame(r: Record<string, unknown>): ClubGame | null {
  const start = String(r["Start"] ?? "").slice(0, 16);
  const opponent = String(r["Opponent"] ?? "").replace(/^\s*(?:vs\.?|@)\s+/i, "");
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(start) || !opponent) return null;
  return {
    league: String(r["League"]),
    id: String(r["Game ID"]),
    start,
    homeAway: String(r["Home/Away"] ?? ""),
    opponent,
    location: String(r["Location"] ?? ""),
    status: String(r["Game_Status"] ?? ""),
    us: num(r["Map-SO Score"]),
    them: num(r["Opponent Score"]),
    forfeit: /^(true|1)$/i.test(String(r["Is Forfeit"] ?? "")),
  };
}

async function loadInputs() {
  const [games, teams, venues, devices, sent, snapshot, ranks] = await Promise.all([
    db(`v2_club_games?select=*&Season=eq.${enc(SEASON)}`),
    db(`v2_club_teams?select=League,Wins,Loss,Tie,Points,Rank,Teams&Season=eq.${enc(SEASON)}`),
    db(`ref_venues?select=location,short_name_alt`),
    db(`push_devices?select=token,prefs&disabled_at=is.null`),
    db(`push_sent?select=key&sent_at=gte.${enc(new Date(Date.now() - 60 * 86400000).toISOString())}`),
    db(`push_game_snapshot?select=league,game_id,start_ny,location,status`),
    db(`push_rank_snapshot?select=league,rank,pending_rank,pending_since`),
  ]);
  const runs: unknown[] = await db(`push_runs?select=id&limit=1`);
  return {
    games: (games as Record<string, unknown>[]).map(toClubGame).filter((g): g is ClubGame => g !== null),
    teams: (teams as Record<string, unknown>[]).map(t => ({
      league: String(t.League), wins: num(t.Wins), loss: num(t.Loss), tie: num(t.Tie),
      points: num(t.Points), rank: num(t.Rank), teams: num(t.Teams),
    })) as ClubTeam[],
    venueNames: new Map((venues as { location: string; short_name_alt: string }[]).map(v => [v.location, v.short_name_alt])),
    devices: devices as Device[],
    sentKeys: new Set((sent as { key: string }[]).map(s => s.key)),
    snapshot: snapshot as Snapshot[],
    rankSnapshot: ranks as RankSnapshot[],
    firstRun: runs.length === 0,
  };
}

/** Insert keys; returns only the ones this run inserted (another run may have claimed some). */
async function claim(keys: { key: string; devices: number }[]): Promise<Set<string>> {
  if (keys.length === 0) return new Set();
  const rows: { key: string }[] = await db("push_sent?on_conflict=key&select=key", {
    method: "POST",
    headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
    body: JSON.stringify(keys),
  });
  return new Set(rows.map(r => r.key));
}

async function send(messages: Message[]) {
  const dead: string[] = [];
  let ok = 0, failed = 0;
  for (let i = 0; i < messages.length; i += 100) {
    const batch = messages.slice(i, i + 100).map(m => ({ ...m, sound: "default" }));
    const r = await fetch(EXPO_PUSH, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", ...(env("EXPO_ACCESS_TOKEN") ? { Authorization: `Bearer ${env("EXPO_ACCESS_TOKEN")}` } : {}) },
      body: JSON.stringify(batch),
    });
    const json = await r.json().catch(() => ({}));
    const tickets: { status: string; details?: { error?: string } }[] = json.data ?? [];
    tickets.forEach((t, j) => {
      if (t.status === "ok") ok++;
      else {
        failed++;
        if (t.details?.error === "DeviceNotRegistered") dead.push(batch[j].to);
      }
    });
    if (!r.ok && tickets.length === 0) failed += batch.length;
  }
  for (const token of new Set(dead)) {
    await db(`push_devices?token=eq.${enc(token)}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ disabled_at: new Date().toISOString(), last_error: "DeviceNotRegistered" }),
    });
  }
  return { ok, failed, disabled: new Set(dead).size };
}

async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const dry = url.searchParams.get("dry") === "1";
  const override = url.searchParams.get("now");
  const nowNy = dry && override && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(override) ? override : nyNow();

  try {
    const input = await loadInputs();
    const p = plan({ nowNy, games: input.games, teams: input.teams, devices: input.devices, sentKeys: input.sentKeys, snapshot: input.snapshot, venueNames: input.venueNames, rankSnapshot: input.rankSnapshot });
    const byEvent = messagesFor(p.events, input.devices);

    if (dry) {
      return Response.json({
        nowNy,
        quiet: p.quiet,
        firstRun: input.firstRun,
        devices: input.devices.length,
        events: p.events.map(e => ({ key: e.key, title: e.title, body: e.body, phones: byEvent.get(e.key)?.length ?? 0 })),
        recap: p.recap ? { key: p.recap.key, phones: p.recap.perDevice.length, sample: p.recap.perDevice[0] ?? null } : null,
        snapshotUpserts: p.snapshotUpserts.length,
        rankUpserts: p.rankUpserts,
      });
    }

    // Remember the schedule first, so a failed send never turns into a repeated "change" alert.
    if (p.snapshotUpserts.length) {
      await db("push_game_snapshot?on_conflict=league,game_id", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify(p.snapshotUpserts.map(s => ({ ...s, updated_at: new Date().toISOString() }))),
      });
    }

    if (p.rankUpserts.length) {
      await db("push_rank_snapshot?on_conflict=league", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify(p.rankUpserts.map(r => ({ ...r, updated_at: new Date().toISOString() }))),
      });
    }

    const toClaim = p.events.map(e => ({ key: e.key, devices: byEvent.get(e.key)?.length ?? 0 }));
    if (p.recap) toClaim.push({ key: p.recap.key, devices: p.recap.perDevice.length });
    const claimed = await claim(toClaim);

    const outgoing: Message[] = [];
    for (const e of p.events) if (claimed.has(e.key)) outgoing.push(...(byEvent.get(e.key) ?? []));
    if (p.recap && claimed.has(p.recap.key)) outgoing.push(...p.recap.perDevice);
    // First run: record everything already due as sent, send nothing.
    const result = outgoing.length && !input.firstRun ? await send(outgoing) : { ok: 0, failed: 0, disabled: 0 };

    const summary = { nowNy, quiet: p.quiet, seeded: input.firstRun, events: [...claimed], messages: input.firstRun ? 0 : outgoing.length, ...result, snapshot: p.snapshotUpserts.length, ranks: p.rankUpserts.length };
    if (input.firstRun || claimed.size || p.snapshotUpserts.length || p.rankUpserts.length || result.failed) {
      await db("push_runs", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ dry: false, summary }) });
      await db(`push_runs?started_at=lt.${enc(new Date(Date.now() - 30 * 86400000).toISOString())}`, { method: "DELETE" });
      await db(`push_sent?sent_at=lt.${enc(new Date(Date.now() - 60 * 86400000).toISOString())}`, { method: "DELETE" });
    }
    return Response.json(summary);
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

if (typeof Deno !== "undefined") Deno.serve(handler);
