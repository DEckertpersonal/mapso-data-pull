import { SymbolView } from 'expo-symbols';

import { T } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';

const SIZE = 10;

/** The small ">" at the end of a row that opens another page (same as 2025-26 Results and Head to head). */
export function RowChevron() {
  const t = useTheme();
  return <SymbolView name="chevron.right" size={SIZE} tintColor={t.textSecondary} fallback={<T variant="caption">›</T>} style={{ width: SIZE }} />;
}
