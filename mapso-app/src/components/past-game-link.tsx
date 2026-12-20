import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import type { ReactNode } from 'react';
import { Pressable, type StyleProp, View, type ViewStyle } from 'react-native';

import { T } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import type { PastGame } from '@/lib/api';

const ARROW = 10;

/**
 * One row for a game from an earlier season. With a report (`id`), the row opens it.
 * `arrow`: "shown" marks rows that open, "aligned" also keeps the space free on rows that do not.
 */
export function PastGameLink({ game, id, arrow = 'none', style, children }: { game: PastGame; id?: string; arrow?: 'none' | 'shown' | 'aligned'; style: StyleProp<ViewStyle>; children: ReactNode }) {
  const t = useTheme();
  if (!id) {
    return (
      <View style={style}>
        {children}
        {arrow === 'aligned' ? <View style={{ width: ARROW }} /> : null}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens the game report"
      onPress={() => router.push({ pathname: '/past/[season]/[league]/[id]', params: { season: game.season, league: game.league, id } })}
      style={({ pressed }) => [style, pressed && { opacity: 0.6 }]}>
      {children}
      {arrow !== 'none' ? <SymbolView name="chevron.right" size={ARROW} tintColor={t.textSecondary} fallback={<T variant="caption">›</T>} style={{ width: ARROW }} /> : null}
    </Pressable>
  );
}
