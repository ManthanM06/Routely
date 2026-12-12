import { Tabs } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { JourneyProvider } from '../src/Journey';
import { useColors } from '../src/theme/tokens';
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
export default function Layout() {
  const c = useColors();
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={client}>
        <JourneyProvider>
          <Tabs
            screenOptions={{
              headerShown: false,
              tabBarStyle: { backgroundColor: c.paper, borderTopColor: c.hair },
              tabBarActiveTintColor: c.ink,
              tabBarInactiveTintColor: c.quiet,
              tabBarIconStyle: { display: 'none' },
              tabBarLabelStyle: { fontWeight: '600', fontSize: 14, lineHeight: 48 },
            }}
          >
            <Tabs.Screen name="index" options={{ title: 'Explore' }} />
            <Tabs.Screen name="saved" options={{ title: 'Saved' }} />
            <Tabs.Screen name="disruptions" options={{ title: 'Disruptions' }} />
          </Tabs>
        </JourneyProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
