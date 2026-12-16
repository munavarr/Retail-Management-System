import type { ExpoConfig } from 'expo/config';

const variants = {
  development: {
    name: 'Retail Management System (Dev)',
    identifier: 'com.mnvrk.retail.dev',
    scheme: 'mnvrkretail-dev',
  },
  preview: {
    name: 'Retail Management System (Preview)',
    identifier: 'com.mnvrk.retail.preview',
    scheme: 'mnvrkretail-preview',
  },
  production: {
    name: 'Retail Management System',
    identifier: 'com.mnvrk.retail',
    scheme: 'mnvrkretail',
  },
} as const;

function readVariant(key: 'APP_VARIANT' | 'EXPO_PUBLIC_APP_ENV') {
  const value: string | undefined = process.env[key];
  if (
    value !== undefined &&
    value !== 'development' &&
    value !== 'preview' &&
    value !== 'production'
  ) {
    throw new Error(`${key} must be development, preview, or production.`);
  }
  return value;
}

const appVariant = readVariant('APP_VARIANT');
const publicAppEnv = readVariant('EXPO_PUBLIC_APP_ENV');

if (appVariant && publicAppEnv && appVariant !== publicAppEnv) {
  throw new Error('APP_VARIANT and EXPO_PUBLIC_APP_ENV must match.');
}

const environment = appVariant ?? publicAppEnv ?? 'development';
const identity = variants[environment];

export default {
  name: identity.name,
  slug: 'retail-management-system',
  version: '1.0.0',
  platforms: ['android', 'ios',"web"],
  userInterfaceStyle: 'automatic',
  scheme: identity.scheme,
  android: { package: identity.identifier },
  ios: { bundleIdentifier: identity.identifier },
  plugins: [
    'expo-router',
    'expo-sqlite',
    ['expo-dev-client', { addGeneratedScheme: false }],
    ['expo-splash-screen', {}],
  ],
  extra: { appEnv: environment },
} satisfies ExpoConfig;
