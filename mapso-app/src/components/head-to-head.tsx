import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { CELL_TEXT, useTableMetrics } from '@/components/table';
import { Card, SectionTitle, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { usePastReportId, useTeamNames } from '@/hooks/use-data';
import { useTheme } from '@/hooks/use-theme';
import { Game, gameStatus, PastGame } from '@/lib/api';
import { parseDivisionCode } from '@/lib/divisions';
import { isPlayoff, lastSeasonMeetings, nonJblMeetings, previousSeason } from '@/lib/history';
import { CURRENT_SEASON } from '@/lib/supabase';
import { monthDay } from '@/lib/time';

/** One earlier meeting of the two teams, from any source. */
interface Meeting {
  key: string;
  date: Date;
  kind: 'jbl' | 'playoff' | 'tournament';
  round?: string;
  home: string;
  away: string;
  homeScore: number;
  awayScore: number;
  open?: () => void;
}

const dateOf = (iso: string) => new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const winnerOf = (g: Meeting) => (g.homeScore > g.awayScore ? g.home : g.awayScore > g.homeScore ? g.away : null);

/**
 * Every meeting of two teams on file: this season's JBL games, last season's JBL games and playoffs
 * (when that division is tracked), and Map-SO's non-JBL (tournament) games. A summary first, then
 * each season's games, each opening its game page or report. Non-JBL games are listed, never counted.
 */
export function HeadToHead({ game, games, history, nonJbl }: { game: Game; games: Game[]; history: PastGame[]; nonJbl: PastGame[] }) {
  const t = useTheme();
  const m = useTableMetrics();
  const names = useTeamNames();
  const reportId = usePastReportId();
  const { league, away, home } = game;
  const short = (n: string) => names.plain(league, n);
  const prev = previousSeason();

  const fromPast = (g: PastGame): Meeting => {
    const id = reportId(g);
    return {
      key: g.id ?? `${g.date}|${g.home}|${g.away}`,
      date: dateOf(g.date),
      kind: isPlayoff(g) ? 'playoff' : g.kind === 'tournament' ? 'tournament' : 'jbl',
      round: g.round,
      home: g.home,
      away: g.away,
      homeScore: g.homeScore,
      awayScore: g.awayScore,
      open: id ? () => router.push({ pathname: '/past/[season]/[league]/[id]', params: { season: g.season, league: g.league, id } }) : undefined,
    };
  };
  const byDate = (a: Meeting, b: Meeting) => b.date.getTime() - a.date.getTime();

  const thisSeason: Meeting[] = [
    ...games
      .filter(g => g.id !== game.id && gameStatus(g) === 'final' && [g.home, g.away].includes(home) && [g.home, g.away].includes(away))
      .map((g): Meeting => ({
        key: g.id, date: new Date(g.start), kind: 'jbl', home: g.home, away: g.away, homeScore: g.homeScore, awayScore: g.awayScore,
        open: () => router.push({ pathname: '/game/[league]/[id]', params: { league: g.league, id: g.id } }),
      })),
    ...nonJblMeetings(nonJbl, CURRENT_SEASON, league, away, home).map(fromPast),
  ].sort(byDate);

  // Last season counts only where the division's previous grade is on file (today: girls 5th grade in 2025-26).
  const now = parseDivisionCode(league);
  const tracked = !!now && history.some(g => g.season === prev && parseDivisionCode(g.league)?.gender === now.gender && parseDivisionCode(g.league)?.grade === now.grade - 1);
  const lastSeason: Meeting[] = tracked
    ? [...lastSeasonMeetings(history, league, away, home), ...nonJblMeetings(nonJbl, prev, league, away, home)].map(fromPast).sort(byDate)
    : [];

  const all = [...thisSeason, ...lastSeason];
  const counted = (ms: Meeting[]) => ms.filter(x => x.kind !== 'tournament');
  const wins = (ms: Meeting[], team: string) => ms.filter(x => { const w = winnerOf(x); return w !== null && same(w, team); }).length;
  /** "Westfield 2-1", "Even 1-1", with the leader first. */
  const tally = (ms: Meeting[], verb: string) => {
    const a = wins(ms, away);
    const h = wins(ms, home);
    if (a === h) return `Even ${a}-${h}`;
    return a > h ? `${short(away)} ${verb} ${a}-${h}` : `${short(home)} ${verb} ${h}-${a}`;
  };
  const jblAll = counted(all);
  const headline = jblAll.length === 0 ? 'No JBL meetings on file' : `${tally(jblAll, 'leads')} in JBL games`;

  const lines: string[] = [];
  const seasonLine = (season: string, ms: Meeting[], verb: string) => {
    const jbl = counted(ms);
    if (jbl.length === 0) return `${season}: no JBL meetings${season === CURRENT_SEASON ? ' yet' : ''}`;
    const rounds = jbl.filter(x => x.kind === 'playoff').map(x => x.round ?? 'playoffs');
    return `${season}: ${tally(jbl, verb)}${rounds.length ? `, including the playoff ${rounds.join(' and ')}` : ''}`;
  };
  lines.push(seasonLine(CURRENT_SEASON, thisSeason, 'leads'));
  if (tracked) lines.push(seasonLine(prev, lastSeason, 'won'));
  const tournaments = all.filter(x => x.kind === 'tournament');
  if (tournaments.length) lines.push(`Non-JBL games: ${tally(tournaments, 'won')}. Tournament games, listed but not counted.`);

  const covered = tracked ? `${CURRENT_SEASON} and ${prev}` : CURRENT_SEASON;
  return (
    <>
      <SectionTitle>Head to head</SectionTitle>
      <Card style={{ paddingVertical: Spacing.sm, gap: 4 }}>
        <T variant="label">{all.length === 0 ? 'First meeting' : headline}</T>
        {all.length === 0 ? (
          <T variant="caption">No earlier meetings on file for {covered}.</T>
        ) : (
          lines.map(l => <T key={l} variant="caption">{l}</T>)
        )}
      </Card>
      {[{ season: CURRENT_SEASON, ms: thisSeason }, ...(tracked ? [{ season: prev, ms: lastSeason }] : [])].map(({ season, ms }) =>
        ms.length === 0 ? null : (
          <Card key={season} style={{ paddingVertical: Spacing.sm }}>
            <T style={styles.groupTitle} {...CELL_TEXT}>{season}</T>
            {ms.map(g => {
              const w = winnerOf(g);
              const kind = g.kind === 'playoff' ? `Playoff ${g.round ?? 'game'}` : g.kind === 'tournament' ? 'Non-JBL game' : 'JBL';
              const row = (
                <>
                  <T variant="secondary" {...CELL_TEXT} style={{ width: m.w(56) }}>{monthDay(g.date)}</T>
                  <View style={{ flex: 1 }}>
                    <T variant="body" {...CELL_TEXT}>{w ? `${short(w)} won` : 'Tie'}</T>
                    <T variant="caption" {...CELL_TEXT}>{kind}</T>
                  </View>
                  <T variant="label" {...CELL_TEXT} style={{ fontVariant: ['tabular-nums'] }}>
                    {Math.max(g.homeScore, g.awayScore)}-{Math.min(g.homeScore, g.awayScore)}
                  </T>
                  <View style={{ width: 10 }}>
                    {g.open ? <SymbolView name="chevron.right" size={10} tintColor={t.textSecondary} fallback={<T variant="caption">›</T>} /> : null}
                  </View>
                </>
              );
              const style = [styles.row, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }];
              return g.open ? (
                <Pressable key={g.key} accessibilityRole="button" accessibilityHint="Opens the game" onPress={g.open} style={({ pressed }) => [style, pressed && { opacity: 0.6 }]}>
                  {row}
                </Pressable>
              ) : (
                <View key={g.key} style={style}>{row}</View>
              );
            })}
          </Card>
        ),
      )}
      {all.length > 0 ? <T variant="caption">Newest first. Rows with an arrow open the game. Non-JBL games don’t count in JBL standings or in the head-to-head record.</T> : null}
    </>
  );
}

const styles = StyleSheet.create({
  groupTitle: { fontSize: 16, fontWeight: '800', marginBottom: Spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.sm },
});
