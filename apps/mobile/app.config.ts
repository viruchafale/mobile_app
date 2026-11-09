import { ExpoConfig, ConfigContext } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'GridLock',
  slug: 'gridlock-delhi-ncr',
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'dark',
  scheme: 'gridlock',
  platforms: ['android', 'ios', 'web'],
  android: {
    package: 'com.gridlock.delhincr',
    adaptiveIcon: {
      backgroundColor: '#0A0F1A',
    },
    permissions: [
      'ACCESS_COARSE_LOCATION',
      'ACCESS_FINE_LOCATION',
    ],
    ...(process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY
      ? {
          config: {
            googleMaps: {
              apiKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY,
            },
          },
        }
      : {}),
  },
  ios: {
    supportsTablet: false,
    bundleIdentifier: 'com.gridlock.delhincr',
  },
  plugins: [
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'GridLock uses your location to center the Delhi NCR traffic map and find nearby congestion.',
      },
    ],
  ],
  extra: {
    defaultLanHost: process.env.EXPO_PUBLIC_LAN_HOST || '10.7.9.120',
  },
});
