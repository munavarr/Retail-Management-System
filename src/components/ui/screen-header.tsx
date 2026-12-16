import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { spacing } from '@/theme/layout';
import { getTypography } from '@/theme/typography';
import { useTheme } from '@/theme/use-theme';

type ScreenHeaderProps = {
  title: string;
  description?: string;
  accessory?: ReactNode;
};

export function ScreenHeader({
  title,
  description,
  accessory,
}: ScreenHeaderProps) {
  const { colors } = useTheme();
  const typography = getTypography();

  return (
    <View style={styles.header}>
      <View style={styles.heading}>
        <Text
          accessibilityRole="header"
          style={[
            typography.screenHeading,
            styles.title,
            { color: colors.textPrimary },
          ]}
        >
          {title}
        </Text>
        {accessory}
      </View>
      {description ? (
        <Text style={[typography.body, { color: colors.textSecondary }]}>
          {description}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.xs },
  heading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: { flexGrow: 1, flexShrink: 1 },
});
