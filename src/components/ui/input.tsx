import { useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import {
  Animated,
  StyleSheet,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';

import { controls, radius, spacing } from '@/theme/layout';
import { motionDuration, useMotionValue } from '@/theme/motion';
import { getTypography } from '@/theme/typography';
import { useTheme } from '@/theme/use-theme';

type InputProps = Omit<TextInputProps, 'style'> & {
  ref?: Ref<ComponentRef<typeof TextInput>>;
  accessibilityLabel: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  compact?: boolean;
};

export function Input({
  ref,
  leading,
  trailing,
  compact = false,
  editable = true,
  onFocus,
  onBlur,
  accessibilityState,
  ...props
}: InputProps) {
  const { colors } = useTheme();
  const typography = getTypography();
  const [focused, setFocused] = useState(false);
  const focusOpacity = useMotionValue(
    focused && editable ? 1 : 0,
    motionDuration.focus,
  );

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.background,
          borderColor: colors.controlBorder,
          opacity: editable ? 1 : controls.disabledOpacity,
        },
      ]}
    >
      <Animated.View
        pointerEvents="none"
        accessible={false}
        style={[
          styles.focusRing,
          { borderColor: colors.accent, opacity: focusOpacity },
        ]}
      />
      {leading}
      <TextInput
        {...props}
        ref={ref}
        editable={editable}
        accessibilityState={{ ...accessibilityState, disabled: !editable }}
        placeholderTextColor={colors.textSecondary}
        selectionColor={colors.accent}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        style={[
          typography.input,
          styles.input,
          compact && styles.compactInput,
          { color: colors.textPrimary },
        ]}
      />
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  focusRing: {
    position: 'absolute',
    top: -1,
    left: -1,
    right: -1,
    bottom: -1,
    borderWidth: 1,
    borderRadius: radius.input,
  },
  compactInput: { fontSize: 15, lineHeight: 22 },
  container: {
    minHeight: controls.minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.input,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: controls.minTouchTarget,
    paddingVertical: spacing.md,
    paddingHorizontal: 0,
  },
});
