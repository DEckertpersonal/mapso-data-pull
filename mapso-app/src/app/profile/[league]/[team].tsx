import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, Empty, Loading, Pill, Screen, SectionTitle, T, TeamBadge } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { openInMaps, useDivisionGames, useHistory, useStandings, useTeamNames, useVenues, venueLabel } from '@/hooks/use-data';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { Game, gameStatus } from '@/lib/api';
import { divisionName, isMapSo, ordinal, parseDivisionCode } from '@/lib/divisions';
import { lastSeasonMeetings, previousSeason } from '@/lib/history';
import { CURRENT_SEASON } from '@/lib/supabase';
import { homeGyms, rankedStats, sideOf, TeamResult } from '@/lib/team-profile';
import { clock, countdown, friendlyDay, monthDay, weekday } from '@/lib/time';

function openGame(g: Game) {
  router.push({ pathname: '/game/[league]/[id]', params: { league: g.league, id: g.id } });
}

/** Profile of any team in a Map-SO division: record, ranked stats, form, schedule, vs Map-SO, gyms. */
export default function TeamProfileScreen() {
  const t = useTheme();
  const { league, team } = useLocalSearchParams<{ league: string; team: string }>();
  const games = useDivisionGames(league);
  const standings = useStandings(league);
  const names = useTeamNames();
  const venues = useVenues();
  const history = useHistory();
  const now = useNow();

  const table = standings.data ?? [];
  const all = games.data ?? [];
  const placeIdx = table.findIndex(s => s.team === team);
  const me = table[placeIdx];
  const mine = all.filter(g => g.home === team || g.away === team);
  const results = mine.map(g => sideOf(g, team)).filter((r): r is TeamResult => r.result != null);
  const next = mine.find(g => gameStatus(g, now) === 'upcoming');
  const stats = rankedStats(team, all, table);
  const gyms = homeGyms(team, all);
  const vsMapSo = mine.filter(g => isMapSo(g.home) || isMapSo(g.away));
  const town = names.town(league, team);

  // Last season's meetings with Map-SO, only where that division is on file (today: girls 5th grade).
  const div = parseDivisionCode(league);
  const tracked =
    !!div && (history.data ?? []).some(g => g.season === previousSeason() && parseDivisionCode(g.league)?.gender === div.gender && parseDivisionCode(g.league)?.grade === div.grade - 1);
  const lastSeason = tracked ? lastSeasonMeetings(history.data ?? [], league, team, 'Map-SO') : [];

  const record = me ? `${me.wins}-${me.loss}${me.tie ? `-${me.tie}` : ''}` : '--';
  const place = me && me.gp > 0 ? `${ordinal(placeIdx + 1)} of ${table.length}` : `-- of ${table.length || '--'}`;

  return (
    <>
      <Stack.Screen options={{ title: '' }} />
      <Screen
        hero={
          <View style={styles.hero}>
            <TeamBadge name={team} town={town} size={64} />
          </View>
        }
        title={team}
        subtitle={`${town ? `${town} · ` : ''}${divisionName(league)} · ${CURRENT_SEASON}`}
        updatedAt={games.updatedAt}
        offline={games.offline}
        refreshing={games.refreshing}
        onRefresh={() => {
          games.refresh();
          standings.refresh();
        }}>
        {games.loading && !games.data ? <Loading /> : null}
        {games.error ? <Empty title="Couldn’t load this team" body="Pull down to try again." /> : null}

        <View style={styles.stats}>
          <Stat label="Record" value={record} />
          <Stat label="Place" value={place} />
          <Stat label="Streak" value={me?.streak || '--'} />
        </View>

        {results.length > 0 ? <Form results={results.slice(-5)} /> : null}

        {next ? (
          <Card onPress={() => openGame(next)}>
            <View style={styles.rowBetween}>
              <Pill label="NEXT GAME" tone="accent" />
              <T variant="caption">{countdown(new Date(next.start), new Date(now))}</T>
            </View>
            <T variant="heading" style={{ marginTop: Spacing.sm }}>
              {next.home === team ? 'vs' : '@'} {next.home === team ? next.away : next.home}
            </T>
            <T variant="secondary">
              {friendlyDay(new Date(next.start))} · {clock(new Date(next.start))} · {venueLabel(next.location, venues)}
            </T>
          </Card>
        ) : null}

        {stats.length > 0 ? (
          <>
            <SectionTitle>Season stats</SectionTitle>
            <Card style={{ paddingVertical: Spacing.xs }}>
              {stats.map((s, i) => (
                <View key={s.label} style={[styles.statRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }]}>
                  <T variant="body" style={{ flex: 1 }}>{s.label}</T>
                  <T variant="label" style={{ fontVariant: ['tabular-nums'] }}>{s.value}</T>
                  <T variant="caption" style={{ width: 72, textAlign: 'right' }}>{s.rank ? `${ordinal(s.rank)} of ${s.of}` : ''}</T>
                </View>
              ))}
            </Card>
            <T variant="caption">Ranked within {divisionName(league)}. Strength of schedule is the winning percentage of the teams they have played.</T>
          </>
        ) : null}

        {results.length > 0 ? (
          <>
            <SectionTitle>Margins</SectionTitle>
            <Margins results={results} />
          </>
        ) : null}

        {vsMapSo.length > 0 || lastSeason.length > 0 ? (
          <>
            <SectionTitle>Against Map-SO</SectionTitle>
            <Card style={{ paddingVertical: Spacing.xs }}>
              {vsMapSo.map((g, i) => (
                <GameRow key={g.id} team={team} game={g} divider={i > 0} />
              ))}
              {lastSeason.map((g, i) => {
                const home = g.home.toLowerCase() === team.toLowerCase();
                const us = home ? g.homeScore : g.awayScore;
                const them = home ? g.awayScore : g.homeScore;
                return (
                  <View key={g.date + g.home} style={[styles.schedRow, (i > 0 || vsMapSo.length > 0) && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }]}>
                    <View style={{ width: 64 }}>
                      <T variant="caption">{previousSeason()}</T>
                      <T variant="label">{monthDay(new Date(+g.date.slice(0, 4), +g.date.slice(5, 7) - 1, +g.date.slice(8, 10)))}</T>
                    </View>
                    <T variant="body" style={{ flex: 1 }} numberOfLines={1}>{home ? 'vs' : '@'} Map-SO</T>
                    <ResultText us={us} them={them} />
                  </View>
                );
              })}
            </Card>
          </>
        ) : null}

        <SectionTitle>Schedule</SectionTitle>
        <Card style={{ paddingVertical: Spacing.xs }}>
          {mine.length === 0 ? <T variant="secondary" style={{ paddingVertical: Spacing.md }}>No games scheduled yet.</T> : null}
          {mine.map((g, i) => (
            <GameRow key={g.id} team={team} game={g} divider={i > 0} />
          ))}
        </Card>

        {gyms.length > 0 ? (
          <>
            <SectionTitle>Home gym{gyms.length > 1 ? 's' : ''}</SectionTitle>
            <Card style={{ paddingVertical: Spacing.xs }}>
              {gyms.map((loc, i) => (
                <Pressable
                  key={loc}
                  accessibilityRole="link"
                  accessibilityHint="Opens directions in Maps"
                  onPress={() => openInMaps(loc, venues)}
                  style={({ pressed }) => [styles.schedRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }, pressed && { opacity: 0.6 }]}>
                  <T variant="body" style={{ flex: 1 }} numberOfLines={1}>{venueLabel(loc, venues)}</T>
                  <T variant="caption" style={{ color: t.accent }}>Directions</T>
                </Pressable>
              ))}
            </Card>
          </>
        ) : null}
      </Screen>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const t = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: t.card }]}>
      <T variant="heading" numberOfLines={1} adjustsFontSizeToFit style={{ fontVariant: ['tabular-nums'] }}>{value}</T>
      <T variant="caption">{label}</T>
    </View>
  );
}

