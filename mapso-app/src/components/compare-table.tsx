import { StyleSheet, View } from 'react-native';

import { CELL_TEXT } from '@/components/table';
import { T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export interface CompareRow {
  key: string;
  label: string;
  left: string;
  right: string;
  /** Which side has the better number: -1 left, 1 right, 0 neither. */
  better: number;
  /** Heading above this row. */
  group?: string;
}

/** Two teams side by side with the stat name in the middle; the better number is highlighted. */
export function CompareTable({ left, right, leftNote, rightNote, rows }: { left: string; right: string; leftNote?: string; rightNote?: string; rows: CompareRow[] }) {
  const t = useTheme();
  return (
    <>
      <View style={styles.row}>
        <View style={styles.side}>
          <T variant="label" numberOfLines={1}>{left}</T>
          {leftNote ? <T variant="caption">{leftNote}</T> : null}
        </View>
        <View style={[styles.side, styles.right]}>
          <T variant="label" numberOfLines={1}>{right}</T>
          {rightNote ? <T variant="caption">{rightNote}</T> : null}
        </View>
      </View>
      {rows.map(r => (
        <View key={r.key}>
          {r.group ? <CompareHeading>{r.group}</CompareHeading> : null}
          <View style={[styles.row, styles.divider, { borderTopColor: t.border }]}>
            <Value text={r.left} lead={r.better === -1} />
            <T variant="caption" {...CELL_TEXT} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.mid}>{r.label}</T>
            <Value text={r.right} lead={r.better === 1} right />
          </View>
        </View>
      ))}
    </>
  );
}

function CompareHeading({ children }: { children: string }) {
  const t = useTheme();
  return <T variant="caption" {...CELL_TEXT} style={[styles.group, { color: t.textSecondary }]}>{children.toUpperCase()}</T>;
}

function Value({ text, lead, right }: { text: string; lead: boolean; right?: boolean }) {
  const t = useTheme();
  return (
    <View style={[styles.side, right && styles.right]}>
      <T
        variant="body"
        {...CELL_TEXT}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
        style={[styles.num, lead && { fontWeight: '700', color: t.win, backgroundColor: t.winSoft, borderRadius: 6, overflow: 'hidden' }]}>
        {text}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 4 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  side: { flex: 1, alignItems: 'flex-start' },
  right: { alignItems: 'flex-end' },
  // As wide as its text, so the numbers get the rest. Equal sides keep it centered.
  mid: { maxWidth: '40%', textAlign: 'center' },
  num: { fontVariant: ['tabular-nums'], paddingHorizontal: 6 },
  group: { fontSize: 12, fontWeight: '700', letterSpacing: 0.5, textAlign: 'center', marginTop: Spacing.md, marginBottom: 4 },
});
