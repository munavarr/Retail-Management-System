import { useState, type ComponentProps } from 'react';
import { Animated, Pressable } from 'react-native';

import { controls } from '@/theme/layout';
import {
  motionDuration,
  useMotionEnabled,
  useMotionValue,
} from '@/theme/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function MotionPressable({
  style,
  disabled,
  onPressIn,
  onPressOut,
  ...props
}: ComponentProps<typeof Pressable>) {
  const [pressed, setPressed] = useState(false);
  const enabled = useMotionEnabled();
  const active = pressed && !disabled;
  const progress = useMotionValue(
    active ? 1 : 0,
    active ? motionDuration.pressIn : motionDuration.pressOut,
  );
  return (
    <AnimatedPressable
      {...props}
      disabled={disabled}
      onPressIn={(event) => {
        setPressed(true);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        setPressed(false);
        onPressOut?.(event);
      }}
      style={[
        typeof style === 'function' ? style({ pressed }) : style,
        {
          opacity: disabled
            ? controls.disabledOpacity
            : progress.interpolate({
                inputRange: [0, 1],
                outputRange: [1, controls.pressedOpacity],
              }),
          transform: [
            {
              scale: enabled
                ? progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [1, 0.98],
                  })
                : 1,
            },
          ],
        },
      ]}
    />
  );
}
