import { StyleSheet, Text, View } from 'react-native';

import { radius, spacing } from '@/theme/layout';
import { getTypography } from '@/theme/typography';
import { useTheme } from '@/theme/use-theme';

export function Badge({ label }: { label: string }) {
  const { colors } = useTheme();
  const typography = getTypography();

  return (
    <View style={[styles.badge, { backgroundColor: colors.surface }]}>
      <Text
        style={[typography.supportingText, { color: colors.textSecondary }]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    flexShrink: 1,
    borderRadius: radius.badge,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
});
