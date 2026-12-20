import { Fragment } from 'react';
import { StyleSheet, View } from 'react-native';

import { CELL_TEXT, useTableMetrics } from '@/components/table';
import { T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ReportRow } from '@/lib/report';

/**
 * Scorebook stats for Map-SO and its opponent, laid out like Season stats: bold group headings,
 * short stat names on the left, numbers in right-aligned columns. The better number is highlighted.
 */
export function TeamStatList({ rows, opponent, opponentFirst }: { rows: ReportRow[]; opponent: string; opponentFirst?: boolean }) {
  const t = useTheme();
  const m = useTableMetrics();
  const sides = opponentFirst ? (['them', 'us'] as const) : (['us', 'them'] as const);
  const column = { width: m.w(88) };
  const groups = [...new Set(rows.map(r => r.group))];
  return groups.map((g, gi) => (
    <View key={g}>
      <View style={styles.groupRow}>
        <T variant="label" {...CELL_TEXT} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.group, gi === 0 && styles.key]}>{g}</T>
        {gi === 0
          ? sides.map(s => (
              <Fragment key={s}>
                <View style={styles.flex} />
                <T variant="caption" {...CELL_TEXT} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.head, column]}>
                  {s === 'us' ? 'Map-SO' : opponent}
                </T>
              </Fragment>
            ))
          : null}
      </View>
      {rows.filter(r => r.group === g).map(r => (
        <View key={r.key} style={[styles.row, { borderTopColor: t.border }]}>
          <T variant="body" {...CELL_TEXT} accessibilityLabel={r.name} style={styles.key}>{r.label}</T>
          {sides.map(s => {
            const lead = r.better === (s === 'us' ? 1 : -1);
            return (
              <Fragment key={s}>
                <View style={styles.flex} />
                <View style={[styles.cell, column]}>
                  <T variant="label" {...CELL_TEXT} style={[styles.num, lead && { color: t.win, backgroundColor: t.winSoft }]}>{r[s]}</T>
                </View>
              </Fragment>
            );
          })}
        </View>
      ))}
    </View>
  ));
}

const PAD = 5; // room for the highlight around a number

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, borderTopWidth: StyleSheet.hairlineWidth },
  // Headings and stat names share a width, so the number columns line up from row to row.
  key: { width: '22%' },
  flex: { flex: 1 },
  groupRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: Spacing.md, marginBottom: 4 },
  group: { fontSize: 16, fontWeight: '800' },
  head: { textAlign: 'right', paddingLeft: PAD, paddingRight: PAD },
  cell: { alignItems: 'flex-end' },
  num: { fontVariant: ['tabular-nums'], textAlign: 'right', paddingHorizontal: PAD, borderRadius: 6, overflow: 'hidden' },
});
