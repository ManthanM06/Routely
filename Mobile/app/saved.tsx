import { useState } from 'react';
import { router } from 'expo-router';
import { ScrollView, TextInput, View, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useHistory, useNetworkStatus } from '../src/api/hooks';
import { key } from '../src/api/cache';
import { clock, useJourney } from '../src/Journey';
import { useColors } from '../src/theme/tokens';
import { Button, Label, Rule } from '../src/components/Controls';

export default function Saved() {
  const { history, warning } = useHistory();
  const { open, draft, update } = useJourney();
  const [amount, setAmount] = useState(String(draft.monthlyPass ?? ''));
  const c = useColors(),
    online = useNetworkStatus();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.paper }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled">
        <Label kind="title">Saved journeys</Label>
        {!online && <Label>Offline · viewing stored journeys</Label>}
        {warning && <Label>Unable to save to this device</Label>}
        {(['saved', 'recent'] as const).map((group) => (
          <View key={group} style={{ gap: 12 }}>
            {group === 'recent' && <Label kind="strong">Recent searches</Label>}
            {!history[group].length && (
              <Label muted>
                {group === 'saved'
                  ? 'Save a route from journey details.'
                  : 'Your planned trips will appear here.'}
              </Label>
            )}
            {history[group].map((j) => (
              <View key={key(j.search)}>
                <Rule />
                <Pressable
                  accessibilityRole="button"
                  style={{ gap: 6, paddingVertical: 12 }}
                  onPress={() => {
                    open(j);
                    router.navigate('/');
                  }}
                >
                  <Label kind="strong">
                    {j.search.origin.name} → {j.search.destination.name}
                  </Label>
                  <Label muted kind="small">
                    {clock(j.search.departureTime)} IST · {j.search.depth} mm
                    {j.search.sundayBlock ? ' · Block' : ''} · {new Date(j.at).toLocaleDateString()}
                  </Label>
                </Pressable>
                <Button
                  label="Plan again"
                  disabled={!online}
                  onPress={() => {
                    open(j, true);
                    router.navigate('/');
                  }}
                />
              </View>
            ))}
          </View>
        ))}
        <Rule />
        <Label kind="strong">Monthly rail pass (₹)</Label>
        <TextInput
          accessibilityLabel="Monthly pass"
          keyboardType="number-pad"
          value={amount}
          onChangeText={setAmount}
          style={{
            backgroundColor: c.ground,
            color: c.ink,
            minHeight: 48,
            padding: 10,
            borderRadius: 8,
          }}
        />
        <Button
          label="Update comparison"
          disabled={!online || !/^\d{0,6}$/.test(amount) || Number(amount) > 100000}
          onPress={() => {
            update({ monthlyPass: amount ? Number(amount) : undefined });
            router.navigate('/');
          }}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
