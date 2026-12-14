import { StyleSheet, TextStyle, View } from 'react-native';

import { T } from '@/components/ui';
import { useRecords, useTeamNames } from '@/hooks/use-data';
import { useTheme } from '@/hooks/use-theme';

/**
 * A team's name without its color, with its current W-L right after it on the same line.
 * When space runs out the name is cut short ("Newark - N St…"); the record always shows.
 */
export function TeamName({
  league,
  name,
  prefix,
  variant = 'body',
  style,
}: {
  league: string;
  name: string;
  prefix?: string; // "vs" or "@"
  variant?: 'heading' | 'body';
  style?: TextStyle;
}) {
  const t = useTheme();
  const names = useTeamNames();
  const record = useRecords()(league, name);
  const shown = names.plain(league, name);
  return (
    <View style={styles.row}>
      <T variant={variant} numberOfLines={1} style={[styles.name, style]}>
        {prefix ? `${prefix} ` : ''}
        {shown}
      </T>
      {record ? (
        <T
          variant={variant === 'heading' ? 'secondary' : 'caption'}
          accessibilityLabel={`record ${record}`}
          style={[styles.record, { color: t.textSecondary }]}>
          {record}
        </T>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'baseline', gap: 6, flexShrink: 1, minWidth: 0 },
  name: { flexShrink: 1 },
  record: { flexShrink: 0, fontVariant: ['tabular-nums'], fontWeight: '400' },
});
