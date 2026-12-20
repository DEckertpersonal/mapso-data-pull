import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { HelpButton } from '@/components/help-button';
import { Card, SectionTitle, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useDivisionGames, useStandings } from '@/hooks/use-data';
import { useTheme } from '@/hooks/use-theme';
import { JBL_SOURCE } from '@/lib/data-sources';
import { divisionName, ordinal } from '@/lib/divisions';
import { RATINGS_NOTE } from '@/lib/stat-glossary';
import { CELL_TEXT, MAX_TEXT_SCALE as MAX_SCALE, useTableMetrics } from '@/components/table';
import { STAT_COLS, STAT_GROUPS, statRank, statRows } from '@/lib/team-stats';

/** Every Standings stat (G through RPI) for one team, with its rank in the division. */
export function SeasonStats({ league, team }: { league: string; team: string }) {
  const t = useTheme();
  const m = useTableMetrics();
  const standings = useStandings(league);
  const games = useDivisionGames(league);
  const rows = useMemo(() => statRows(standings.data ?? [], games.data ?? []), [standings.data, games.data]);
  const me = rows.find(r => r.team.toLowerCase() === team.toLowerCase());
  if (!me || me.gp === 0) return null;
  const teams = rows.filter(r => r.gp > 0).length;
  return (
    <>
      <SectionTitle help={<HelpButton label="Where Season stats come from" title="Season stats" message={JBL_SOURCE} />}>Season stats</SectionTitle>
      <Card style={{ paddingTop: Spacing.xs, paddingBottom: Spacing.xs }}>
        {STAT_GROUPS.map((g, gi) => (
          <View key={g}>
            <View style={styles.groupRow}>
              <T variant="label" maxFontSizeMultiplier={MAX_SCALE} style={styles.group}>{g}</T>
              {gi === 0 ? (
                <T variant="caption" numberOfLines={1} maxFontSizeMultiplier={MAX_SCALE} style={styles.rankHead}>Rank of {teams}</T>
              ) : null}
            </View>
            {STAT_COLS.filter(c => c.group === g).map(c => {
              const r = statRank(c, me, rows);
              return (
                <View key={c.key} style={[styles.row, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }]}>
                  {/* Label | value | rank, with the free space split evenly on both sides of the value. */}
                  <T variant="body" {...CELL_TEXT} accessibilityLabel={c.name} style={styles.key}>{c.key}</T>
                  <View style={styles.flex} />
                  <T variant="label" {...CELL_TEXT} style={[styles.num, { width: m.w(64) }]}>{c.text(me)}</T>
                  <View style={styles.flex} />
                  <T variant="secondary" {...CELL_TEXT} style={[styles.num, { width: m.w(44) }]}>{r ? ordinal(r.rank) : ''}</T>
                </View>
              );
            })}
          </View>
        ))}
      </Card>
      <T variant="caption">
        Ranked within {divisionName(league)}. {RATINGS_NOTE}{' '}
        <StatsHelpText />
      </T>
    </>
  );
}

/** The same link, for the end of a note under a card. */
export function StatsHelpText() {
  const t = useTheme();
  return <T variant="caption" style={{ color: t.accent }} onPress={() => router.push('/stats')} accessibilityRole="link">What these mean</T>;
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
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9 },
  key: { minWidth: 56 },
  flex: { flex: 1 },
  groupRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: Spacing.md, marginBottom: 4 },
  group: { fontSize: 16, fontWeight: '800' },
  rankHead: { textAlign: 'right' },
  num: { fontVariant: ['tabular-nums'], textAlign: 'right' },
});
