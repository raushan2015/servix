// Author: RAUSHAN KUMAR CHAUDHARY
import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Servix',
  slug: 'servix',
  // The Expo account the app is built and updated under (EAS).
  owner: 'raushan2015',
  version: '1.0.0',
  // JavaScript updates reach only builds of the same app version (a new native module needs a new version).
  runtimeVersion: { policy: 'appVersion' },
  updates: { url: 'https://u.expo.dev/cb91a0ff-4d32-4885-b02b-0b0e41d9b124' },
  extra: { ...config.extra, eas: { projectId: 'cb91a0ff-4d32-4885-b02b-0b0e41d9b124' } },
  scheme: 'servix',
  orientation: 'portrait',
  userInterfaceStyle: 'dark',
  backgroundColor: '#020b18',
  icon: './assets/icon.png',
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'app.techshan.servix',
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      NSLocalNetworkUsageDescription: 'Servix connects to the servers you add on your network.',
      NSFaceIDUsageDescription: 'Servix uses Face ID to unlock the app.',
      NSAppTransportSecurity: {
        NSAllowsArbitraryLoads: true,
        NSAllowsLocalNetworking: true,
      },
    },
  },
  android: {
    package: 'app.techshan.servix',
    versionCode: Number(process.env.ANDROID_VERSION_CODE) || 4,
    adaptiveIcon: {
      foregroundImage: './assets/icon.png',
      backgroundColor: '#020b18',
    },
  },
  web: {
    favicon: './assets/icon.png',
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    [
      'expo-local-authentication',
      {
        faceIDPermission: 'Servix uses Face ID to unlock the app.',
      },
    ],
    'expo-localization',
    'expo-font',
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        resizeMode: 'contain',
        backgroundColor: '#020b18',
      },
    ],
    [
      'expo-build-properties',
      {
        android: {
          usesCleartextTraffic: true,
        },
      },
    ],
  ],
});
