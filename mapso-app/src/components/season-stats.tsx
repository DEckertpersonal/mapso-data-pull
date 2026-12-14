import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, SectionTitle, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useDivisionGames, useStandings } from '@/hooks/use-data';
import { useTheme } from '@/hooks/use-theme';
import { divisionName, ordinal } from '@/lib/divisions';
import { RATINGS_NOTE } from '@/lib/stat-glossary';
import { STAT_COLS, statRank, statRows } from '@/lib/team-stats';

/** Every Standings stat (G through RPI) for one team, with its rank in the division. */
export function SeasonStats({ league, team }: { league: string; team: string }) {
  const t = useTheme();
  const standings = useStandings(league);
  const games = useDivisionGames(league);
  const rows = useMemo(() => statRows(standings.data ?? [], games.data ?? []), [standings.data, games.data]);
  const me = rows.find(r => r.team.toLowerCase() === team.toLowerCase());
  if (!me || me.gp === 0) return null;
  return (
    <>
      <SectionTitle>Season stats</SectionTitle>
      <Card style={{ paddingVertical: Spacing.xs }}>
        {STAT_COLS.map((c, i) => {
          const r = statRank(c, me, rows);
          return (
            <View key={c.key} style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }]}>
              <T variant="caption" style={styles.key}>{c.key}</T>
              <T variant="body" numberOfLines={1} style={{ flex: 1 }}>{c.name}</T>
              <T variant="label" style={styles.num}>{c.text(me)}</T>
              <T variant="caption" style={styles.rank}>{r ? `${ordinal(r.rank)} of ${r.of}` : ''}</T>
            </View>
          );
        })}
      </Card>
      <T variant="caption">
        Ranked within {divisionName(league)}. {RATINGS_NOTE}{' '}
        <T variant="caption" style={{ color: t.accent }} onPress={() => router.push('/stats')} accessibilityRole="link">What these mean</T>
      </T>
    </>
  );
}

/** Small "Data dictionary" link for places that list stats. */
export function StatsHelpLink() {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="link" onPress={() => router.push('/stats')} hitSlop={6}>
      <T variant="caption" style={{ color: t.accent }}>What these mean</T>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: 10 },
  key: { width: 40, fontWeight: '700' },
  num: { fontVariant: ['tabular-nums'], minWidth: 52, textAlign: 'right' },
  rank: { width: 68, textAlign: 'right' },
});
