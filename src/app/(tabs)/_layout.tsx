import { Tabs } from 'expo-router';
import Ellipsis from 'lucide-react-native/icons/ellipsis';
import House from 'lucide-react-native/icons/house';
import Package from 'lucide-react-native/icons/package';
import ShoppingCart from 'lucide-react-native/icons/shopping-cart';
import { useState } from 'react';
import { Easing, StyleSheet, Text, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { controls, iconSizes, spacing } from '@/theme/layout';
import { MotionPressable } from '@/components/ui/motion-pressable';
import { motionDuration, useMotionEnabled } from '@/theme/motion';
import { getTypography } from '@/theme/typography';
import { useTheme } from '@/theme/use-theme';

export const unstable_settings = { anchor: 'index' };

export default function TabsLayout() {
  const motionEnabled = useMotionEnabled();
  const { colors } = useTheme();
  const typography = getTypography();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const measurementKey = `${width}:${fontScale}:${insets.left}:${insets.right}`;
  const [labelMeasurement, setLabelMeasurement] = useState({
    key: '',
    height: 0,
  });
  const labelHeight = Math.max(
    typography.label.lineHeight * fontScale,
    labelMeasurement.key === measurementKey ? labelMeasurement.height : 0,
  );
  const iconProps = {
    size: iconSizes.navigation,
    strokeWidth: controls.iconStroke,
    accessible: false,
  } as const;

  return (
    <Tabs
      backBehavior="initialRoute"
      screenOptions={{
        headerShown: false,
        animation: motionEnabled ? 'fade' : 'none',
        transitionSpec: {
          animation: 'timing',
          config: {
            duration: motionEnabled ? motionDuration.screen : 0,
            easing: Easing.out(Easing.cubic),
          },
        },
        tabBarButton: ({
          onPress,
          onLongPress,
          onPressIn,
          onPressOut,
          children,
          style,
          accessibilityLabel,
          accessibilityState,
          testID,
          disabled,
        }) => (
          <MotionPressable
            onPress={onPress}
            onLongPress={onLongPress}
            onPressIn={onPressIn}
            onPressOut={onPressOut}
            style={style}
            accessibilityRole="tab"
            accessibilityLabel={accessibilityLabel}
            accessibilityState={accessibilityState}
            testID={testID}
            disabled={disabled}
          >
            {children}
          </MotionPressable>
        ),
        tabBarAllowFontScaling: true,
        tabBarLabelPosition: 'below-icon',
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarActiveBackgroundColor: colors.surface,
        sceneStyle: { backgroundColor: colors.background },
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          elevation: 0,
          shadowOpacity: 0,
          height:
            iconSizes.navigation +
            spacing.sm +
            labelHeight +
            spacing.md +
            insets.bottom,
        },
        tabBarItemStyle: { minHeight: controls.minTouchTarget },
        tabBarLabel: ({ color, children }) => (
          <Text
            style={[typography.label, styles.tabLabel, { color }]}
            // Allow wrapping at large system text sizes and grow the bar to fit.
            onTextLayout={({ nativeEvent }) => {
              const height = Math.ceil(
                nativeEvent.lines.reduce((sum, line) => sum + line.height, 0),
              );
              setLabelMeasurement((previous) => {
                if (
                  previous.key === measurementKey &&
                  previous.height >= height
                ) {
                  return previous;
                }
                return { key: measurementKey, height };
              });
            }}
          >
            {children}
          </Text>
        ),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color }) => <House {...iconProps} color={color} />,
        }}
      />
      <Tabs.Screen
        name="inventory"
        options={{
          title: 'Inventory',
          tabBarIcon: ({ color }) => <Package {...iconProps} color={color} />,
        }}
      />
      <Tabs.Screen
        name="sales"
        options={{
          title: 'Sales',
          tabBarIcon: ({ color }) => (
            <ShoppingCart {...iconProps} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: 'More',
          tabBarIcon: ({ color }) => <Ellipsis {...iconProps} color={color} />,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabLabel: { alignSelf: 'stretch', textAlign: 'center' },
});
