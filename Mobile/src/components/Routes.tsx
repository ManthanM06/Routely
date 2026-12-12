import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { clock, useJourney } from '../Journey';
import type { JourneyLeg, Itinerary } from '../types/v2';
import { Button, Label, Rule } from './Controls';
import { useColors } from '../theme/tokens';
const sorts = [
  ['generalizedCost', 'Best fit'],
  ['arrivalTime', 'Fastest'],
  ['monetaryFare', 'Cheapest'],
  ['transfers', 'Fewest transfers'],
  ['physicalExertion', 'Least walking'],
] as const;
const modes: Record<string, string> = {
  walk: 'Walk',
  auto: 'Auto',
  'auto-sharing': 'Shared auto',
  cab: 'Taxi',
  transfer: 'Transfer',
  bus: 'Bus',
};
export function service(l: JourneyLeg) {
  if (l.mode === 'metro') return 'Metro ' + (l.line ?? '');
  return modes[l.mode] ?? [l.line, l.mode].filter(Boolean).join(' ');
}
export function Summary({ route, start }: { route: Itinerary; start: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Label kind="title">{Math.ceil((route.arrivalTime - start) / 60)} min</Label>
      <Label kind="small" muted>
        Arrive {clock(route.arrivalTime)}
      </Label>
      <Label kind="title">₹{route.monetaryFare}</Label>
    </View>
  );
}
export function Routes() {
  const { journey, select, selected, setSnap, snap, active } = useJourney();
  const [sort, setSort] = useState<(typeof sorts)[number][0]>('generalizedCost');
  const c = useColors();
  if (!journey || !active) return null;
  const list = journey.result.itineraries,
    start = journey.search.departureTime;
  if (!snap)
    return (
      <Pressable accessibilityRole="button" onPress={() => setSnap(1)}>
        <Summary route={active} start={start} />
        <Label numberOfLines={1}>{active.legs.map(service).join(' → ')}</Label>
      </Pressable>
    );
  return (
    <>
      <Label kind="strong">
        {list.length} routes · {journey.result.timetable} schedule
      </Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {sorts.map(([id, label]) => (
          <Button key={id} active={sort === id} label={label} onPress={() => setSort(id)} />
        ))}
      </ScrollView>
      {list
        .map((r, i) => ({ r, i }))
        .sort((a, b) => a.r[sort] - b.r[sort])
        .map(({ r, i }) => {
          const tag = sorts.slice(1).find(([k]) => list.every((o) => o[k] >= r[k]))?.[1];
          return (
            <View key={i}>
              <Rule />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={'Route ' + (i + 1) + ' for ₹' + r.monetaryFare}
                accessibilityState={{ selected: i === selected }}
                onPress={() => {
                  select(i);
                  setSnap(2);
                }}
                style={{ gap: 7, padding: 12, backgroundColor: selected === i ? c.ground : c.paper }}
              >
                <Summary route={r} start={start} />
                <Label kind="strong">{r.legs.map(service).join(' → ')}</Label>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  {!!tag && (
                    <Label
                      kind="small"
                      style={{
                        backgroundColor: c.ink,
                        color: c.paper,
                        borderRadius: 8,
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                      }}
                    >
                      {tag}
                    </Label>
                  )}
                  <Label kind="small" muted>
                    {r.transfers} transfer{r.transfers === 1 ? '' : 's'} ·{' '}
                    {Math.round(r.physicalExertion)} m walking
                  </Label>
                </View>
                <Label kind="small" muted>
                  {r.advisories[0] ?? (r.transfers ? 'Check interchange access' : 'No interchange')}
                </Label>
              </Pressable>
            </View>
          );
        })}
    </>
  );
}
