// Dry run of the push-alerts rules against LIVE league data, with a pretend phone that follows all
// 13 Map-SO teams with every alert on. Sends nothing and writes nothing.
//   npx tsx scripts/dry-run-alerts.mts
import { toClubGame } from '../supabase/functions/push-alerts/index.ts';
import { addHours, ClubGame, Device, messagesFor, plan, RankSnapshot, Snapshot } from '../supabase/functions/push-alerts/plan.ts';

const URL = 'https://tfpmjybkehqacumxiyux.supabase.co/rest/v1/';
const KEY = 'sb_publishable_EgQq1GB1kKq-E7iSUcmn6w_83mHI1yh';
const get = async (path: string) => {
  const r = await fetch(URL + path, { headers: { apikey: KEY } });
  if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`);
  return r.json();
};

const rows = await get('v2_club_games?select=*&Season=eq.2026-27');
const games = (rows as Record<string, unknown>[]).map(toClubGame).filter((g): g is ClubGame => g !== null);
const teams = ((await get('v2_club_teams?select=League,Wins,Loss,Tie,Points,Rank,Teams&Season=eq.2026-27')) as Record<string, number | string>[]).map(t => ({
  league: String(t.League), wins: +t.Wins, loss: +t.Loss, tie: +t.Tie, points: +t.Points, rank: +t.Rank, teams: +t.Teams,
}));
const venueNames = new Map(((await get('ref_venues?select=location,short_name_alt')) as { location: string; short_name_alt: string }[]).map(v => [v.location, v.short_name_alt]));
const all = { final: true, gameday: true, change: true, recap: true };
const device: Device = { token: 'ExponentPushToken[pretend-phone]', prefs: Object.fromEntries(teams.map(t => [t.league, all])) };

console.log(`${games.length} Map-SO games loaded, ${games.filter(g => g.status === 'Final').length} final\n`);

function run(label: string, nowNy: string, snapshot: Snapshot[] = [], sent = new Set<string>(), rankSnapshot?: RankSnapshot[]) {
  const p = plan({ nowNy, games, teams, devices: [device], sentKeys: sent, snapshot, venueNames, rankSnapshot });
  const msgs = messagesFor(p.events, [device]);
  console.log(`=== ${label} (${nowNy} New York)${p.quiet ? ' QUIET HOURS: nothing sent' : ''}`);
  for (const e of p.events) console.log(`  [${e.kind}] ${e.title}\n      ${e.body}   -> ${msgs.get(e.key)?.length} phone(s)`);
  if (p.recap) for (const m of p.recap.perDevice) console.log(`  [recap] ${m.title}\n      ${m.body}`);
  if (!p.events.length && !p.recap && !p.quiet) console.log('  (nothing due)');
  console.log(`  snapshot rows to save: ${p.snapshotUpserts.length}\n`);
  return p;
}

const fridayMorning = '2026-12-04T07:05';
const first = run('First run Friday 7:05 AM (snapshot empty, so no change alerts)', fridayMorning);
run('Same morning, 5 minutes later (everything already sent)', '2026-12-04T07:10', first.snapshotUpserts,
  new Set(first.events.map(e => e.key)));

// Pretend the league moved one upcoming game by 1 hour and another to a new gym.
const future = games.filter(g => g.start > fridayMorning && g.status !== 'Final');
const changed = first.snapshotUpserts.map(s =>
  s.game_id === future[0]?.id && s.league === future[0]?.league ? { ...s, start_ny: addHours(s.start_ny!, -1) } :
  s.game_id === future[1]?.id && s.league === future[1]?.league ? { ...s, location: 'Some Other Gym' } : s);
const ch = run('Schedule changed (one game moved an hour, one gym changed)', '2026-12-04T09:00', changed);
console.log(`  -> change alerts: ${ch.events.filter(e => e.kind === 'change').length} (expected 2)\n`);

run('Night: 11:30 PM', '2026-12-04T23:30');
run('Saturday 7:00 AM (game day)', '2026-12-05T07:00', first.snapshotUpserts);
run('Monday 8:05 AM (weekly recap of Nov 30-Dec 6)', '2026-12-07T08:05', first.snapshotUpserts);

// Standings: pretend each team's last announced rank was one place lower (or higher, if last).
const ranked = teams.filter(t => t.rank && t.wins + t.loss + t.tie > 0);
const seen = run('Standings, first run (ranks only recorded)', '2026-12-13T15:00', first.snapshotUpserts, new Set(), []).rankUpserts;
console.log(`  -> ranks recorded: ${seen.length} of ${ranked.length} teams with games (expected equal)\n`);
const shifted: RankSnapshot[] = seen.map(r => ({ ...r, rank: r.rank === teams.find(t => t.league === r.league)!.teams ? r.rank - 1 : r.rank + 1 }));
const sent = new Set(first.events.map(e => e.key));
const p1 = run('Ranks changed: clock starts, nothing sent yet', '2026-12-13T15:05', first.snapshotUpserts, sent, shifted);
console.log(`  -> standings alerts: ${p1.events.filter(e => e.kind === 'standings').length} (expected 0)\n`);
const p2 = run('20 minutes later: still waiting', '2026-12-13T15:25', first.snapshotUpserts, sent, p1.rankUpserts);
console.log(`  -> standings alerts: ${p2.events.filter(e => e.kind === 'standings').length} (expected 0)\n`);
const waiting = p1.rankUpserts;
const p3 = run('35 minutes later: announced', '2026-12-13T15:40', first.snapshotUpserts, sent, waiting);
console.log(`  -> standings alerts: ${p3.events.filter(e => e.kind === 'standings').length} (expected ${ranked.length})\n`);
const p4 = run('Flicker: rank went back before 30 minutes', '2026-12-13T15:20', first.snapshotUpserts, sent,
  waiting.map(r => ({ ...r, pending_rank: r.rank === 1 ? 2 : r.rank - 1 })).map(r => ({ ...r, rank: teams.find(t => t.league === r.league)!.rank! })));
console.log(`  -> standings alerts: ${p4.events.filter(e => e.kind === 'standings').length} (expected 0), pending cleared: ${p4.rankUpserts.length}\n`);
const old: Device = { token: 'ExponentPushToken[app-1.0]', prefs: { [ranked[0].league]: { final: true, gameday: true, change: true, recap: true } } };
const off: Device = { token: 'ExponentPushToken[standings-off]', prefs: { [ranked[0].league]: { final: true, standings: false } } };
const m = messagesFor(p3.events.filter(e => e.league === ranked[0].league), [old, off]);
console.log(`App 1.0 phone (no standings switch, finals on) gets it: ${[...m.values()][0]?.some(x => x.to === old.token)} (expected true)`);
console.log(`Phone with standings off gets it: ${[...m.values()][0]?.some(x => x.to === off.token)} (expected false)`);
