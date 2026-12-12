import { View } from 'react-native';
import { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useJourney } from '../src/Journey';
import MapCanvas from '../src/components/MapCanvas';
import Sheet, { heights } from '../src/components/Sheet';
import SearchCard from '../src/components/SearchCard';
import { Detail } from '../src/components/Detail';
import { Routes } from '../src/components/Routes';
import { Button, Label } from '../src/components/Controls';
import { useHistory, useNetworkStatus } from '../src/api/hooks';
import { useColors } from '../src/theme/tokens';

export default function Explore() {
  const { draft, query, journey, snap, setSnap, active, stations, snapshot } = useJourney();
  const online = useNetworkStatus(),
    { warning } = useHistory(),
    c = useColors();
  const [editing, setEditing] = useState(false);
  const [height, setHeight] = useState(700);
  const [top, setTop] = useState(200);
  const scenario = [
    draft.depth === 160
      ? 'Sion/Kurla · 160 mm · rerouting around closure'
      : draft.depth === 80
        ? 'Sion/Kurla · 80 mm · slower trains'
        : '',
    draft.sundayBlock ? 'Sunday Mega Block' : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const status = warning
    ? 'Storage unavailable'
    : !online
      ? 'Offline'
      : snapshot
        ? 'Stored journey'
        : query.isError && journey
          ? 'Last known route'
          : '';
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.ground }}>
      <View style={{ flex: 1 }} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
        <MapCanvas
          origin={draft.origin}
          destination={draft.destination}
          itinerary={active}
          stations={stations}
          top={Math.min(height * 0.34, top + 16)}
          bottom={active ? Math.min(height * 0.48, heights(height)[snap]) : 32}
        />
        <View style={{ padding: 12, gap: 6 }} onLayout={(e) => setTop(e.nativeEvent.layout.height)}>
          <SearchCard onEditing={setEditing} />
          {!!scenario && (
            <Label
              kind="small"
              style={{ backgroundColor: c.paper, color: c.alert, padding: 8, borderRadius: 8 }}
            >
              Simulation · {scenario}
            </Label>
          )}
          {!!status && (
            <Label
              kind="small"
              style={{
                backgroundColor: c.paper,
                color: c.alert,
                padding: 8,
                borderRadius: 12,
                alignSelf: 'flex-start',
              }}
            >
              {status}
            </Label>
          )}
          {query.isFetching && (
            <Label style={{ backgroundColor: c.paper, padding: 8 }}>Finding routes…</Label>
          )}
          {draft.origin && draft.destination && !active && !query.isFetching && (
            <View style={{ backgroundColor: c.paper, padding: 12, gap: 6 }}>
              <Label>
                {!online
                  ? 'No cached journey for these settings'
                  : query.isError
                    ? draft.depth === 80
                      ? 'Start the 80 mm simulator or select another preset.'
                      : 'Planner unavailable. Check your connection.'
                    : 'No route found for these places.'}
              </Label>
              {online && <Button label="Retry" onPress={() => void query.refetch()} />}
            </View>
          )}
        </View>
        {active && !editing && (
          <Sheet height={height} snap={snap} setSnap={setSnap}>
            {snap === 2 ? <Detail /> : <Routes />}
          </Sheet>
        )}
      </View>
    </SafeAreaView>
  );
}
