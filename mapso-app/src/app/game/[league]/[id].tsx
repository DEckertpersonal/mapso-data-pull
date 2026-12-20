import { Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { type ComponentRef, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { PENDING_NOTE } from '@/components/game-card';
import { StatsHelpLink } from '@/components/season-stats';
import { SeasonToDate } from '@/components/season-to-date';
import { TeamBar } from '@/components/team-bar';
import { Card, Empty, Loading, Pill, SectionTitle, T, TeamBadge } from '@/components/ui';
import { Readable, Spacing } from '@/constants/theme';
import { openInMaps, useDivisionGames, useHistory, useStandings, useTeamNames, useVenues, venueLabel } from '@/hooks/use-data';
import { useTheme } from '@/hooks/use-theme';
import { CELL_TEXT, MAX_TEXT_SCALE, useTableMetrics } from '@/components/table';
import { Game, gameStatus, PastGame, Standing } from '@/lib/api';
import { divisionName, ordinal, parseDivisionCode } from '@/lib/divisions';
import { lastSeasonMeetings, previousSeason } from '@/lib/history';
import { STAT_COLS, statLeader, statRows, type StatRow } from '@/lib/team-stats';
import { openTeam } from '@/lib/team-profile';
import { clock, friendlyDay, monthDay } from '@/lib/time';

/** Team badge size in the top card. */
const BADGE = 56;

function Side({ league, town, name, display, score, showScore, won, label, standing, place }: { league: string; town?: string; name: string; display: string; score: number; showScore: boolean; won: boolean; label: string; standing?: Standing; place?: number }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens this team's page"
      onPress={() => openTeam(league, name)}
      style={({ pressed }) => [styles.side, pressed && { opacity: 0.6 }]}>
      <TeamBadge name={name} town={town} size={BADGE} />
      <T variant="label" numberOfLines={2} style={{ textAlign: 'center' }}>{display}</T>
      <T variant="caption" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={MAX_TEXT_SCALE}>
        {label}
        {standing ? ` · ${standing.wins}-${standing.loss}${standing.tie ? `-${standing.tie}` : ''}` : ''}
        {standing && standing.gp > 0 && place ? ` · ${ordinal(place)}` : ''}
      </T>
      {showScore ? <T style={{ fontSize: 40, fontWeight: won ? '800' : '500', color: won ? t.text : t.textSecondary, fontVariant: ['tabular-nums'] }}>{score}</T> : null}
    </Pressable>
  );
}

export default function GameScreen() {
  const t = useTheme();
  const m = useTableMetrics();
  const { league, id } = useLocalSearchParams<{ league: string; id: string }>();
  const games = useDivisionGames(league);
  const standings = useStandings(league);
  const venues = useVenues();
  const history = useHistory();
  const names = useTeamNames();

  // The team bar shows once the badges in the top card have scrolled out of view.
  const headerHeight = useHeaderHeight();
  const page = useRef<ComponentRef<typeof View>>(null);
  const [pageY, setPageY] = useState(0);
  const covered = Math.max(0, headerHeight - pageY); // how much of the page sits behind the navigation bar
  const [cardY, setCardY] = useState(0);
  const [badgesY, setBadgesY] = useState(0);
  const [pastTeams, setPastTeams] = useState(false);

  if (games.loading && !games.data) return <Loading />;
  const game = games.data?.find(g => g.id === id);
  if (!game) return <View style={{ padding: Spacing.lg }}><Empty title="Game not found" body="It may have been removed from the league schedule." /></View>;

  const status = gameStatus(game);
  const final = status === 'final';
  const start = new Date(game.start);
  const table = standings.data ?? [];
  const find = (name: string) => table.findIndex(s => s.team === name);
  const h2h: Game[] = (games.data ?? []).filter(
    g => g.id !== game.id && gameStatus(g) === 'final' && [g.home, g.away].includes(game.home) && [g.home, g.away].includes(game.away),
  );

  const upcoming = status === 'upcoming';
  const statTable = statRows(table, games.data ?? []);
  const awayRow = statTable[find(game.away)];
  const homeRow = statTable[find(game.home)];

  return (
    <View
      ref={page}
      style={{ flex: 1 }}
      onLayout={() => page.current?.measureInWindow((_x, y) => setPageY(y))}>
      <ScrollView
        style={{ backgroundColor: t.background }}
        contentContainerStyle={[styles.body, Readable]}
        contentInsetAdjustmentBehavior="automatic"
        scrollEventThrottle={16}
        onScroll={e => setPastTeams(badgesY > 0 && e.nativeEvent.contentOffset.y + covered > cardY + badgesY + BADGE)}>
        <Stack.Screen options={{ title: upcoming ? 'Game Preview' : 'Game' }} />
        <View onLayout={e => setCardY(e.nativeEvent.layout.y)}>
          <Card>
            <View style={{ alignItems: 'center', gap: 4, marginBottom: Spacing.md }}>
              {final ? <Pill label={game.isForfeit ? 'FINAL · FORFEIT' : 'FINAL'} /> : status === 'pending' ? <Pill label="SCORE PENDING" tone="pending" /> : status === 'cancelled' ? <Pill label={game.rawStatus.toUpperCase()} /> : <Pill label="UPCOMING" tone="accent" />}
              <T variant="secondary">{friendlyDay(start)} · {clock(start)} · {game.week}</T>
              <T variant="caption">{divisionName(league)}</T>
            </View>
            <View style={styles.sides} onLayout={e => setBadgesY(e.nativeEvent.layout.y)}>
              <Side league={league} town={names.town(league, game.away)} name={game.away} display={names.plain(league, game.away)} label="Away" score={game.awayScore} showScore={final} won={final && game.awayScore > game.homeScore} standing={table[find(game.away)]} place={find(game.away) + 1} />
              <T variant="heading" style={{ color: t.textSecondary, marginTop: 20 }}>@</T>
              <Side league={league} town={names.town(league, game.home)} name={game.home} display={names.plain(league, game.home)} label="Home" score={game.homeScore} showScore={final} won={final && game.homeScore > game.awayScore} standing={table[find(game.home)]} place={find(game.home) + 1} />
            </View>
            {status === 'pending' ? <T variant="caption" style={{ textAlign: 'center', color: t.pending, marginTop: Spacing.sm }}>{PENDING_NOTE}</T> : null}
          </Card>
        </View>

        <SectionTitle>Gym</SectionTitle>
        <Card onPress={() => openInMaps(game.location, venues)}>
          <T variant="label">{venueLabel(game.location, venues)}</T>
          <T variant="caption" style={{ marginTop: 2 }}>{game.location}</T>
          <T variant="label" style={{ color: t.accent, marginTop: Spacing.sm }}>Get directions</T>
        </Card>

        {upcoming ? (
          <>
            <SectionTitle>Matchup</SectionTitle>
            <Matchup
              away={names.plain(league, game.away)}
              home={names.plain(league, game.home)}
              awayRow={awayRow}
              homeRow={homeRow}
              awayPlace={find(game.away) + 1}
              homePlace={find(game.home) + 1}
            />
          </>
        ) : null}

        {upcoming ? <SeasonToDate game={game} games={games.data ?? []} awayRow={awayRow} homeRow={homeRow} /> : null}

        <LastSeason league={league} away={game.away} home={game.home} history={history.data ?? []} />

        <SectionTitle>This season</SectionTitle>
        {h2h.length === 0 ? (
          <Empty title="First meeting this season" />
        ) : (
          <Card style={{ paddingVertical: Spacing.xs }}>
            {h2h.map((g, i) => {
              const winner = g.homeScore > g.awayScore ? g.home : g.awayScore > g.homeScore ? g.away : 'Tie';
              return (
                <View key={g.id} style={[styles.h2h, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }]}>
                  <T variant="secondary" {...CELL_TEXT} style={{ width: m.w(64) }}>{monthDay(new Date(g.start))}</T>
                  <T variant="body" style={{ flex: 1 }} numberOfLines={1}>{winner === 'Tie' ? 'Tie' : `${winner} won`}</T>
                  <T variant="label" {...CELL_TEXT} style={{ fontVariant: ['tabular-nums'] }}>{Math.max(g.homeScore, g.awayScore)}-{Math.min(g.homeScore, g.awayScore)}</T>
                </View>
              );
            })}
          </Card>
        )}
        {games.offline ? <T variant="caption" style={{ textAlign: 'center' }}>Offline: showing saved data.</T> : null}
      </ScrollView>
      {pastTeams ? (
        <TeamBar
          league={league}
          away={{ name: game.away, display: names.plain(league, game.away), town: names.town(league, game.away) }}
          home={{ name: game.home, display: names.plain(league, game.home), town: names.town(league, game.home) }}
          score={final ? [game.awayScore, game.homeScore] : undefined}
          top={covered}
        />
      ) : null}
    </View>
  );
}

