import type { ExpoConfig } from 'expo/config';
const config: ExpoConfig = {
  name: 'TranzMetMMR',
  slug: 'tranzmet-mmr',
  scheme: 'tranzmet',
  version: '1.0.0',
  userInterfaceStyle: 'automatic',
  android: { package: 'in.tranzmet.mmr' },
  ios: {
    bundleIdentifier: 'in.tranzmet.mmr',
    infoPlist: { NSLocalNetworkUsageDescription: 'Connect to your local journey planner.' },
  },
  plugins: [
    'expo-router',
    'expo-dev-client',
    '@maplibre/maplibre-react-native',
    '@react-native-community/datetimepicker',
    ['expo-location', { locationWhenInUsePermission: 'Use your location to start a journey.' }],
    [
      'expo-build-properties',
      { android: { usesCleartextTraffic: process.env.APP_ENV !== 'production' } },
    ],
  ],
};
export default config;
