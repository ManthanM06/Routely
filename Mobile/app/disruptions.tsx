import { router } from 'expo-router';
import { ScrollView, View, TextInput, Switch } from 'react-native';
import { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useJourney } from '../src/Journey';
import { useDisruptions, useDelay, useNetworkStatus } from '../src/api/hooks';
import { Label, Button, Rule } from '../src/components/Controls';
import { useColors } from '../src/theme/tokens';

export default function Disruptions() {
  const c = useColors();
  const { draft, update, active, snapshot } = useJourney();
  const mild = draft.depth === 80;
  const { data, isError } = useDisruptions(mild);
  const delay = useDelay(mild);
  const online = useNetworkStatus();
  const [trip, setTrip] = useState('');
  const [index, setIndex] = useState('');
  const [minutes, setMinutes] = useState('');
  const valid =
    trip.trim() &&
    /^\d+$/.test(index) &&
    Number(index) <= 65535 &&
    /^\d+$/.test(minutes) &&
    Number(minutes) > 0 &&
    Number(minutes) <= 546;
  const field = (label: string, value: string, change: (s: string) => void, numeric = false) => (
    <TextInput
      accessibilityLabel={label}
      placeholder={label}
      placeholderTextColor={c.quiet}
      value={value}
      autoCapitalize="none"
      keyboardType={numeric ? 'number-pad' : 'default'}
      onChangeText={(text) => {
        delay.reset();
        change(text);
      }}
      style={{
        minHeight: 48,
        color: c.ink,
        backgroundColor: c.ground,
        borderRadius: 8,
        paddingHorizontal: 12,
      }}
    />
  );
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.paper }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 16 }}>
        <Label kind="title">Disruptions</Label>
        <Label kind="strong">Simulate rain at Sion and Kurla</Label>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {([0, 80, 160] as const).map((depth) => (
            <Button
              key={depth}
              active={draft.depth === depth}
              label={depth + ' mm'}
              style={{ flex: 1 }}
              onPress={() => update({ depth })}
            />
          ))}
        </View>
        <Label muted>
          {mild
            ? '80 mm slows trains on the Central line. Requires the dedicated simulator.'
            : draft.depth
              ? '160 mm closes the affected section.'
              : 'No simulated waterlogging.'}
        </Label>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            minHeight: 48,
          }}
        >
          <Label>Sunday Mega Block</Label>
          <Switch
            accessibilityLabel="Sunday Mega Block"
            value={draft.sundayBlock}
            onValueChange={(sundayBlock) => update({ sundayBlock })}
          />
        </View>
        <Button active label="View routes" onPress={() => router.navigate('/')} />
        <Rule />
        <Label kind="strong">{mild ? 'Simulation events' : 'Network events'}</Label>
        <Label>
          {!online
            ? 'Offline'
            : isError
              ? 'Cannot reach the planner'
              : data?.events.map((e) => e.line + ' · ' + e.type).join('\n') ||
                'No reported disruptions'}
        </Label>
        <Rule />
        <Label kind="strong">Report a delay</Label>
        <Label muted>
          Use the full service stop index, starting at 0. Reports affect{' '}
          {mild ? 'the simulator only' : 'other users of this planner'}.
        </Label>
        {active?.legs
          .filter((l) => l.trip)
          .map((l) => (
            <Button
              key={l.trip}
              label={l.trip ?? ''}
              active={trip === l.trip}
              onPress={() => {
                setTrip(l.trip ?? '');
                delay.reset();
              }}
            />
          ))}
        {field('Trip ID', trip, setTrip)}
        {field('Stop index', index, setIndex, true)}
        {field('Delay in minutes', minutes, setMinutes, true)}
        <Button
          label="Send report"
          disabled={!online || !valid || delay.isPending}
          onPress={() =>
            delay.mutate(
              { trip: trip.trim(), stopIndex: Number(index), seconds: Number(minutes) * 60 },
              {
                onSuccess: () => {
                  if (snapshot) update({});
                },
              },
            )
          }
        />
        {delay.isSuccess && <Label>Report received. Routes refreshed.</Label>}
        {delay.isError && <Label style={{ color: c.alert }}>{delay.error.message}</Label>}
      </ScrollView>
    </SafeAreaView>
  );
}
