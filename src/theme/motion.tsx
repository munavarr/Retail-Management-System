import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  LayoutAnimation,
} from 'react-native';

export const motionDuration = {
  pressIn: 80,
  pressOut: 120,
  focus: 120,
  layout: 160,
  screen: 160,
} as const;
const layoutTransition = LayoutAnimation.create(
  motionDuration.layout,
  'easeInEaseOut',
  'opacity',
);
const MotionContext = createContext({
  enabled: false,
  animateLayout: () => {},
});

export function MotionProvider({ children }: PropsWithChildren) {
  const [enabled, setEnabled] = useState(false);
  const enabledRef = useRef(false);
  useEffect(() => {
    let active = true;
    let preferenceChanged = false;
    function update(reduceMotion: boolean) {
      enabledRef.current = !reduceMotion;
      setEnabled(!reduceMotion);
    }
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      (reduceMotion) => {
        preferenceChanged = true;
        update(reduceMotion);
      },
    );
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((reduceMotion) => {
        if (active && !preferenceChanged) update(reduceMotion);
      })
      .catch(() => {
        // Keep motion off if the system preference cannot be read.
      });
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  const animateLayout = useCallback(() => {
    if (enabledRef.current) LayoutAnimation.configureNext(layoutTransition);
  }, []);
  const value = useMemo(
    () => ({ enabled, animateLayout }),
    [enabled, animateLayout],
  );
  return (
    <MotionContext.Provider value={value}>{children}</MotionContext.Provider>
  );
}

export function useMotionEnabled() {
  return useContext(MotionContext).enabled;
}

export function useLayoutTransition() {
  return useContext(MotionContext).animateLayout;
}

// Animate only changed interaction targets, using the native driver. Disabling
// motion stops an in-flight animation and immediately applies its final state.
export function useMotionValue(target: number, duration: number) {
  const enabled = useMotionEnabled();
  const [value] = useState(() => new Animated.Value(target));
  const previousTarget = useRef(target);
  useEffect(() => {
    if (!enabled) {
      value.stopAnimation();
      value.setValue(target);
      previousTarget.current = target;
      return;
    }
    if (previousTarget.current === target) return;
    previousTarget.current = target;
    const animation = Animated.timing(value, {
      toValue: target,
      duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
      isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [enabled, target, duration, value]);
  return value;
}
