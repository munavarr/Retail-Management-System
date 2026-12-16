import type { LucideIcon } from 'lucide-react-native';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  type PressableProps,
} from 'react-native';

import { MotionPressable } from '@/components/ui/motion-pressable';
import { controls, iconSizes, radius, spacing } from '@/theme/layout';
import { getTypography } from '@/theme/typography';
import { useTheme } from '@/theme/use-theme';

type ButtonProps = Pick<
  PressableProps,
  'onPress' | 'accessibilityHint' | 'accessibilityState'
> & {
  label: string;
  icon?: LucideIcon;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
  loading?: boolean;
};

export function Button({
  label,
  icon: Icon,
  variant = 'primary',
  disabled = false,
  loading = false,
  accessibilityState,
  ...props
}: ButtonProps) {
  const { colors } = useTheme();
  const typography = getTypography();
  const primary = variant === 'primary';
  const color = primary ? colors.onAccent : colors.textPrimary;
  const unavailable = disabled || loading;

  return (
    <MotionPressable
      {...props}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{
        ...accessibilityState,
        disabled: unavailable,
        busy: loading,
      }}
      disabled={unavailable}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: primary ? colors.accent : colors.background,
          borderColor: primary ? colors.accent : colors.controlBorder,
          opacity: unavailable
            ? controls.disabledOpacity
            : pressed
              ? controls.pressedOpacity
              : 1,
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={color} accessible={false} />
      ) : Icon ? (
        <Icon
          size={iconSizes.inline}
          strokeWidth={controls.iconStroke}
          color={color}
          accessible={false}
        />
      ) : null}
      <Text style={[typography.button, styles.label, { color }]}>{label}</Text>
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: controls.minTouchTarget,
    minWidth: controls.minTouchTarget,
    borderWidth: 1,
    borderRadius: radius.button,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  label: { flexShrink: 1, textAlign: 'center' },
});