/** Side-by-side season numbers for an upcoming game; the leader in each row is highlighted. */
function Matchup({ away, home, awayRow, homeRow, awayPlace, homePlace }: { away: string; home: string; awayRow?: StatRow; homeRow?: StatRow; awayPlace: number; homePlace: number }) {
  const t = useTheme();
  const rec = (s?: StatRow) => (s ? `${s.wins}-${s.loss}${s.tie ? `-${s.tie}` : ''}` : '--');
  const played = (s?: StatRow) => (s?.gp ?? 0) > 0;
  const both = played(awayRow) && played(homeRow);
  // key, label, away value, home value, leader (-1 away, 1 home, 0 neither), group heading above the row
  type Row = [string, string, string, string, number, string?];
  const rows: Row[] = [
    ['rec', 'Record', rec(awayRow), rec(homeRow), 0],
    ['place', 'Place', played(awayRow) ? ordinal(awayPlace) : '--', played(homeRow) ? ordinal(homePlace) : '--', both ? Math.sign(awayPlace - homePlace) : 0],
    ...STAT_COLS.map((c, i): Row => [
      c.key,
      c.short,
      awayRow ? c.text(awayRow) : '--',
      homeRow ? c.text(homeRow) : '--',
      statLeader(c, awayRow, homeRow),
      // Record's stats follow Record and Place without a new heading.
      c.group !== 'Record' && STAT_COLS[i - 1]?.group !== c.group ? c.group : undefined,
    ]),
    ['streak', 'Streak', awayRow?.streak || '--', homeRow?.streak || '--', 0, 'Form'],
  ];
  const leads = (side: number) => rows.filter(r => r[4] === side).length;
  const Value = ({ text, lead, right }: { text: string; lead: boolean; right?: boolean }) => (
    <View style={[styles.cmpSide, { alignItems: right ? 'flex-end' : 'flex-start' }]}>
      <T
        variant="body"
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
        style={[styles.cmpNum, lead && { fontWeight: '700', color: t.win, backgroundColor: t.winSoft, borderRadius: 6, overflow: 'hidden', paddingHorizontal: 6 }, !lead && { paddingHorizontal: 6 }]}>
        {text}
      </T>
    </View>
  );
  return (
    <Card style={{ paddingVertical: Spacing.sm }}>
      <View style={styles.cmpRow}>
        <View style={styles.cmpSide}>
          <T variant="label" numberOfLines={1}>{away}</T>
          {both ? <T variant="caption">Leads {leads(-1)}</T> : null}
        </View>
        <View style={styles.cmpMid} />
        <View style={[styles.cmpSide, { alignItems: 'flex-end' }]}>
          <T variant="label" numberOfLines={1}>{home}</T>
          {both ? <T variant="caption">Leads {leads(1)}</T> : null}
        </View>
      </View>
      {rows.map(([key, label, a, h, better, group]) => (
        <View key={key}>
          {group ? (
            <T variant="caption" maxFontSizeMultiplier={1.3} style={[styles.cmpGroup, { color: t.textSecondary }]}>{group.toUpperCase()}</T>
          ) : null}
          <View style={[styles.cmpRow, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }]}>
            <Value text={a} lead={better === -1} />
            <T variant="caption" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.3} style={styles.cmpMid}>{label}</T>
            <Value text={h} lead={better === 1} right />
          </View>
        </View>
      ))}
      {!played(awayRow) && !played(homeRow) ? (
        <T variant="caption" style={{ textAlign: 'center', marginTop: Spacing.xs }}>Numbers fill in after each team’s first game.</T>
      ) : (
        <View style={{ alignItems: 'center', marginTop: Spacing.sm, gap: 2 }}>
          <T variant="caption" style={{ textAlign: 'center' }}>Highlighted: the better number in each row.</T>
          <StatsHelpLink />
        </View>
      )}
    </Card>
  );
}



