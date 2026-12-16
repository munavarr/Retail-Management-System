import Constants from 'expo-constants';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Divider } from '@/components/ui/divider';
import {
  ScreenContainer,
  screenStyles,
} from '@/components/ui/screen-container';
import { ScreenHeader } from '@/components/ui/screen-header';
import { spacing } from '@/theme/layout';
import { getTypography } from '@/theme/typography';
import { useTheme } from '@/theme/use-theme';

export default function MoreScreen() {
  const theme = useTheme();
  const typography = getTypography();

  return (
    <ScreenContainer>
      <ScrollView contentContainerStyle={screenStyles.content}>
        <ScreenHeader title="More" />
        <View style={styles.section}>
          <Text
            accessibilityRole="header"
            style={[
              typography.sectionHeading,
              { color: theme.colors.textPrimary },
            ]}
          >
            About this app
          </Text>
          <Divider />
          <View style={styles.detail}>
            <Text
              style={[typography.label, { color: theme.colors.textSecondary }]}
            >
              Application
            </Text>
            <Text
              style={[typography.body, { color: theme.colors.textPrimary }]}
            >
              {Constants.expoConfig?.name ?? 'Retail Management System'}
            </Text>
          </View>
          <Divider />
          <View style={styles.detail}>
            <Text
              style={[typography.label, { color: theme.colors.textSecondary }]}
            >
              Version
            </Text>
            <Text
              style={[typography.body, { color: theme.colors.textPrimary }]}
            >
              {Constants.expoConfig?.version ?? 'Unavailable'}
            </Text>
          </View>
          <Divider />
          <View style={styles.detail}>
            <Text
              style={[typography.label, { color: theme.colors.textSecondary }]}
            >
              Appearance
            </Text>
            <Text
              style={[typography.body, { color: theme.colors.textPrimary }]}
            >
              {theme.colorScheme === 'dark' ? 'Dark' : 'Light'} · Follows system
            </Text>
          </View>
          <Divider />
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  detail: { gap: spacing.xs, paddingVertical: spacing.xs },
});
