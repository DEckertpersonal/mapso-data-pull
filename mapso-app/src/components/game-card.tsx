import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { TeamName } from '@/components/team-name';
import { Card, Pill, T, TeamBadge } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTeamNames, useVenues, venueLabel } from '@/hooks/use-data';
import { useTheme } from '@/hooks/use-theme';
import { Game, gameStatus } from '@/lib/api';
import { divisionShort, isMapSo } from '@/lib/divisions';
import { clock, friendlyDay } from '@/lib/time';

export const PENDING_NOTE = 'Waiting for JBL to post the final score';

function TeamLine({ league, name, score, showScore, won }: { league: string; name: string; score: number; showScore: boolean; won: boolean }) {
  const t = useTheme();
  const names = useTeamNames();
  const ours = isMapSo(name);
  return (
    <View style={styles.teamLine}>
      <TeamBadge name={name} town={names.town(league, name)} size={26} />
      <View style={styles.teamName}>
        <TeamName league={league} name={name} style={(won || ours) ? { fontWeight: '700' } : undefined} />
      </View>
      {showScore ? (
        <T variant="body" style={[styles.score, { color: won ? t.text : t.textSecondary }, won && { fontWeight: '800' }]}>
          {score}
        </T>
      ) : null}
    </View>
  );
}

/** One game: away team over home team, with status, time and gym. */
export function GameCard({ game, showDate = false, showDivision = false }: { game: Game; showDate?: boolean; showDivision?: boolean }) {
  const venues = useVenues();
  const status = gameStatus(game);
  const start = new Date(game.start);
  const final = status === 'final';
  const homeWon = final && game.homeScore > game.awayScore;
  const awayWon = final && game.awayScore > game.homeScore;

  const pill =
    status === 'final' ? <Pill label={game.isForfeit ? 'FINAL · FORFEIT' : 'FINAL'} /> :
    status === 'pending' ? <Pill label="SCORE PENDING" tone="pending" /> :
    status === 'cancelled' ? <Pill label={game.rawStatus.toUpperCase()} /> :
    <Pill label="UPCOMING" tone="accent" />;

  return (
    <Card onPress={() => router.push({ pathname: '/game/[league]/[id]', params: { league: game.league, id: game.id } })}>
      <View style={styles.top}>
        {pill}
        <T variant="caption" numberOfLines={1} style={{ flexShrink: 1, textAlign: 'right' }}>
          {[showDivision ? divisionShort(game.league) : null, showDate ? friendlyDay(start) : null, clock(start)]
            .filter(Boolean)
            .join(' · ')}
        </T>
      </View>
      <TeamLine league={game.league} name={game.away} score={game.awayScore} showScore={final} won={awayWon} />
      <TeamLine league={game.league} name={game.home} score={game.homeScore} showScore={final} won={homeWon} />
      <T variant="caption" numberOfLines={1} style={{ marginTop: Spacing.xs }}>
        {status === 'pending' ? PENDING_NOTE : venueLabel(game.location, venues)}
      </T>
    </Card>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.sm },
  teamLine: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: 4 },
  teamName: { flex: 1, flexDirection: 'row' },
  score: { fontSize: 20, minWidth: 32, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