/** Keeps "Map-SO 48" on one line when the text wraps. */
const nbsp = (s: string) => s.replace(/ /g, '\u00A0').replace(/-/g, '\u2011');

/** Last season's meetings of these two teams, when last season's division is on file. */
function LastSeason({ league, away, home, history }: { league: string; away: string; home: string; history: PastGame[] }) {
  const t = useTheme();
  const m = useTableMetrics();
  const now = parseDivisionCode(league);
  const prev = previousSeason();
  // Only divisions whose previous grade was tracked (today: girls 5th grade in 2025-26).
  const tracked = now && history.some(g => g.season === prev && parseDivisionCode(g.league)?.gender === now.gender && parseDivisionCode(g.league)?.grade === now.grade - 1);
  if (!tracked) return null;
  const games = lastSeasonMeetings(history, league, away, home);
  const wins = (team: string) => games.filter(g => !g.isTie && (g.homeScore > g.awayScore ? g.home : g.away).toLowerCase() === team.toLowerCase()).length;
  const pts = (team: string) => games.reduce((n, g) => n + (g.home.toLowerCase() === team.toLowerCase() ? g.homeScore : g.awayScore), 0);
  const wa = wins(away);
  const wh = wins(home);
  const summary =
    wa === wh ? `Series split ${wa}-${wh}` : wa > wh ? `${away} won the series ${wa}-${wh}` : `${home} won the series ${wh}-${wa}`;
  return (
    <>
      <SectionTitle>Last season</SectionTitle>
      {games.length === 0 ? (
        <Empty title={`These teams did not meet in the ${prev} regular season`} />
      ) : (
        <Card style={{ paddingVertical: Spacing.sm }}>
          <T variant="label">{summary}</T>
          <T variant="caption" style={{ marginTop: 2 }}>
            {prev} · {divisionName(games[0].league)} ·{' '}
            <T variant="caption" style={wa > wh ? { fontWeight: '700', color: t.text } : undefined}>{nbsp(`${away} ${pts(away)}`)}</T>,{' '}
            <T variant="caption" style={wh > wa ? { fontWeight: '700', color: t.text } : undefined}>{nbsp(`${home} ${pts(home)}`)}</T>
          </T>
          {games.map(g => {
            return (
              <View key={g.date + g.home} style={[styles.h2h, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border, marginTop: Spacing.sm }]}>
                <T variant="secondary" {...CELL_TEXT} style={{ width: m.w(64) }}>{monthDay(new Date(+g.date.slice(0, 4), +g.date.slice(5, 7) - 1, +g.date.slice(8, 10)))}</T>
                <T variant="body" {...CELL_TEXT} adjustsFontSizeToFit minimumFontScale={0.75} style={{ flex: 1 }}>{g.away} @ {g.home}</T>
                <T variant="label" {...CELL_TEXT} style={{ fontVariant: ['tabular-nums'] }}>
                  {g.awayScore}-{g.homeScore}{g.isForfeit ? ' (F)' : ''}
                </T>
              </View>
            );
          })}
        </Card>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  cmpRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  cmpSide: { flex: 1 },
  cmpMid: { flex: 1.3, textAlign: 'center' },
  cmpNum: { fontVariant: ['tabular-nums'] },
  cmpGroup: { fontSize: 12, fontWeight: '700', letterSpacing: 0.5, textAlign: 'center', marginTop: Spacing.md, marginBottom: 4 },
  body: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 48 },
  sides: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  side: { flex: 1, alignItems: 'center', gap: 4 },
  h2h: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md },
});
