import { isLoaded, type FontSource } from 'expo-font';
import { Platform, StyleSheet, type TextStyle } from 'react-native';

const fontFamilies = {
  semiBold: 'Inter-SemiBold',
  bold: 'Inter-Bold',
  system: Platform.OS === 'ios' ? 'System' : 'sans-serif',
  monospace: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
} as const;

export const typographyFonts = {
  [fontFamilies.semiBold]: require('../../assets/fonts/Inter-SemiBold.ttf'),
  [fontFamilies.bold]: require('../../assets/fonts/Inter-Bold.ttf'),
} satisfies Record<string, FontSource>;

const bodyText = {
  fontFamily: fontFamilies.system,
  fontSize: 16,
  fontWeight: '400',
  lineHeight: 24,
} as const satisfies TextStyle;

function createTypography(semiBoldFamily: string, boldFamily: string) {
  return StyleSheet.create({
    screenHeading: {
      fontFamily: boldFamily,
      fontSize: 24,
      fontWeight: '700',
      lineHeight: 32,
    },
    sectionHeading: {
      fontFamily: semiBoldFamily,
      fontSize: 18,
      fontWeight: '600',
      lineHeight: 24,
    },
    dashboardStatistic: {
      fontFamily: boldFamily,
      fontSize: 28,
      fontWeight: '700',
      lineHeight: 36,
      fontVariant: ['tabular-nums'],
    },
    body: bodyText,
    productName: {
      ...bodyText,
      fontWeight: '500',
    },
    input: bodyText,
    button: {
      fontFamily: semiBoldFamily,
      fontSize: 16,
      fontWeight: '600',
      lineHeight: 22,
    },
    label: {
      fontFamily: fontFamilies.system,
      fontSize: 14,
      fontWeight: '500',
      lineHeight: 20,
    },
    supportingText: {
      fontFamily: fontFamilies.system,
      fontSize: 13,
      fontWeight: '400',
      lineHeight: 18,
    },
    amount: {
      fontFamily: semiBoldFamily,
      fontSize: 18,
      fontWeight: '600',
      lineHeight: 24,
      fontVariant: ['tabular-nums'],
    },
    skuBarcode: {
      fontFamily: fontFamilies.monospace,
      fontSize: 14,
      fontWeight: '400',
      lineHeight: 20,
    },
  } satisfies Record<string, TextStyle>);
}

// Each alias points to its actual weight; no weight is synthesized from another face.
const interTypography = createTypography(
  fontFamilies.semiBold,
  fontFamilies.bold,
);
const systemTypography = createTypography(
  fontFamilies.system,
  fontFamilies.system,
);

export type TypographyTokens = typeof interTypography;
export type TypographyRole = keyof TypographyTokens;

// Call during render, after the root font gate. Both sets retain stable references.
export function getTypography(): TypographyTokens {
  return isLoaded(fontFamilies.semiBold) && isLoaded(fontFamilies.bold)
    ? interTypography
    : systemTypography;
}
