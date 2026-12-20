import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { HelpButton } from '@/components/help-button';
import { Card, SectionTitle, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTeamNames } from '@/hooks/use-data';
import { useTheme } from '@/hooks/use-theme';
import { CELL_TEXT, MAX_TEXT_SCALE } from '@/components/table';
import { Game, gameStatus } from '@/lib/api';
import type { StatRow } from '@/lib/team-stats';
import { monthDay } from '@/lib/time';
import { CURRENT_SEASON } from '@/lib/supabase';

// "Season To Date" on Game Preview: both teams' completed games, the opponents they share,
// and a few plain-language takeaways. Forfeits count in records but not in margins.

interface Result {
  game: Game;
  opp: string;
  us: number;
  them: number;
  forfeit: boolean;
  margin: number | null; // null for forfeits
  res: 'W' | 'L' | 'T';
}

function resultsFor(team: string, games: Game[], skipId: string): Result[] {
  return games
    .filter(g => g.id !== skipId && gameStatus(g) === 'final' && (g.home === team || g.away === team))
    .sort((a, b) => a.start - b.start)
    .map(g => {
      const home = g.home === team;
      const us = home ? g.homeScore : g.awayScore;
      const them = home ? g.awayScore : g.homeScore;
      return { game: g, opp: home ? g.away : g.home, us, them, forfeit: g.isForfeit, margin: g.isForfeit ? null : us - them, res: us > them ? 'W' : us < them ? 'L' : 'T' };
    });
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const margins = (rs: Result[]) => rs.map(r => r.margin).filter((m): m is number => m !== null);
const signed = (n: number, d = 1) => {
  const s = n.toFixed(d);
  return Number(s) > 0 ? `+${s}` : Number(s) === 0 ? (0).toFixed(d) : s;
};
const record = (rs: Result[]) => {
  const w = rs.filter(r => r.res === 'W').length;
  const l = rs.filter(r => r.res === 'L').length;
  const t = rs.filter(r => r.res === 'T').length;
  return `${w}-${l}${t ? `-${t}` : ''}`;
};
const HELP =
  `Each team's ${CURRENT_SEASON} JBL regular-season games only, from the scores JBL has posted, and the opponents both teams have played. ` +
  'Last season, playoff and non-JBL (tournament) games are not included.';
const openGame = (g: Game) => router.push({ pathname: '/game/[league]/[id]', params: { league: g.league, id: g.id } });

export function SeasonToDate({ game, games, awayRow, homeRow }: { game: Game; games: Game[]; awayRow?: StatRow; homeRow?: StatRow }) {
  const t = useTheme();
  const names = useTeamNames();
  const short = (n: string) => names.plain(game.league, n);
  const A = { team: game.away, name: short(game.away), rs: resultsFor(game.away, games, game.id), row: awayRow };
  const H = { team: game.home, name: short(game.home), rs: resultsFor(game.home, games, game.id), row: homeRow };
  if (A.rs.length === 0 && H.rs.length === 0) return null;

  // Shared opponents (not counting games against each other), in the order first played.
  const oppsOf = (rs: Result[]) => new Set(rs.map(r => r.opp).filter(o => o !== A.team && o !== H.team));
  const hOpps = oppsOf(H.rs);
  const shared = [...oppsOf(A.rs)].filter(o => hOpps.has(o));
  const vs = (rs: Result[], opp: string) => rs.filter(r => r.opp === opp);
  const sharedRows = shared.map(opp => {
    const a = vs(A.rs, opp);
    const h = vs(H.rs, opp);
    const am = avg(margins(a));
    const hm = avg(margins(h));
    return { opp, a, h, am, hm, better: am === null || hm === null || Math.abs(am - hm) < 1e-9 ? 0 : am > hm ? -1 : 1 };
  });
  const maxM = Math.max(10, ...A.rs.concat(H.rs).map(r => Math.abs(r.margin ?? 0)));

  const insights = buildInsights(A, H, sharedRows);

  return (
    <>
      <SectionTitle help={<HelpButton label="What Season To Date covers" title="Season To Date" message={HELP} />}>Season To Date</SectionTitle>

      {/* Every completed game, as margin bars */}
      <Card style={{ gap: Spacing.md }}>
        {[A, H].map(s => {
          const m = avg(margins(s.rs));
          return (
            <View key={s.team} style={{ gap: 6 }}>
              <View style={styles.between}>
                <T variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>{s.name}</T>
                <T variant="caption" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={MAX_TEXT_SCALE}>
                  {s.rs.length ? `${record(s.rs)} · avg margin ${m === null ? '--' : signed(m)}` : 'No games yet'}
                </T>
              </View>
              {s.rs.length ? <Bars rs={s.rs} max={maxM} name={short} /> : null}
            </View>
          );
        })}
        <T variant="caption">One bar per completed game, oldest first: green up is a win, red down is a loss, height is the margin. Tap a bar to open that game.</T>
      </Card>

      {/* Shared opponents */}
      {sharedRows.length > 0 ? (
        <Card style={{ paddingVertical: Spacing.sm }}>
          <T variant="label">Shared opponents ({sharedRows.length})</T>
          <SharedSummary A={A} H={H} rows={sharedRows} />
          <View style={[styles.sharedRow, { marginTop: Spacing.xs }]}>
            <T variant="caption" style={[styles.side, { fontWeight: '700' }]}>{A.name}</T>
            <T variant="caption" style={styles.mid}>Opponent</T>
            <T variant="caption" style={[styles.side, { textAlign: 'right', fontWeight: '700' }]}>{H.name}</T>
          </View>
          {sharedRows.map(r => (
            <View key={r.opp} style={[styles.sharedRow, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }]}>
              <Side rs={r.a} margin={r.am} lead={r.better === -1} max={maxM} />
              <T variant="body" numberOfLines={2} style={[styles.mid, { fontSize: 14 }]}>{short(r.opp)}</T>
              <Side rs={r.h} margin={r.hm} lead={r.better === 1} max={maxM} right />
            </View>
          ))}
          <T variant="caption" style={{ marginTop: Spacing.xs }}>Green: the better result against that opponent. Bars show the margin.</T>
        </Card>
      ) : (
        <Card>
          <T variant="secondary">No shared opponents yet.</T>
        </Card>
      )}

      {/* Takeaways */}
      {insights.length > 0 ? (
        <Card style={{ gap: Spacing.sm }}>
          <T variant="label">Takeaways</T>
          {insights.map(s => (
            <View key={s} style={{ flexDirection: 'row', gap: Spacing.sm }}>
              <T variant="body" style={{ color: t.textSecondary }}>•</T>
              <T variant="body" style={{ flex: 1, lineHeight: 21 }}>{s}</T>
            </View>
          ))}
          <T variant="caption">Based on completed games only; early-season numbers move a lot.</T>
        </Card>
      ) : null}
    </>
  );
}

