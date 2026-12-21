import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { HelpButton } from '@/components/help-button';
import { Card, SectionTitle, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { StickySection } from '@/components/sticky';
import { useDivisionGames, useStandings, useTeamNames } from '@/hooks/use-data';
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
  const names = useTeamNames();
  const rows = useMemo(() => statRows(standings.data ?? [], games.data ?? []), [standings.data, games.data]);
  const me = rows.find(r => r.team.toLowerCase() === team.toLowerCase());
  if (!me || me.gp === 0) return null;
  const display = names.plain(league, team);
  /** Column headings: a label, then the team's numbers, then its place in the division. */
  const head = (label: string) => (
    <View style={styles.headRow}>
      {/* The label gets the first column plus the space after it, as in the rows below, so the
          headings sit over their numbers; a long label shrinks to fit. */}
      <View style={styles.labelBox}>
        <T variant="label" {...CELL_TEXT} adjustsFontSizeToFit minimumFontScale={0.6} style={styles.group}>{label}</T>
      </View>
      <T variant="caption" {...CELL_TEXT} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.num, { width: m.w(64) }]}>{display}</T>
      <View style={styles.flex} />
      <T variant="caption" {...CELL_TEXT} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.num, { width: m.w(RANK_W) }]}>Division Rank</T>
    </View>
  );
  return (
    <>
      <SectionTitle help={<HelpButton label="Where Season stats come from" title="Season stats" message={JBL_SOURCE} />}>Season stats</SectionTitle>
      <StickySection bar={head('Season stats')}>
      <Card style={{ paddingTop: Spacing.xs, paddingBottom: Spacing.xs }}>
        {STAT_GROUPS.map((g, gi) => (
          <View key={g}>
            {gi === 0 ? head(g) : (
              <View style={styles.groupRow}>
                <T variant="label" maxFontSizeMultiplier={MAX_SCALE} style={styles.group}>{g}</T>
              </View>
            )}
            {STAT_COLS.filter(c => c.group === g).map(c => {
              const r = statRank(c, me, rows);
              return (
                <View key={c.key} style={[styles.row, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }]}>
                  {/* Label | value | rank, with the free space split evenly on both sides of the value. */}
                  <T variant="body" {...CELL_TEXT} accessibilityLabel={c.name} style={styles.key}>{c.key}</T>
                  <View style={styles.flex} />
                  <T variant="label" {...CELL_TEXT} style={[styles.num, { width: m.w(64) }]}>{c.text(me)}</T>
                  <View style={styles.flex} />
                  <T variant="secondary" {...CELL_TEXT} style={[styles.num, { width: m.w(RANK_W) }]}>{r ? `${r.tied ? 'T-' : ''}${ordinal(r.rank)}` : ''}</T>
                </View>
              );
            })}
          </View>
        ))}
      </Card>
      </StickySection>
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

/** Wide enough for the "Division Rank" heading. */
const RANK_W = 92;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9 },
  key: { minWidth: 56 },
  flex: { flex: 1 },
  groupRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: Spacing.md, marginBottom: 4 },
  group: { fontSize: 16, fontWeight: '800' },
  headRow: { flexDirection: 'row', alignItems: 'center', marginTop: Spacing.md, marginBottom: 4 },
  labelBox: { flexGrow: 1, flexBasis: 56, paddingRight: Spacing.sm },
  num: { fontVariant: ['tabular-nums'], textAlign: 'right' },
});
