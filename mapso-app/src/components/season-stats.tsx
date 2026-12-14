import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, SectionTitle, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useDivisionGames, useStandings } from '@/hooks/use-data';
import { useTheme } from '@/hooks/use-theme';
import { divisionName, ordinal } from '@/lib/divisions';
import { RATINGS_NOTE } from '@/lib/stat-glossary';
import { STAT_COLS, STAT_GROUPS, statRank, statRows } from '@/lib/team-stats';

/** Rows grow with the phone's text size, up to this much, so each stays on one line. */
const MAX_SCALE = 1.3;

/** Every Standings stat (G through RPI) for one team, with its rank in the division. */
export function SeasonStats({ league, team }: { league: string; team: string }) {
  const t = useTheme();
  const standings = useStandings(league);
  const games = useDivisionGames(league);
  const rows = useMemo(() => statRows(standings.data ?? [], games.data ?? []), [standings.data, games.data]);
  const me = rows.find(r => r.team.toLowerCase() === team.toLowerCase());
  if (!me || me.gp === 0) return null;
  const teams = rows.filter(r => r.gp > 0).length;
  return (
    <>
      <SectionTitle>Season stats</SectionTitle>
      <Card style={{ paddingTop: Spacing.xs, paddingBottom: Spacing.xs }}>
        {STAT_GROUPS.map((g, gi) => (
          <View key={g}>
            <View style={styles.groupRow}>
              <T variant="caption" maxFontSizeMultiplier={MAX_SCALE} style={[styles.group, { color: t.textSecondary }]}>{g.toUpperCase()}</T>
              {gi === 0 ? (
                <T variant="caption" numberOfLines={1} maxFontSizeMultiplier={MAX_SCALE} style={[styles.group, { color: t.textSecondary }]}>RANK OF {teams}</T>
              ) : null}
            </View>
            {STAT_COLS.filter(c => c.group === g).map(c => {
              const r = statRank(c, me, rows);
              return (
                <View key={c.key} style={[styles.row, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }]}>
                  <T variant="body" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={MAX_SCALE} style={{ flex: 1 }}>
                    {c.short}
                  </T>
                  <T variant="label" numberOfLines={1} maxFontSizeMultiplier={MAX_SCALE} style={styles.num}>{c.text(me)}</T>
                  <T variant="secondary" numberOfLines={1} maxFontSizeMultiplier={MAX_SCALE} style={styles.rank}>{r ? ordinal(r.rank) : ''}</T>
                </View>
              );
            })}
          </View>
        ))}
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
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: 9 },
  groupRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: Spacing.sm, marginBottom: 4 },
  group: { fontSize: 12, fontWeight: '700', letterSpacing: 0.5 },
  num: { fontVariant: ['tabular-nums'], minWidth: 56, textAlign: 'right' },
  rank: { width: 44, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