type SideInfo = { team: string; name: string; rs: Result[]; row?: StatRow };
type SharedRow = { opp: string; a: Result[]; h: Result[]; am: number | null; hm: number | null; better: number };

function SharedSummary({ A, H, rows }: { A: SideInfo; H: SideInfo; rows: SharedRow[] }) {
  const line = (s: SideInfo, pick: (r: SharedRow) => Result[]) => {
    const rs = rows.flatMap(pick);
    const m = avg(margins(rs));
    return `${s.name} ${record(rs)}${m === null ? '' : `, avg ${signed(m)}`}`;
  };
  return <T variant="secondary" style={{ marginTop: 2 }}>{line(A, r => r.a)} · {line(H, r => r.h)}</T>;
}

function Side({ rs, margin, lead, max, right }: { rs: Result[]; margin: number | null; lead: boolean; max: number; right?: boolean }) {
  const t = useTheme();
  const w = margin === null ? 0 : Math.max(4, (Math.abs(margin) / max) * 100);
  return (
    <View style={[styles.side, { alignItems: right ? 'flex-end' : 'flex-start', gap: 4 }]}>
      {rs.map(r => (
        <Pressable key={r.game.id} onPress={() => openGame(r.game)} hitSlop={4}>
          <T
            variant="body"
            {...CELL_TEXT}
            style={[
              { fontSize: 14, fontVariant: ['tabular-nums'], paddingHorizontal: 6, color: r.res === 'W' ? t.win : r.res === 'L' ? t.accent : t.textSecondary },
              lead && { fontWeight: '700', backgroundColor: t.winSoft, borderRadius: 6, overflow: 'hidden' },
            ]}>
            {r.res} {r.us}-{r.them}{r.forfeit ? ' F' : ''}
          </T>
        </Pressable>
      ))}
      <View style={{ width: '100%', alignItems: right ? 'flex-end' : 'flex-start', paddingHorizontal: 6 }}>
        <View style={{ height: 6, borderRadius: 3, width: `${w}%`, backgroundColor: margin === null ? 'transparent' : margin >= 0 ? t.win : t.accent }} />
      </View>
    </View>
  );
}

