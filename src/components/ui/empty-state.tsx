import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { controls, iconSizes, spacing } from '@/theme/layout';
import { getTypography } from '@/theme/typography';
import { useTheme } from '@/theme/use-theme';

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description: string;
};

export function EmptyState({
  icon: Icon,
  title,
  description,
}: EmptyStateProps) {
  const { colors } = useTheme();
  const typography = getTypography();

  return (
    <View style={styles.container}>
      <Icon
        size={iconSizes.emptyState}
        strokeWidth={controls.iconStroke}
        color={colors.textSecondary}
        accessible={false}
      />
      <Text
        accessibilityRole="header"
        style={[typography.sectionHeading, { color: colors.textPrimary }]}
      >
        {title}
      </Text>
      <Text style={[typography.body, { color: colors.textSecondary }]}>
        {description}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingVertical: spacing.xl, gap: spacing.sm },
});
