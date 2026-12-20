import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { CompareTable } from '@/components/compare-table';
import { PENDING_NOTE } from '@/components/game-card';
import { GamePage, type PageTeam } from '@/components/game-page';
import { PastGameLink } from '@/components/past-game-link';
import { PostGameReport } from '@/components/post-game-report';
import { StatsHelpLink } from '@/components/season-stats';
import { SeasonToDate } from '@/components/season-to-date';
import { Card, Empty, Loading, Pill, SectionTitle, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { openInMaps, useDivisionGames, useHistory, useNonJblGames, usePastReportId, useStandings, useTeamNames, useVenues, venueLabel } from '@/hooks/use-data';
import { useTheme } from '@/hooks/use-theme';
import { CELL_TEXT, useTableMetrics } from '@/components/table';
import { Game, gameStatus, PastGame } from '@/lib/api';
import { divisionName, isMapSo, ordinal, parseDivisionCode } from '@/lib/divisions';
import { isPlayoff, lastSeasonMeetings, nonJblMeetings, previousSeason } from '@/lib/history';
import { CURRENT_SEASON } from '@/lib/supabase';
import { STAT_COLS, statLeader, statRows, type StatRow } from '@/lib/team-stats';
import { clock, friendlyDay, monthDay } from '@/lib/time';

export default function GameScreen() {
  const t = useTheme();
  const m = useTableMetrics();
  const { league, id } = useLocalSearchParams<{ league: string; id: string }>();
  const games = useDivisionGames(league);
  const standings = useStandings(league);
  const venues = useVenues();
  const history = useHistory();
  const nonJbl = useNonJblGames();
  const names = useTeamNames();
  const reportId = usePastReportId();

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
  // Tournament meetings this season: listed, never counted.
  const h2hExtra = nonJblMeetings(nonJbl.data ?? [], CURRENT_SEASON, game.away, game.home).sort((a, b) => a.date.localeCompare(b.date));

  const upcoming = status === 'upcoming';
  const statTable = statRows(table, games.data ?? []);
  const awayRow = statTable[find(game.away)];
  const homeRow = statTable[find(game.home)];

  const team = (name: string, label: string): PageTeam => {
    const s = table[find(name)];
    const place = s && s.gp > 0 ? ` · ${ordinal(find(name) + 1)}` : '';
    return {
      name,
      display: names.plain(league, name),
      town: names.town(league, name),
      note: s ? `${label} · ${s.wins}-${s.loss}${s.tie ? `-${s.tie}` : ''}${place}` : label,
    };
  };

  return (
    <GamePage
      title={upcoming ? 'Game Preview' : 'Game'}
      league={league}
      away={team(game.away, 'Away')}
      home={team(game.home, 'Home')}
      score={final ? [game.awayScore, game.homeScore] : undefined}
      heading={
        <>
          {final ? <Pill label={game.isForfeit ? 'FINAL · FORFEIT' : 'FINAL'} /> : status === 'pending' ? <Pill label="SCORE PENDING" tone="pending" /> : status === 'cancelled' ? <Pill label={game.rawStatus.toUpperCase()} /> : <Pill label="UPCOMING" tone="accent" />}
          <T variant="secondary">{friendlyDay(start)} · {clock(start)} · {game.week}</T>
          <T variant="caption">{divisionName(league)}</T>
        </>
      }
      footnote={status === 'pending' ? <T variant="caption" style={{ textAlign: 'center', color: t.pending, marginTop: Spacing.sm }}>{PENDING_NOTE}</T> : null}>
      {final ? <PostGameReport game={game} /> : null}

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

      <LastSeason league={league} away={game.away} home={game.home} history={history.data ?? []} nonJbl={nonJbl.data ?? []} />

      <SectionTitle>This season</SectionTitle>
      {h2h.length === 0 && h2hExtra.length === 0 ? (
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
          {h2hExtra.map((g, i) => (
            <PastGameLink key={g.id} game={g} id={reportId(g)} arrow="shown" style={[styles.h2h, (h2h.length > 0 || i > 0) && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }]}>
              <T variant="secondary" {...CELL_TEXT} style={{ width: m.w(64) }}>{monthDay(dateOf(g.date))}</T>
              <View style={{ flex: 1 }}>
                <T variant="body" {...CELL_TEXT}>{winnerText(g)}</T>
                <T variant="caption" {...CELL_TEXT}>{NON_JBL}</T>
              </View>
              <T variant="label" {...CELL_TEXT} style={{ fontVariant: ['tabular-nums'] }}>{Math.max(g.homeScore, g.awayScore)}-{Math.min(g.homeScore, g.awayScore)}</T>
            </PastGameLink>
          ))}
        </Card>
      )}
      {h2hExtra.length > 0 ? <T variant="caption">Non-JBL games are tournament games. They don’t count in JBL standings.</T> : null}
      {games.offline ? <T variant="caption" style={{ textAlign: 'center' }}>Offline: showing saved data.</T> : null}
    </GamePage>
  );
}

