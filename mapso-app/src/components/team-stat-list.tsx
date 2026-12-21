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
 * `centered` puts the stat name between the two teams instead, so each team's numbers sit under its
 * side of a game page's header.
 */
export function TeamStatList({ rows, opponent, opponentFirst, centered }: { rows: ReportRow[]; opponent: string; opponentFirst?: boolean; centered?: boolean }) {
  const t = useTheme();
  const m = useTableMetrics();
  const sides = opponentFirst ? (['them', 'us'] as const) : (['us', 'them'] as const);
  const column = { width: m.w(88) };
  const groups = [...new Set(rows.map(r => r.group))];
  if (centered) return <CenteredList rows={rows} groups={groups} sides={sides} opponent={opponent} />;
  return groups.map((g, gi) => (
    <View key={g}>
      {gi === 0 ? (
        <TeamStatHead label={g} opponent={opponent} opponentFirst={opponentFirst} />
      ) : (
        <View style={styles.groupRow}>
          <T variant="label" {...CELL_TEXT} adjustsFontSizeToFit minimumFontScale={0.75} style={styles.group}>{g}</T>
        </View>
      )}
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

/** The heading row of a TeamStatList: a label, then one column heading per team. Also used as a pinned header. */
export function TeamStatHead({ label, opponent, opponentFirst }: { label: string; opponent: string; opponentFirst?: boolean }) {
  const m = useTableMetrics();
  const sides = opponentFirst ? (['them', 'us'] as const) : (['us', 'them'] as const);
  return (
    <View style={[styles.groupRow, { alignItems: 'center' }]}>
      {/* The label gets the first column plus the space after it, as in the rows below, so the
          headings sit over their numbers; a long label shrinks to fit. */}
      <View style={styles.labelBox}>
        <T variant="label" {...CELL_TEXT} adjustsFontSizeToFit minimumFontScale={0.6} style={styles.group}>{label}</T>
      </View>
      {sides.map((s, i) => (
        <Fragment key={s}>
          {i > 0 ? <View style={styles.flex} /> : null}
          <T variant="caption" {...CELL_TEXT} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.head, { width: m.w(88) }]}>
            {s === 'us' ? 'Map-SO' : opponent}
          </T>
        </Fragment>
      ))}
    </View>
  );
}

type Side = 'us' | 'them';

/** Team stats with the stat name in the middle: first team's numbers on the left, second team's on the right. */
function CenteredList({ rows, groups, sides, opponent }: { rows: ReportRow[]; groups: string[]; sides: readonly [Side, Side]; opponent: string }) {
  const t = useTheme();
  const m = useTableMetrics();
  // Both number columns share a width, so the stat names stay centered and digits line up down each side.
  const column = { width: m.w(72) };
  const name = (s: Side) => (s === 'us' ? 'Map-SO' : opponent);
  const value = (r: ReportRow, s: Side) => (
    <View style={column}>
      <T variant="label" {...CELL_TEXT} style={[styles.num, styles.end, r.better === (s === 'us' ? 1 : -1) && { color: t.win, backgroundColor: t.winSoft }]}>{r[s]}</T>
    </View>
  );
  return (
    <>
      <View style={styles.teams}>
        <T variant="caption" {...CELL_TEXT} style={[styles.team, { textAlign: 'left' }]}>{name(sides[0])}</T>
        <T variant="caption" {...CELL_TEXT} style={[styles.team, { textAlign: 'right' }]}>{name(sides[1])}</T>
      </View>
      {groups.map(g => (
        <View key={g}>
          <T variant="label" {...CELL_TEXT} style={[styles.group, styles.centerHead]}>{g}</T>
          {rows.filter(r => r.group === g).map(r => (
            <View key={r.key} style={[styles.row, { borderTopColor: t.border }]}>
              {value(r, sides[0])}
              <T variant="body" {...CELL_TEXT} accessibilityLabel={r.name} style={styles.middle}>{r.label}</T>
              {value(r, sides[1])}
            </View>
          ))}
        </View>
      ))}
    </>
  );
}

const PAD = 5; // room for the highlight around a number

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, borderTopWidth: StyleSheet.hairlineWidth },
  // Headings and stat names share a width, so the number columns line up from row to row.
  key: { width: '22%' },
  labelBox: { flexGrow: 1, flexBasis: '22%', paddingRight: Spacing.sm },
  flex: { flex: 1 },
  groupRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: Spacing.md, marginBottom: 4 },
  group: { fontSize: 16, fontWeight: '800' },
  head: { textAlign: 'right', paddingLeft: PAD, paddingRight: PAD },
  cell: { alignItems: 'flex-end' },
  teams: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.md },
  team: { flex: 1, paddingHorizontal: PAD },
  centerHead: { textAlign: 'center', marginTop: Spacing.md, marginBottom: 4 },
  middle: { flex: 1, textAlign: 'center' },
  end: { alignSelf: 'flex-end' },
  num: { fontVariant: ['tabular-nums'], textAlign: 'right', paddingHorizontal: PAD, borderRadius: 6, overflow: 'hidden' },
});
