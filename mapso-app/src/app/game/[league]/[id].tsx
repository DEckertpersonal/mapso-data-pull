import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { HeadToHead } from '@/components/head-to-head';
import { HelpButton } from '@/components/help-button';
import { CompareTable } from '@/components/compare-table';
import { PENDING_NOTE } from '@/components/game-card';
import { GamePage, type PageTeam } from '@/components/game-page';
import { PostGameReport } from '@/components/post-game-report';
import { StatsHelpLink } from '@/components/season-stats';
import { SeasonToDate } from '@/components/season-to-date';
import { Card, Empty, Loading, Pill, SectionTitle, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { openInMaps, useDivisionGames, useHistory, useNonJblGames, useStandings, useTeamNames, useVenues, venueLabel } from '@/hooks/use-data';
import { useTheme } from '@/hooks/use-theme';
import { gameStatus } from '@/lib/api';
import { divisionName } from '@/lib/divisions';
import { CURRENT_SEASON } from '@/lib/supabase';
import { placeOf, STAT_COLS, statLeader, statRows, type StatRow } from '@/lib/team-stats';
import { clock, friendlyDay } from '@/lib/time';

export default function GameScreen() {
  const t = useTheme();
  const { league, id } = useLocalSearchParams<{ league: string; id: string }>();
  const games = useDivisionGames(league);
  const standings = useStandings(league);
  const venues = useVenues();
  const history = useHistory();
  const nonJbl = useNonJblGames();
  const names = useTeamNames();

  if (games.loading && !games.data) return <Loading />;
  const game = games.data?.find(g => g.id === id);
  if (!game) return <View style={{ padding: Spacing.lg }}><Empty title="Game not found" body="It may have been removed from the league schedule." /></View>;

  const status = gameStatus(game);
  const final = status === 'final';
  const start = new Date(game.start);
  const table = standings.data ?? [];
  const find = (name: string) => table.findIndex(s => s.team === name);

  const upcoming = status === 'upcoming';
  const statTable = statRows(table, games.data ?? []);
  const awayRow = statTable[find(game.away)];
  const homeRow = statTable[find(game.home)];

  const team = (name: string, label: string): PageTeam => {
    const s = table[find(name)];
    const p = placeOf(table, name);
    const place = p ? ` · ${p.text}` : '';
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
          <SectionTitle help={<HelpButton label="What Matchup covers" title="Matchup" message={MATCHUP_HELP} />}>Matchup</SectionTitle>
          <Matchup
            away={names.plain(league, game.away)}
            home={names.plain(league, game.home)}
            awayRow={awayRow}
            homeRow={homeRow}
            awayPlace={placeOf(table, game.away)}
            homePlace={placeOf(table, game.home)}
          />
        </>
      ) : null}

      {upcoming ? <SeasonToDate game={game} games={games.data ?? []} awayRow={awayRow} homeRow={homeRow} /> : null}

      <HeadToHead game={game} games={games.data ?? []} history={history.data ?? []} nonJbl={nonJbl.data ?? []} />

      {games.offline ? <T variant="caption" style={{ textAlign: 'center' }}>Offline: showing saved data.</T> : null}
    </GamePage>
  );
}

type Place = ReturnType<typeof placeOf>;

/** Side-by-side season numbers for an upcoming game; the leader in each row is highlighted. */
function Matchup({ away, home, awayRow, homeRow, awayPlace, homePlace }: { away: string; home: string; awayRow?: StatRow; homeRow?: StatRow; awayPlace: Place; homePlace: Place }) {
  const rec = (s?: StatRow) => (s ? `${s.wins}-${s.loss}${s.tie ? `-${s.tie}` : ''}` : '--');
  const played = (s?: StatRow) => (s?.gp ?? 0) > 0;
  const both = played(awayRow) && played(homeRow);
  // key, label, away value, home value, leader (-1 away, 1 home, 0 neither), group heading above the row
  type Row = [string, string, string, string, number, string?];
  const rows: Row[] = [
    ['rec', 'Record', rec(awayRow), rec(homeRow), 0],
    // Same points: both "T-1st" and neither highlighted.
    ['place', 'Place', awayPlace?.text ?? '--', homePlace?.text ?? '--', both && awayPlace && homePlace ? Math.sign(awayPlace.rank - homePlace.rank) : 0],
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

const MATCHUP_HELP =
  `Both teams' ${CURRENT_SEASON} JBL regular-season numbers only, from the scores JBL has posted. ` +
  'Last season, playoff and non-JBL (tournament) games are not included.';