/** Side-by-side season numbers for an upcoming game; the leader in each row is highlighted. */
function Matchup({ away, home, awayRow, homeRow, awayPlace, homePlace }: { away: string; home: string; awayRow?: StatRow; homeRow?: StatRow; awayPlace: number; homePlace: number }) {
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
  return (
    <Card style={{ paddingVertical: Spacing.sm }}>
      <CompareTable
        left={away}
        right={home}
        leftNote={both ? `Leads ${leads(-1)}` : undefined}
        rightNote={both ? `Leads ${leads(1)}` : undefined}
        rows={rows.map(([key, label, a, h, better, group]) => ({ key, label, left: a, right: h, better, group }))}
      />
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
function LastSeason({ league, away, home, history, nonJbl }: { league: string; away: string; home: string; history: PastGame[]; nonJbl: PastGame[] }) {
  const t = useTheme();
  const m = useTableMetrics();
  const reportId = usePastReportId();
  const now = parseDivisionCode(league);
  const prev = previousSeason();
  // Only divisions whose previous grade was tracked (today: girls 5th grade in 2025-26).
  const tracked = now && history.some(g => g.season === prev && parseDivisionCode(g.league)?.gender === now.gender && parseDivisionCode(g.league)?.grade === now.grade - 1);
  if (!tracked) return null;
  const games = lastSeasonMeetings(history, league, away, home);
  // Tournament meetings are listed with the rest but never counted in the series.
  const extra = nonJblMeetings(nonJbl, prev, away, home);
  const rows = [...games, ...extra].sort((a, b) => a.date.localeCompare(b.date));
  const wins = (team: string) => games.filter(g => !g.isTie && (g.homeScore > g.awayScore ? g.home : g.away).toLowerCase() === team.toLowerCase()).length;
  const pts = (team: string) => games.reduce((n, g) => n + (g.home.toLowerCase() === team.toLowerCase() ? g.homeScore : g.awayScore), 0);
  const wa = wins(away);
  const wh = wins(home);
  const summary =
    wa === wh ? `Series split ${wa}-${wh}` : wa > wh ? `${away} won the series ${wa}-${wh}` : `${home} won the series ${wh}-${wa}`;
  return (
    <>
      <SectionTitle>Last season</SectionTitle>
      {rows.length === 0 ? (
        // Last season's data is JBL's regular season plus Map-SO's own playoff and tournament games, nothing else.
        <Empty title={`These teams did not meet in the ${prev} regular season${isMapSo(away) || isMapSo(home) ? ', playoffs or tournaments' : ''}`} />
      ) : (
        <Card style={{ paddingVertical: Spacing.sm }}>
          {games.length > 0 ? (
            <>
              <T variant="label">{summary}</T>
              <T variant="caption" style={{ marginTop: 2 }}>
                {prev} · {divisionName(games[0].league)} ·{' '}
                <T variant="caption" style={wa > wh ? { fontWeight: '700', color: t.text } : undefined}>{nbsp(`${away} ${pts(away)}`)}</T>,{' '}
                <T variant="caption" style={wh > wa ? { fontWeight: '700', color: t.text } : undefined}>{nbsp(`${home} ${pts(home)}`)}</T>
              </T>
            </>
          ) : (
            <T variant="label">No JBL meetings in {prev}</T>
          )}
          {rows.map(g => {
            return (
              <PastGameLink key={g.id ?? g.date + g.home} game={g} id={reportId(g)} arrow="shown" style={[styles.h2h, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border, marginTop: Spacing.sm }]}>
                {isPlayoff(g) || g.kind === 'tournament' ? (
                  <>
                    <View style={{ width: m.w(64) }}>
                      <T variant="secondary" {...CELL_TEXT}>{monthDay(new Date(+g.date.slice(0, 4), +g.date.slice(5, 7) - 1, +g.date.slice(8, 10)))}</T>
                      {isPlayoff(g) ? <T variant="caption" {...CELL_TEXT}>{g.round}</T> : null}
                    </View>
                    <View style={{ flex: 1 }}>
                      <T variant="body" {...CELL_TEXT}>{g.away} @ {g.home}</T>
                      <T variant="caption" {...CELL_TEXT}>{isPlayoff(g) ? 'Playoffs' : NON_JBL}</T>
                    </View>
                  </>
                ) : (
                  <>
                    <T variant="secondary" {...CELL_TEXT} style={{ width: m.w(64) }}>{monthDay(new Date(+g.date.slice(0, 4), +g.date.slice(5, 7) - 1, +g.date.slice(8, 10)))}</T>
                    <T variant="body" {...CELL_TEXT} style={{ flex: 1 }}>{g.away} @ {g.home}</T>
                  </>
                )}
                <T variant="label" {...CELL_TEXT} style={{ fontVariant: ['tabular-nums'] }}>
                  {g.awayScore}-{g.homeScore}{g.isForfeit ? ' (F)' : ''}
                </T>
              </PastGameLink>
            );
          })}
        </Card>
      )}
      {extra.length > 0 ? <T variant="caption">Non-JBL games are tournament games. They don’t count in the series.</T> : null}
    </>
  );
}

const NON_JBL = 'Non-JBL game';
const dateOf = (iso: string) => new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const winnerText = (g: PastGame) => (g.isTie ? 'Tie' : `${g.homeScore > g.awayScore ? g.home : g.away} won`);

const styles = StyleSheet.create({
  h2h: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md },
});
