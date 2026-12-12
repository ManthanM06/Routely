import { useRef, useState } from 'react';
import { Keyboard, Platform, TextInput, View, ScrollView, Pressable } from 'react-native';
import * as Location from 'expo-location';
import TimePicker from '@react-native-community/datetimepicker';
import { resolve, type Match, type Place } from '../api/client';
import { useSearch, useNetworkStatus } from '../api/hooks';
import { clock, serviceTime, useJourney } from '../Journey';
import { Button, Label, Rule } from './Controls';
import { elevation, radius, space, type, useColors } from '../theme/tokens';

type Field = 'origin' | 'destination';
const personas = [
  ['daily_commuter', 'Commuter'],
  ['student_budget', 'Student'],
  ['elderly_mobility', 'Elderly'],
] as const;
export default function SearchCard({ onEditing }: { onEditing: (editing: boolean) => void }) {
  const { draft, update } = useJourney();
  const [editing, setEditing] = useState<{ field: Field; text: string }>();
  const [error, setError] = useState('');
  const [picker, setPicker] = useState(false);
  const request = useRef(0);
  const matches = useSearch(editing?.text ?? '');
  const online = useNetworkStatus();
  const c = useColors();
  const date = new Date();
  date.setHours(
    Math.floor(draft.departureTime / 3600) % 24,
    Math.floor(draft.departureTime / 60) % 60,
    0,
    0,
  );
  async function choose(field: Field, load: () => Promise<Place>) {
    const id = ++request.current;
    Keyboard.dismiss();
    setError('');
    try {
      const p = await load();
      if (id !== request.current) return;
      const other = field === 'origin' ? draft.destination : draft.origin;
      if (other?.lat === p.lat && other.lng === p.lng) throw Error('Choose two different places.');
      onEditing(false);
      setEditing(undefined);
      update({ [field]: p });
    } catch (e) {
      if (id === request.current) setError(e instanceof Error ? e.message : 'Try searching again.');
    }
  }
  const gps = () =>
    choose('origin', async () => {
      if (!(await Location.requestForegroundPermissionsAsync()).granted)
        throw Error('Location is off. Enter your starting place.');
      const { coords } = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      return { lat: coords.latitude, lng: coords.longitude, name: 'My location' };
    });
  function input(field: Field, title: string) {
    return (
      <TextInput
        accessibilityLabel={title}
        placeholder={title}
        placeholderTextColor={c.quiet}
        value={editing?.field === field ? editing.text : (draft[field]?.name ?? '')}
        selectTextOnFocus
        autoCorrect={false}
        style={[type.strong, { height: 48, color: c.ink, paddingHorizontal: 8 }]}
        onFocus={() => {
          request.current++;
          onEditing(true);
          setEditing({ field, text: draft[field]?.name ?? '' });
          setError('');
        }}
        onChangeText={(text) => {
          request.current++;
          onEditing(true);
          setEditing({ field, text });
        }}
      />
    );
  }
  return (
    <View
      style={[
        elevation,
        { backgroundColor: c.paper, borderRadius: radius.md, padding: space.sm, gap: 6 },
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ gap: 29, alignItems: 'center' }}>
          <Label kind="small">A</Label>
          <Label kind="small">B</Label>
        </View>
        <View style={{ flex: 1 }}>
          {input('origin', 'Starting place')}
          <Rule />
          {input('destination', 'Destination')}
        </View>
        <View style={{ gap: 4 }}>
          <Button label="GPS" hint="Use GPS" onPress={gps} />
          <Button
            label="⇅"
            hint="Swap places"
            onPress={() => {
              request.current++;
              onEditing(false);
              setEditing(undefined);
              Keyboard.dismiss();
              update({ origin: draft.destination, destination: draft.origin });
            }}
          />
        </View>
      </View>
      {!!error && (
        <Label kind="small" style={{ color: c.alert }}>
          {error}
        </Label>
      )}
      {editing ? (
        <View>
          <ScrollView keyboardShouldPersistTaps="always" style={{ maxHeight: 158 }}>
            {matches.map((m: Match, i) => (
              <Pressable
                key={m.name + i}
                accessibilityRole="button"
                onPress={() => choose(editing.field, () => resolve(m))}
                style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 8 }}
              >
                <Label numberOfLines={2}>{m.name}</Label>
              </Pressable>
            ))}
            {!matches.length && (
              <Label muted kind="small">
                {online ? 'Search stations or landmarks' : 'Offline · cached stations only'}
              </Label>
            )}
          </ScrollView>
          <Button
            label="Cancel"
            onPress={() => {
              request.current++;
              onEditing(false);
              setEditing(undefined);
              Keyboard.dismiss();
            }}
          />
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 4 }}
        >
          <Button
            label={clock(draft.departureTime) + ' IST'}
            hint="Departure time"
            onPress={() => {
              onEditing(true);
              setPicker(true);
            }}
          />
          {personas.map(([persona, label]) => (
            <Button
              key={persona}
              label={label}
              active={persona === draft.persona}
              onPress={() => update({ persona })}
            />
          ))}
        </ScrollView>
      )}
      {picker && (
        <TimePicker
          value={date}
          mode="time"
          is24Hour
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onDismiss={() => {
            onEditing(false);
            setPicker(false);
          }}
          onValueChange={(_, d) => {
            if (Platform.OS === 'android') {
              onEditing(false);
              setPicker(false);
            }
            if (d) update({ departureTime: serviceTime(d.getHours(), d.getMinutes()) });
          }}
        />
      )}
      {picker && Platform.OS === 'ios' && (
        <Button
          label="Done"
          onPress={() => {
            onEditing(false);
            setPicker(false);
          }}
        />
      )}
    </View>
  );
}
