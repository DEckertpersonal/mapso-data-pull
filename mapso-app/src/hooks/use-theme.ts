import { useColorScheme } from 'react-native';

import { Colors, Theme } from '@/constants/theme';

export function useTheme(): Theme {
  return Colors[useColorScheme() === 'dark' ? 'dark' : 'light'];
}
