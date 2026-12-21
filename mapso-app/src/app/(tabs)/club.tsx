import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { GameCard } from '@/components/game-card';
import { Card, Empty, Loading, Logo, Screen, SectionTitle, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useClubGames, useClubTeams } from '@/hooks/use-data';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { gameStatus } from '@/lib/api';
import { divisionName, ordinal, sortDivisions } from '@/lib/divisions';
import { clock, friendlyDay } from '@/lib/time';

export default function ClubScreen() {
  const t = useTheme();
  const teams = useClubTeams();
  const games = useClubGames();
  const now = useNow();

  if (teams.loading && !teams.data) return <Screen title="Map-SO"><Loading /></Screen>;

  const rows = teams.data ?? [];
  const order = sortDivisions(rows.map(r => r.league));
  const totals = rows.reduce((a, r) => ({ w: a.w + r.wins, l: a.l + r.loss, t: a.t + r.tie }), { w: 0, l: 0, t: 0 });

  // This week = the next 7 days, plus anything from the last 2 days still waiting on a score.
  const thisWeek = (games.data ?? []).filter(
    g => (g.start >= now - 2 * 86400000 && gameStatus(g, now) === 'pending') || (g.start >= now - 3 * 3600000 && g.start < now + 7 * 86400000),
  );

  const nextFor = (league: string) => (games.data ?? []).find(g => g.league === league && gameStatus(g, now) === 'upcoming');

  return (
    <Screen
      hero={<Logo height={96} style={{ alignSelf: 'center', marginVertical: Spacing.sm }} />}
      title="Map-SO"
      subtitle={`${rows.length} teams · ${totals.w}-${totals.l}${totals.t ? `-${totals.t}` : ''} this season`}
      updatedAt={teams.updatedAt}
      offline={teams.offline}
      refreshing={teams.refreshing}
      onRefresh={() => {
        teams.refresh();
        games.refresh();
      }}>
      {teams.error ? <Empty title="Couldn’t load Map-SO teams" body="Pull down to try again." /> : null}

      <SectionTitle>This Week</SectionTitle>
      {thisWeek.length === 0 ? <Empty title="No Map-SO games in the next 7 days" /> : null}
      {thisWeek.map(g => (
        <GameCard key={`${g.league}-${g.id}`} game={g} showDate showDivision />
      ))}

      <SectionTitle>Teams</SectionTitle>
      <View style={styles.grid}>
        {order.map(league => {
          const r = rows.find(x => x.league === league)!;
          const next = nextFor(league);
          const played = r.wins + r.loss + r.tie > 0;
          return (
            <Card key={league} style={styles.tile} onPress={() => router.push({ pathname: '/team/[league]', params: { league } })}>
              <T variant="label" numberOfLines={1}>{divisionName(league)}</T>
              <T variant="heading" style={{ marginTop: Spacing.sm, fontVariant: ['tabular-nums'] }}>
                {r.wins}-{r.loss}{r.tie ? `-${r.tie}` : ''}
              </T>
              <T variant="caption">{played ? `${r.tied ? 'T-' : ''}${ordinal(r.rank)}` : `${r.teams} teams`}</T>
              {next ? (
                <T variant="caption" numberOfLines={1} style={{ marginTop: Spacing.sm, color: t.text }}>
                  Next: {friendlyDay(new Date(next.start))} {clock(new Date(next.start))}
                </T>
              ) : null}
            </Card>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md },
  tile: { width: '47.5%', padding: Spacing.md },
});
