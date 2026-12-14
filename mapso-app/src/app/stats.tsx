import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { Card, Screen, SectionTitle, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { RATINGS_NOTE, STAT_GROUPS } from '@/lib/stat-glossary';

export default function DataDictionaryScreen() {
  const t = useTheme();
  return (
    <Screen title="Data Dictionary" subtitle="What each Standings column means" updatedAt={null}>
      {STAT_GROUPS.map(g => (
        <View key={g.title}>
          <SectionTitle>{g.title}</SectionTitle>
          <Card style={{ paddingVertical: 0 }}>
            {g.stats.map((s, i) => (
              <View key={s.key} style={[styles.item, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }]}>
                <View style={styles.head}>
                  <T variant="label" style={{ minWidth: 48 }}>{s.key}</T>
                  <T variant="label" style={{ flex: 1, color: t.textSecondary }}>{s.name}</T>
                </View>
                <T variant="body" style={{ lineHeight: 21 }}>{s.meaning}</T>
                {s.how ? <T variant="caption" style={{ marginTop: 2 }}>{s.how}</T> : null}
                {s.links?.map(l => (
                  <Pressable key={l.url} accessibilityRole="link" onPress={() => Linking.openURL(l.url).catch(() => {})} hitSlop={6}>
                    <T variant="secondary" style={{ color: t.accent, marginTop: 4 }}>{l.label}</T>
                  </Pressable>
                ))}
              </View>
            ))}
          </Card>
        </View>
      ))}
      <T variant="caption">{RATINGS_NOTE}</T>
    </Screen>
  );
}

const styles = StyleSheet.create({
  item: { paddingVertical: Spacing.md, gap: 4 },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.sm },
});