/** Last five results as W / L / T chips, oldest first. */
function Form({ results }: { results: TeamResult[] }) {
  const t = useTheme();
  return (
    <View style={styles.formRow} accessible accessibilityLabel={`Last ${results.length}: ${results.map(r => r.result).join(', ')}`}>
      <T variant="caption" style={{ marginRight: Spacing.xs }}>Last {results.length}</T>
      {results.map(r => (
        <View key={r.game.id} style={[styles.formChip, { backgroundColor: r.result === 'W' ? t.win : r.result === 'L' ? t.accent : t.textSecondary }]}>
          <T style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>{r.result}</T>
        </View>
      ))}
    </View>
  );
}

/** One bar per finished game: up for wins, down for losses, height = margin. */
function Margins({ results }: { results: TeamResult[] }) {
  const t = useTheme();
  const max = Math.max(10, ...results.map(r => Math.abs(r.us - r.them)));
  const H = 48;
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {results.map(r => {
          const m = r.us - r.them;
          const h = Math.max(3, (Math.abs(m) / max) * H);
          return (
            <Pressable key={r.game.id} onPress={() => openGame(r.game)} style={{ flex: 1, maxWidth: 28, alignItems: 'center' }} accessibilityLabel={`${r.result} ${r.us}-${r.them} vs ${r.opponent}`}>
              <View style={{ height: H, justifyContent: 'flex-end' }}>{m > 0 ? <View style={[styles.bar, { height: h, backgroundColor: t.win }]} /> : null}</View>
              <View style={{ height: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: t.border }} />
              <View style={{ height: H, justifyContent: 'flex-start' }}>{m <= 0 ? <View style={[styles.bar, { height: h, backgroundColor: m < 0 ? t.accent : t.textSecondary }]} /> : null}</View>
            </Pressable>
          );
        })}
      </View>
      <T variant="caption" style={{ marginTop: Spacing.sm }}>Each bar is one game: green above the line is a win, red below is a loss. Tap a bar to open the game.</T>
    </Card>
  );
}

