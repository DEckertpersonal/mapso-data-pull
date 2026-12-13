import { Stack, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { PENDING_NOTE } from '@/components/game-card';
import { Card, Empty, Loading, Pill, SectionTitle, T, TeamBadge } from '@/components/ui';
import { Readable, Spacing } from '@/constants/theme';
import { openInMaps, useDivisionGames, useHistory, useStandings, useTeamNames, useVenues, venueLabel } from '@/hooks/use-data';
import { useTheme } from '@/hooks/use-theme';
import { Game, gameStatus, PastGame, Standing } from '@/lib/api';
import { divisionName, ordinal, parseDivisionCode } from '@/lib/divisions';
import { lastSeasonMeetings, previousSeason } from '@/lib/history';
import { openTeam } from '@/lib/team-profile';
import { clock, friendlyDay, monthDay } from '@/lib/time';

function Side({ league, town, name, score, showScore, won, label, standing, place }: { league: string; town?: string; name: string; score: number; showScore: boolean; won: boolean; label: string; standing?: Standing; place?: number }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens this team's page"
      onPress={() => openTeam(league, name)}
      style={({ pressed }) => [styles.side, pressed && { opacity: 0.6 }]}>
      <TeamBadge name={name} town={town} size={56} />
      <T variant="label" numberOfLines={2} style={{ textAlign: 'center' }}>{name}</T>
      <T variant="caption">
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
  const { league, id } = useLocalSearchParams<{ league: string; id: string }>();
  const games = useDivisionGames(league);
  const standings = useStandings(league);
  const venues = useVenues();
  const history = useHistory();
  const names = useTeamNames();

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
  const awayRow = table[find(game.away)];
  const homeRow = table[find(game.home)];

  return (
    <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={[styles.body, Readable]} contentInsetAdjustmentBehavior="automatic">
      <Stack.Screen options={{ title: upcoming ? 'Game Preview' : 'Game' }} />
      <Card>
        <View style={{ alignItems: 'center', gap: 4, marginBottom: Spacing.md }}>
          {final ? <Pill label={game.isForfeit ? 'FINAL · FORFEIT' : 'FINAL'} /> : status === 'pending' ? <Pill label="SCORE PENDING" tone="pending" /> : status === 'cancelled' ? <Pill label={game.rawStatus.toUpperCase()} /> : <Pill label="UPCOMING" tone="accent" />}
          <T variant="secondary">{friendlyDay(start)} · {clock(start)} · {game.week}</T>
          <T variant="caption">{divisionName(league)}</T>
        </View>
        <View style={styles.sides}>
          <Side league={league} town={names.town(league, game.away)} name={game.away} label="Away" score={game.awayScore} showScore={final} won={final && game.awayScore > game.homeScore} standing={table[find(game.away)]} place={find(game.away) + 1} />
          <T variant="heading" style={{ color: t.textSecondary, marginTop: 20 }}>@</T>
          <Side league={league} town={names.town(league, game.home)} name={game.home} label="Home" score={game.homeScore} showScore={final} won={final && game.homeScore > game.awayScore} standing={table[find(game.home)]} place={find(game.home) + 1} />
        </View>
        {status === 'pending' ? <T variant="caption" style={{ textAlign: 'center', color: t.pending, marginTop: Spacing.sm }}>{PENDING_NOTE}</T> : null}
      </Card>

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
            away={names.compact(league, game.away)}
            home={names.compact(league, game.home)}
            awayRow={awayRow}
            homeRow={homeRow}
            awayPlace={find(game.away) + 1}
            homePlace={find(game.home) + 1}
          />
        </>
      ) : null}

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
                <T variant="secondary" style={{ width: 64 }}>{monthDay(new Date(g.start))}</T>
                <T variant="body" style={{ flex: 1 }} numberOfLines={1}>{winner === 'Tie' ? 'Tie' : `${winner} won`}</T>
                <T variant="label" style={{ fontVariant: ['tabular-nums'] }}>{Math.max(g.homeScore, g.awayScore)}-{Math.min(g.homeScore, g.awayScore)}</T>
              </View>
            );
          })}
        </Card>
      )}
      {games.offline ? <T variant="caption" style={{ textAlign: 'center' }}>Offline: showing saved data.</T> : null}
    </ScrollView>
  );
}

