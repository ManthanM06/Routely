import { useNetInfo } from '@react-native-community/netinfo';
import { write } from '../src/api/cache';
import Saved from '../app/saved';
import Disruptions from '../app/disruptions';
import { Button } from '../src/components/Controls';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Explore from '../app';
import { JourneyProvider, useJourney, serviceTime } from '../src/Journey';
import fixture from './fixtures/college.json';
import { api, response } from '../src/api/client';
import Storage from '@react-native-async-storage/async-storage';

jest.mock('../src/components/MapCanvas', () => ({
  __esModule: true,
  default: ({ itinerary }: { itinerary?: { monetaryFare: number } }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text>Map fare {itinerary?.monetaryFare ?? 'none'}</Text>;
  },
}));
jest.mock('@react-native-community/datetimepicker', () => () => null);
jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: async () => ({ granted: false }),
}));
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: React.ReactNode }) => children,
  usePanGesture: () => null,
}));
jest.mock('react-native-worklets', () => ({ scheduleOnRN: jest.fn() }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  useSharedValue: (initial: number) => ({ get: () => initial, set: jest.fn() }),
  useAnimatedStyle: () => ({}),
  withTiming: jest.fn(),
}));
const press = async (name: string) => fireEvent.press(await screen.findByRole('button', { name }));
const client = () =>
  new QueryClient({
    defaultOptions: { mutations: { gcTime: Infinity }, queries: { retry: false, gcTime: Infinity } },
  });
afterEach(() => {
  jest.restoreAllMocks();
});
test('autocomplete, persona, card and map selection', async () => {
  await Storage.clear();
  jest.spyOn(api, 'stations').mockResolvedValue({
    DI: { name: 'Dombivli', coordinates: { lat: 19.218, lng: 73.086 } },
    GNSL: { name: 'Ghansoli', coordinates: { lat: 19.116, lng: 73.007 } },
  });
  const fetcher = jest
    .spyOn(global, 'fetch')
    .mockResolvedValue({ ok: true, json: async () => fixture } as Response);
  await render(
    <QueryClientProvider client={client()}>
      <JourneyProvider>
        <Explore />
      </JourneyProvider>
    </QueryClientProvider>,
  );
  await press('Use GPS');
  expect(screen.getByText(/Location is off/)).toBeTruthy();
  for (const [input, name] of [
    ['Starting place', 'Dombivli'],
    ['Destination', 'Ghansoli'],
  ]) {
    await fireEvent.changeText(screen.getByLabelText(input), name.slice(0, 2));
    await press(name);
  }
  await screen.findByText('Map fare 45');
  await press('Student');
  await waitFor(() =>
    expect(fetcher).toHaveBeenCalledWith(
      expect.stringMatching(/api\/v2\/plan$/),
      expect.objectContaining({ body: expect.stringContaining('student_budget') }),
    ),
  );
  await press('Route 2 for ₹10');
  expect(screen.getByText('Map fare 10')).toBeTruthy();
  expect(screen.queryByText(/undefined|NaN/)).toBeNull();
});
test('midnight service day ends at 00:30', () => {
  expect(serviceTime(0, 30)).toBe(88200);
  expect(serviceTime(1, 0)).toBe(3600);
});