function ResultText({ us, them }: { us: number; them: number }) {
  const t = useTheme();
  const r = us > them ? 'W' : us < them ? 'L' : 'T';
  return <T variant="label" style={{ color: r === 'W' ? t.win : r === 'L' ? t.accent : t.textSecondary, fontVariant: ['tabular-nums'] }}>{r} {us}-{them}</T>;
}

function GameRow({ team, game, divider }: { team: string; game: Game; divider: boolean }) {
  const t = useTheme();
  const s = sideOf(game, team);
  const d = new Date(game.start);
  const status = gameStatus(game);
  return (
    <Pressable
      onPress={() => openGame(game)}
      style={({ pressed }) => [styles.schedRow, divider && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }, pressed && { opacity: 0.6 }]}>
      <View style={{ width: 64 }}>
        <T variant="caption">{weekday(d)}</T>
        <T variant="label">{monthDay(d)}</T>
      </View>
      <T variant="body" numberOfLines={1} style={[{ flex: 1 }, isMapSo(s.opponent) && { fontWeight: '700' }]}>
        {s.home ? 'vs' : '@'} {s.opponent}
      </T>
      {status === 'final' ? (
        <ResultText us={s.us} them={s.them} />
      ) : (
        <T variant="label" style={{ color: status === 'pending' ? t.pending : t.textSecondary }}>
          {status === 'pending' ? 'Pending' : status === 'cancelled' ? game.rawStatus : clock(d)}
        </T>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: { marginTop: Spacing.sm },
  stats: { flexDirection: 'row', gap: Spacing.sm },
  stat: { flex: 1, borderRadius: 14, paddingVertical: Spacing.md, paddingHorizontal: Spacing.xs, alignItems: 'center', gap: 2 },
  formRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  formChip: { width: 24, height: 24, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md },
  schedRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md },
  bar: { width: '100%', minWidth: 10, borderRadius: 3 },
});