const perGame = (n: number, gp: number) => (gp > 0 ? (n / gp).toFixed(1) : '--');

/** Side-by-side numbers for an upcoming game (the website's Game Preview comparison). */
function Matchup({ away, home, awayRow, homeRow, awayPlace, homePlace }: { away: string; home: string; awayRow?: Standing; homeRow?: Standing; awayPlace: number; homePlace: number }) {
  const t = useTheme();
  const rec = (s?: Standing) => (s ? `${s.wins}-${s.loss}${s.tie ? `-${s.tie}` : ''}` : '--');
  const played = (s?: Standing) => (s?.gp ?? 0) > 0;
  const rows: [string, string, string, number][] = [
    // label, away value, home value, which side is better (-1 away, 1 home, 0 neither)
    ['Record', rec(awayRow), rec(homeRow), 0],
    ['Place', played(awayRow) ? ordinal(awayPlace) : '--', played(homeRow) ? ordinal(homePlace) : '--', played(awayRow) && played(homeRow) ? Math.sign(awayPlace - homePlace) : 0],
    ['Points per game', perGame(awayRow?.pf ?? 0, awayRow?.gp ?? 0), perGame(homeRow?.pf ?? 0, homeRow?.gp ?? 0), 0],
    ['Allowed per game', perGame(awayRow?.pa ?? 0, awayRow?.gp ?? 0), perGame(homeRow?.pa ?? 0, homeRow?.gp ?? 0), 0],
    ['Point difference', played(awayRow) ? signed(awayRow!.diff) : '--', played(homeRow) ? signed(homeRow!.diff) : '--', 0],
    ['Streak', awayRow?.streak || '--', homeRow?.streak || '--', 0],
  ];
  return (
    <Card style={{ paddingVertical: Spacing.sm }}>
      <View style={styles.cmpRow}>
        <T variant="label" numberOfLines={1} style={styles.cmpSide}>{away}</T>
        <View style={styles.cmpMid} />
        <T variant="label" numberOfLines={1} style={[styles.cmpSide, { textAlign: 'right' }]}>{home}</T>
      </View>
      {rows.map(([label, a, h, better]) => (
        <View key={label} style={[styles.cmpRow, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }]}>
          <T variant="body" style={[styles.cmpSide, styles.cmpNum, better === -1 && { fontWeight: '700' }]}>{a}</T>
          <T variant="caption" style={styles.cmpMid}>{label}</T>
          <T variant="body" style={[styles.cmpSide, styles.cmpNum, { textAlign: 'right' }, better === 1 && { fontWeight: '700' }]}>{h}</T>
        </View>
      ))}
      {!played(awayRow) && !played(homeRow) ? (
        <T variant="caption" style={{ textAlign: 'center', marginTop: Spacing.xs }}>Numbers fill in after each team’s first game.</T>
      ) : null}
    </Card>
  );
}

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

/** Last season's meetings of these two teams, when last season's division is on file. */
function LastSeason({ league, away, home, history }: { league: string; away: string; home: string; history: PastGame[] }) {
  const t = useTheme();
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
        <Empty title="These teams did not meet last season" />
      ) : (
        <Card style={{ paddingVertical: Spacing.sm }}>
          <T variant="label">{summary}</T>
          <T variant="caption" style={{ marginTop: 2 }}>
            {prev} · {divisionName(games[0].league)} · Combined: {away} {pts(away)}, {home} {pts(home)}
          </T>
          {games.map(g => {
            return (
              <View key={g.date + g.home} style={[styles.h2h, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border, marginTop: Spacing.sm }]}>
                <T variant="secondary" style={{ width: 64 }}>{monthDay(new Date(+g.date.slice(0, 4), +g.date.slice(5, 7) - 1, +g.date.slice(8, 10)))}</T>
                <T variant="body" numberOfLines={1} style={{ flex: 1 }}>{g.away} @ {g.home}</T>
                <T variant="label" style={{ fontVariant: ['tabular-nums'] }}>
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
  body: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 48 },
  sides: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  side: { flex: 1, alignItems: 'center', gap: 4 },
  h2h: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md },
});
