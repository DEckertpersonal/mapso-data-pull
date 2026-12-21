import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { RowChevron } from '@/components/row-chevron';
import { SeasonStats } from '@/components/season-stats';
import { SeasonTeamStats } from '@/components/season-team-stats';
import { CELL_TEXT, MAX_TEXT_SCALE, useTableMetrics } from '@/components/table';
import { TeamName } from '@/components/team-name';
import { Card, Loading, Pill, SectionTitle, T, TeamBadge } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { openInMaps, useClubTeams, useDivisionGames, useStandings, useTeamNames, useVenues, venueLabel } from '@/hooks/use-data';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { Game, gameStatus } from '@/lib/api';
import { isMapSo, ordinal } from '@/lib/divisions';
import { placeByPoints } from '@/lib/team-stats';
import { clock, countdown, friendlyDay, numericMonthDay, weekday } from '@/lib/time';

function opponentOf(g: Game) {
  const home = isMapSo(g.home);
  return { name: home ? g.away : g.home, prefix: home ? 'vs' : '@', us: home ? g.homeScore : g.awayScore, them: home ? g.awayScore : g.homeScore };
}

function openGame(g: Game) {
  router.push({ pathname: '/game/[league]/[id]', params: { league: g.league, id: g.id } });
}

/** Everything about one Map-SO team: record, next game, last result, schedule. */
export function TeamOverview({ league }: { league: string }) {
  const t = useTheme();
  const venues = useVenues();
  const names = useTeamNames();
  const club = useClubTeams();
  const games = useDivisionGames(league);
  const standings = useStandings(league);
  const now = useNow();

  if (games.loading && !games.data) return <Loading />;
  if (games.error) return <T variant="secondary">Couldn’t load games. Pull down to try again.</T>;

  const ours = (games.data ?? []).filter(g => isMapSo(g.home) || isMapSo(g.away));
  const row = club.data?.find(c => c.league === league);
  const us = standings.data?.find(s => isMapSo(s.team));
  // Place by standings points, with ties shown ("T-1st"); the Map-SO team list's copy until the table loads.
  const place = us ? placeByPoints(standings.data ?? [], us.team) : row && row.wins + row.loss + row.tie > 0 ? `${row.tied ? 'T-' : ''}${ordinal(row.rank)}` : null;
  const next = ours.find(g => gameStatus(g, now) === 'upcoming');
  const played = ours.filter(g => gameStatus(g, now) === 'final' || gameStatus(g, now) === 'pending');
  const last = played.at(-1);

  return (
    <View style={{ gap: Spacing.md }}>
      {row ? (
        <View style={styles.stats}>
          <Stat label="Record" value={`${row.wins}-${row.loss}${row.tie ? `-${row.tie}` : ''}`} />
          <Stat label="Standing" value={place ?? '--'} />
          <Stat label="Points" value={String(row.points)} />
        </View>
      ) : null}

      {next ? (
        <Card onPress={() => openGame(next)}>
          <View style={styles.rowBetween}>
            <Pill label="NEXT GAME" tone="accent" />
            <T variant="caption">{countdown(new Date(next.start), new Date(now))}</T>
          </View>
          <View style={[styles.rowStart, { marginTop: Spacing.md }]}>
            <TeamBadge name={opponentOf(next).name} town={names.town(next.league, opponentOf(next).name)} size={44} />
            <View style={{ flex: 1 }}>
              <TeamName league={next.league} name={opponentOf(next).name} prefix={opponentOf(next).prefix} variant="heading" />
              <T variant="secondary">
                {friendlyDay(new Date(next.start))} · {clock(new Date(next.start))}
              </T>
            </View>
          </View>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Directions to ${venueLabel(next.location, venues)}`}
            accessibilityHint="Opens Google Maps"
            onPress={() => openInMaps(next.location, venues)}
            hitSlop={8}
            style={[styles.gym, { borderColor: t.border }]}>
            <T variant="label" style={{ color: t.accent }}>Directions</T>
          </Pressable>
        </Card>
      ) : null}

      {last ? <LastResult game={last} /> : null}

      <SeasonStats league={league} team="Map-SO" />

      <SeasonTeamStats league={league} played={ours.filter(g => gameStatus(g, now) === 'final').length} />

      <SectionTitle>Schedule</SectionTitle>
      <Card style={{ paddingVertical: Spacing.xs }}>
        {ours.length === 0 ? <T variant="secondary">No games scheduled yet.</T> : null}
        {ours.map((g, i) => (
          <ScheduleRow key={g.id} game={g} divider={i > 0} />
        ))}
      </Card>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const t = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: t.card }]}>
      <T variant="heading" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={MAX_TEXT_SCALE} style={{ fontVariant: ['tabular-nums'] }}>
        {value}
      </T>
      <T variant="caption" {...CELL_TEXT}>{label}</T>
    </View>
  );
}

function LastResult({ game }: { game: Game }) {
  const t = useTheme();
  const names = useTeamNames();
  const o = opponentOf(game);
  const status = gameStatus(game);
  const won = o.us > o.them;
  return (
    <Card onPress={() => openGame(game)}>
      <View style={styles.rowBetween}>
        <Pill label="LAST GAME" />
        <T variant="caption">{friendlyDay(new Date(game.start))}</T>
      </View>
      <View style={[styles.rowStart, { marginTop: Spacing.md }]}>
        <TeamBadge name={o.name} town={names.town(game.league, o.name)} size={44} />
        <View style={{ flex: 1 }}>
          <TeamName league={game.league} name={o.name} prefix={o.prefix} variant="heading" />
          {status === 'pending' ? (
            <T variant="secondary" style={{ color: t.pending }}>Score pending</T>
          ) : (
            <T variant="secondary">
              <T variant="label" style={{ color: won ? t.win : t.accent }}>{won ? 'W' : o.us === o.them ? 'T' : 'L'} </T>
              {o.us}-{o.them}
              {game.isForfeit ? ' (forfeit)' : ''}
            </T>
          )}
        </View>
      </View>
    </Card>
  );
}

function ScheduleRow({ game, divider }: { game: Game; divider: boolean }) {
  const t = useTheme();
  const m = useTableMetrics();
  const o = opponentOf(game);
  const d = new Date(game.start);
  const status = gameStatus(game);
  let right = clock(d);
  let color = t.textSecondary;
  if (status === 'final') {
    right = `${o.us > o.them ? 'W' : o.us === o.them ? 'T' : 'L'} ${o.us}-${o.them}`;
    color = o.us > o.them ? t.win : t.accent;
  } else if (status === 'pending') {
    right = 'Pending';
    color = t.pending;
  } else if (status === 'cancelled') {
    right = game.rawStatus;
  }
  return (
    <Pressable
      onPress={() => openGame(game)}
      style={({ pressed }) => [styles.schedRow, divider && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }, pressed && { opacity: 0.6 }]}>
      <View style={{ width: m.w(48) }}>
        <T variant="caption" {...CELL_TEXT}>{weekday(d)}</T>
        <T variant="caption" {...CELL_TEXT} style={{ fontVariant: ['tabular-nums'] }}>{numericMonthDay(d)}</T>
      </View>
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <TeamName league={game.league} name={o.name} prefix={o.prefix} />
      </View>
      <View style={styles.end}>
        <T variant="label" style={{ color, fontVariant: ['tabular-nums'] }}>{right}</T>
        <RowChevron />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', gap: Spacing.sm },
  stat: { flex: 1, borderRadius: 14, paddingVertical: Spacing.md, paddingHorizontal: Spacing.xs, alignItems: 'center', gap: 2 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowStart: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  gym: { marginTop: Spacing.md, paddingTop: Spacing.md, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.sm },
  schedRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md },
  end: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
