import { useColorScheme } from 'react-native';

import { colors } from '@/theme/colors';

const themes = {
  light: { colorScheme: 'light', colors: colors.light },
  dark: { colorScheme: 'dark', colors: colors.dark },
} as const;

export function useTheme() {
  const colorScheme = useColorScheme() ?? 'light';

  return themes[colorScheme];
}
