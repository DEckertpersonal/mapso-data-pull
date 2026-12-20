import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Alert, Pressable } from 'react-native';

import { T } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';

/** The "?" next to a title: a short pop-up, with a way on to the Data Dictionary. */
export function HelpButton({ label, title, message }: { label: string; title: string; message: string }) {
  const t = useTheme();
  const show = () =>
    Alert.alert(title, message, [
      { text: 'Close', style: 'cancel' },
      { text: 'Data dictionary', onPress: () => router.push('/stats') },
    ]);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={show} hitSlop={10} style={({ pressed }) => pressed && { opacity: 0.6 }}>
      <SymbolView name="questionmark.circle" size={22} tintColor={t.textSecondary} fallback={<T variant="heading" style={{ color: t.textSecondary }}>?</T>} />
    </Pressable>
  );
}