function Bars({ rs, max, name }: { rs: Result[]; max: number; name: (n: string) => string }) {
  const t = useTheme();
  const H = 34;
  // Draw only the halves that have bars (an unbeaten team needs no space below the line).
  const up = rs.some(r => (r.margin ?? 0) > 0);
  const down = rs.some(r => (r.margin ?? 0) <= 0);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      {rs.map(r => {
        const m = r.margin ?? 0;
        const h = Math.max(3, (Math.abs(m) / max) * H);
        const color = r.forfeit ? t.textSecondary : m > 0 ? t.win : m < 0 ? t.accent : t.textSecondary;
        return (
          <Pressable
            key={r.game.id}
            onPress={() => openGame(r.game)}
            style={{ flex: 1, maxWidth: 26, alignItems: 'center' }}
            accessibilityLabel={`${monthDay(new Date(r.game.start))}: ${r.res} ${r.us}-${r.them} vs ${name(r.opp)}`}>
            {up ? <View style={{ height: H, justifyContent: 'flex-end' }}>{m > 0 ? <View style={[styles.bar, { height: h, backgroundColor: color }]} /> : null}</View> : null}
            <View style={{ height: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: t.border }} />
            {down ? <View style={{ height: H, justifyContent: 'flex-start' }}>{m <= 0 ? <View style={[styles.bar, { height: h, backgroundColor: color }]} /> : null}</View> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Up to four short, plain-language comparisons. */
function buildInsights(A: SideInfo, H: SideInfo, shared: SharedRow[]): string[] {
  const out: string[] = [];
  const both = A.rs.length > 0 && H.rs.length > 0;

  // 1. Shared opponents: who did better, and by how much.
  const comparable = shared.filter(r => r.am !== null && r.hm !== null);
  if (comparable.length) {
    const aBetter = comparable.filter(r => r.better === -1).length;
    const hBetter = comparable.filter(r => r.better === 1).length;
    const gap = avg(comparable.map(r => r.am! - r.hm!))!;
    const n = comparable.length;
    const of = `${n} shared opponent${n > 1 ? 's' : ''}`;
    if (aBetter === hBetter) out.push(`Against ${of}, the two teams have done about equally well.`);
    else {
      const [lead, lc, other] = aBetter > hBetter ? [A, aBetter, H] : [H, hBetter, A];
      const by = Math.abs(gap);
      out.push(`${lead.name} did better than ${other.name} against ${lc} of ${of}${by >= 0.5 ? `, by ${by.toFixed(1)} points a game on average` : ''}.`);
    }
  }

  // 2. Typical margin.
  const mA = avg(margins(A.rs));
  const mH = avg(margins(H.rs));
  const how = (s: SideInfo, m: number) =>
    m > 0.05 ? `${s.name} wins by ${m.toFixed(1)} points a game` : m < -0.05 ? `${s.name} loses by ${(-m).toFixed(1)} points a game` : `${s.name} breaks even`;
  if (both && mA !== null && mH !== null) out.push(`On average, ${how(A, mA)} and ${how(H, mH)}.`);

  // 3. Ratings gap (SRS): schedule-adjusted points per game.
  const sA = A.row?.rating?.srs;
  const sH = H.row?.rating?.srs;
  if (both && sA != null && sH != null) {
    const gap = sA - sH;
    if (Math.abs(gap) >= 1) {
      const [lead, other] = gap > 0 ? [A, H] : [H, A];
      out.push(`After adjusting for schedule (SRS), ${lead.name} rates about ${Math.abs(gap).toFixed(1)} points a game better than ${other.name}.`);
    } else out.push('After adjusting for schedule (SRS), the two teams rate within a point of each other.');
  }

  // 4. Form: last three results.
  const form = (s: SideInfo) => s.rs.slice(-3).map(r => r.res).join('-');
  const last = (s: SideInfo) => (s.rs.length > 3 ? ` (last 3)` : '');
  if (both) out.push(`Recent form, latest last: ${A.name} ${form(A)}${last(A)}, ${H.name} ${form(H)}${last(H)}.`);

  // Non-breaking hyphens keep "Map-SO" and "W-W-L" on one line.
  return out.slice(0, 4).map(x => x.replace(/-/g, '\u2011'));
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: Spacing.sm },
  sharedRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: Spacing.sm, gap: Spacing.xs },
  side: { flex: 1 },
  mid: { flex: 1, textAlign: 'center' },
  bar: { width: '100%', minWidth: 8, borderRadius: 3 },
});
