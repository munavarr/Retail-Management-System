import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, type PressableProps } from 'react-native';

import { MotionPressable } from '@/components/ui/motion-pressable';
import { controls, iconSizes, radius } from '@/theme/layout';
import { useTheme } from '@/theme/use-theme';

type IconButtonProps = Pick<PressableProps, 'onPress' | 'accessibilityHint'> & {
  icon: LucideIcon;
  label: string;
  disabled?: boolean;
};

export function IconButton({
  icon: Icon,
  label,
  disabled = false,
  ...props
}: IconButtonProps) {
  const { colors } = useTheme();

  return (
    <MotionPressable
      {...props}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: pressed ? colors.surface : 'transparent',
          opacity: disabled
            ? controls.disabledOpacity
            : pressed
              ? controls.pressedOpacity
              : 1,
        },
      ]}
    >
      <Icon
        size={iconSizes.inline}
        strokeWidth={controls.iconStroke}
        color={colors.textPrimary}
        accessible={false}
      />
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: controls.minTouchTarget,
    minWidth: controls.minTouchTarget,
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
