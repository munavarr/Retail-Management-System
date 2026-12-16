import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';

import { typographyFonts } from '@/theme/typography';
import {
  MotionProvider,
  motionDuration,
  useMotionEnabled,
} from '@/theme/motion';
import { useTheme } from '@/theme/use-theme';

// Start before the root mounts so the first screen normally appears with Inter ready.
void SplashScreen.preventAutoHideAsync().catch((error: unknown) => {
  console.warn('Could not retain the splash screen while fonts load.', error);
});

const FONT_LOAD_TIMEOUT_MS = 3000;

function AppNavigator() {
  const enabled = useMotionEnabled();
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: enabled ? 'fade' : 'none',
        animationDuration: motionDuration.screen,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="add-product" />
      <Stack.Screen name="add-sale" />
    </Stack>
  );
}

export default function RootLayout() {
  const theme = useTheme();
  const [fontsLoaded, fontError] = useFonts(typographyFonts);
  const [fontLoadTimedOut, setFontLoadTimedOut] = useState(false);
  const ready = fontsLoaded || fontError !== null || fontLoadTimedOut;

  useEffect(() => {
    if (fontsLoaded || fontError) {
      if (fontError) {
        console.warn(
          'Inter could not load; using system typography.',
          fontError,
        );
      }
      return;
    }

    const timeout = setTimeout(() => {
      console.warn(
        'Inter loading timed out; continuing with system typography.',
      );
      setFontLoadTimedOut(true);
    }, FONT_LOAD_TIMEOUT_MS);

    return () => clearTimeout(timeout);
  }, [fontsLoaded, fontError]);

  useEffect(() => {
    if (ready) {
      SplashScreen.hide();
    }
  }, [ready]);

  if (!ready) {
    return null;
  }

  return (
    <MotionProvider>
      <StatusBar style={theme.colorScheme === 'dark' ? 'light' : 'dark'} />
      <AppNavigator />
    </MotionProvider>
  );
}
