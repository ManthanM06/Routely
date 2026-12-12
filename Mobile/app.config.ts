import type { ExpoConfig } from 'expo/config';
const config: ExpoConfig = {
  name: 'TranzMetMMR', slug: 'tranzmet-mmr', scheme: 'tranzmet', version: '1.0.0',
  userInterfaceStyle: 'automatic',
  android: { package: 'in.tranzmet.mmr' },
  ios: { bundleIdentifier: 'in.tranzmet.mmr', infoPlist: { NSLocalNetworkUsageDescription: 'Connect to your local journey planner.' } },
  plugins: ['expo-router','expo-dev-client',['expo-build-properties',{android:{usesCleartextTraffic:process.env.APP_ENV!=='production'}}]],
};
export default config;
