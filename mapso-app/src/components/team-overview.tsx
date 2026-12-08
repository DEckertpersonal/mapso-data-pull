import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, Loading, Pill, SectionTitle, T, TeamBadge } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { openInMaps, useClubTeams, useDivisionGames, useVenues, venueLabel } from '@/hooks/use-data';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { Game, gameStatus } from '@/lib/api';
import { isMapSo, ordinal } from '@/lib/divisions';
import { clock, countdown, friendlyDay, monthDay, weekday } from '@/lib/time';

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
  const club = useClubTeams();
  const games = useDivisionGames(league);
  const now = useNow();

  if (games.loading && !games.data) return <Loading />;
  if (games.error) return <T variant="secondary">Couldn’t load games. Pull down to try again.</T>;

  const ours = (games.data ?? []).filter(g => isMapSo(g.home) || isMapSo(g.away));
  const row = club.data?.find(c => c.league === league);
  const next = ours.find(g => gameStatus(g, now) === 'upcoming');
  const played = ours.filter(g => gameStatus(g, now) === 'final' || gameStatus(g, now) === 'pending');
  const last = played.at(-1);

  return (
    <View style={{ gap: Spacing.md }}>
      {row ? (
        <View style={styles.stats}>
          <Stat label="Record" value={`${row.wins}-${row.loss}${row.tie ? `-${row.tie}` : ''}`} />
          <Stat label="Standing" value={row.wins + row.loss + row.tie > 0 ? `${ordinal(row.rank)} of ${row.teams}` : `-- of ${row.teams}`} />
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
            <TeamBadge name={opponentOf(next).name} size={44} />
            <View style={{ flex: 1 }}>
              <T variant="heading">
                {opponentOf(next).prefix} {opponentOf(next).name}
              </T>
              <T variant="secondary">
                {friendlyDay(new Date(next.start))} · {clock(new Date(next.start))}
              </T>
            </View>
          </View>
          <Pressable
            accessibilityRole="link"
            accessibilityHint="Opens directions in Maps"
            onPress={() => openInMaps(next.location, venues)}
            style={[styles.gym, { borderColor: t.border }]}>
            <T variant="label" style={{ color: t.accent }} numberOfLines={1}>
              {venueLabel(next.location, venues)}
            </T>
            <T variant="caption">Directions</T>
          </Pressable>
        </Card>
      ) : null}

      {last ? <LastResult game={last} /> : null}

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
      <T variant="heading" style={{ fontVariant: ['tabular-nums'] }}>{value}</T>
      <T variant="caption">{label}</T>
    </View>
  );
}

function LastResult({ game }: { game: Game }) {
  const t = useTheme();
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
        <TeamBadge name={o.name} size={44} />
        <View style={{ flex: 1 }}>
          <T variant="heading">
            {o.prefix} {o.name}
          </T>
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
      <View style={{ width: 64 }}>
        <T variant="caption">{weekday(d)}</T>
        <T variant="label">{monthDay(d)}</T>
      </View>
      <T variant="body" numberOfLines={1} style={{ flex: 1 }}>
        {o.prefix} {o.name}
      </T>
      <T variant="label" style={{ color, fontVariant: ['tabular-nums'] }}>{right}</T>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', gap: Spacing.sm },
  stat: { flex: 1, borderRadius: 14, paddingVertical: Spacing.md, alignItems: 'center', gap: 2 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowStart: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  gym: { marginTop: Spacing.md, paddingTop: Spacing.md, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.sm },
  schedRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md },
});