jest.mock('expo-router', () => ({ router: { navigate: jest.fn() } }));
test('08:30 platform guidance, pricing, saving, and simulation controls', async () => {
  await Storage.clear();
  const result = response.parse(fixture);
  jest.spyOn(api, 'stations').mockResolvedValue({});
  const plan = jest.spyOn(api, 'plan').mockResolvedValue(result);
  jest
    .spyOn(api, 'disruptions')
    .mockResolvedValue({
      events: [
        { type: 'flood', depthMm: 80, line: 'Central', stops: ['SIN', 'CLA'], start: 0, end: 172800 },
      ],
    });
  const report = jest.spyOn(api, 'delay').mockResolvedValue({ accepted: true });
  await render(
    <QueryClientProvider client={client()}>
      <JourneyProvider>
        <Seed />
        <Explore />
        <Disruptions />
        <Saved />
      </JourneyProvider>
    </QueryClientProvider>,
  );
  await press('Plan fixture');
  await press('Route 1 for ₹45');
  expect(screen.getByText('Board PF 5')).toBeTruthy();
  expect(screen.getByText('₹45')).toBeTruthy();
  expect(screen.getByText('Surge')).toBeTruthy();
  expect(screen.getByText('₹609.73')).toBeTruthy();
  expect(screen.getByText('₹556.71')).toBeTruthy();
  expect(screen.getByText(/Metered taxi saves/)).toBeTruthy();
  await press('All routes');
  await press('Route 2 for ₹10');
  expect(screen.getByText(/Cross FOB to PF 9 \/ 10/)).toBeTruthy();
  expect(screen.getByText('Alight PF 1 · Doors Right')).toBeTruthy();
  expect(screen.getByText(/₹10 total/)).toBeTruthy();
  await press('Save journey');
  await screen.findByText('Unsave');
  await press('160 mm');
  expect(screen.getByText(/Sion\/Kurla · 160 mm · rerouting/)).toBeTruthy();
  await waitFor(() =>
    expect(plan).toHaveBeenCalledWith(
      expect.objectContaining({ monsoon: true, departureTime: 30600 }),
      false,
    ),
  );
  await press('80 mm');
  await waitFor(() =>
    expect(plan).toHaveBeenCalledWith(expect.objectContaining({ monsoon: false }), true),
  );
  await fireEvent(screen.getByLabelText('Sunday Mega Block'), 'valueChange', true);
  await waitFor(() =>
    expect(plan).toHaveBeenCalledWith(expect.objectContaining({ sundayBlock: true }), true),
  );
  await fireEvent.changeText(screen.getByLabelText('Trip ID'), 'X');
  await fireEvent.changeText(screen.getByLabelText('Stop index'), '1');
  await fireEvent.changeText(screen.getByLabelText('Delay in minutes'), '2');
  await press('Send report');
  await screen.findByText(/Report received/);
  expect(report).toHaveBeenCalledWith({ trip: 'X', stopIndex: 1, seconds: 120 }, true);
  expect(screen.queryByText(/undefined|NaN/)).toBeNull();
});
function Seed() {
  const { update } = useJourney();
  return (
    <Button
      label="Plan fixture"
      onPress={() =>
        update({
          origin: { name: 'Umesh Nagar', lat: 19.227797, lng: 73.082439 },
          destination: {
            name: 'Smt. Indira Gandhi College of Engineering',
            lat: 19.120171,
            lng: 72.998203,
          },
          departureTime: 30600,
        })
      }
    />
  );
}
test('a saved journey opens offline with its selected fare without a network call', async () => {
  const offline = jest.mocked(useNetInfo);
  const old = offline();
  offline.mockReturnValue({ ...old, isConnected: false } as ReturnType<typeof useNetInfo>);
  const fetcher = jest.spyOn(global, 'fetch').mockRejectedValue(Error('offline'));
  try {
    await write('history', {
      saved: [
        {
          search: {
            origin: { lat: 19.22, lng: 73.08, name: 'Umesh Nagar' },
            destination: { lat: 19.12, lng: 72.99, name: 'College' },
            departureTime: 30600,
            persona: 'daily_commuter',
            depth: 0,
            sundayBlock: false,
          },
          result: fixture,
          selected: 1,
          at: 1,
        },
      ],
      recent: [],
    });
    await render(
      <QueryClientProvider client={client()}>
        <JourneyProvider>
          <Explore />
          <Saved />
        </JourneyProvider>
      </QueryClientProvider>,
    );
    await fireEvent.press(await screen.findByText('Umesh Nagar → College'));
    await screen.findByText('Map fare 10');
    expect(screen.getByText('Offline')).toBeTruthy();
    expect(fetcher).not.toHaveBeenCalled();
  } finally {
    offline.mockReturnValue(old);
  }
});
