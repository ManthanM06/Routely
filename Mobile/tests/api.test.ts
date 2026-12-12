import Storage from '@react-native-async-storage/async-storage';
import { api, response, resolve } from '../src/api/client';
import { empty, remember, hydrate, write, type Search } from '../src/api/cache';
import { toRequest } from '../src/api/hooks';
import fixture from './fixtures/college.json';
const search: Search = {
  origin: { name: 'Umesh Nagar', lat: 19.227797, lng: 73.082439 },
  destination: { name: 'College', lat: 19.120171, lng: 72.998203 },
  departureTime: 30600,
  persona: 'daily_commuter',
  depth: 0,
  sundayBlock: false,
};
afterEach(() => {
  jest.restoreAllMocks();
});
test('parses real platform data, optional fields and fares', async () => {
  const plan = response.parse(fixture);
  expect(plan.itineraries[1].legs[1].boardingPlatform?.label).toBe('PF 5');
  expect(plan.itineraries[1].legs[0].alightingPlatform).toBeUndefined();
  expect(response.parse({ ...fixture, pricing: null }).pricing).toBeNull();
  expect(toRequest({ ...search, depth: 160 })).toMatchObject({ monsoon: true });
  expect(toRequest(search).origin).not.toHaveProperty('name');
  jest
    .spyOn(global, 'fetch')
    .mockResolvedValue({ ok: true, json: async () => ({ fare: 10 }) } as Response);
  expect(await api.fare({ kind: 'rail', distanceKm: 27 })).toEqual({ fare: 10 });
});
test('rejects invalid results and surfaces API error messages', async () => {
  jest
    .spyOn(global, 'fetch')
    .mockResolvedValueOnce({ ok: false, json: async () => ({ error: 'Bad trip' }) } as Response)
    .mockResolvedValueOnce({ ok: true, json: async () => ({}) } as Response);
  await expect(api.delay({ trip: 'x', stopIndex: 0, seconds: 60 })).rejects.toThrow('Bad trip');
  await expect(api.plan(toRequest(search))).rejects.toThrow('Unexpected planner');
  expect(await resolve({ name: 'Station', coordinates: search.origin })).toMatchObject({
    name: 'Station',
  });
});
test('hydrates offline saved and recent journeys and tolerates damaged storage', async () => {
  await Storage.clear();
  const j = { search, result: response.parse(fixture), at: 1 };
  const h = remember(remember(remember(empty, j), j), j, true);
  expect(h.recent).toHaveLength(1);
  await write('history', h);
  expect(await hydrate()).toEqual(h);
  expect(remember(h, j, true).saved).toHaveLength(0);
  await write('history', { recent: [{}] });
  expect(await hydrate()).toEqual(empty);
});
test('multi-row cache preserves the last complete snapshot if an update fails', async () => {
  const result = response.parse(fixture);
  result.itineraries[0].routeCard = 'x'.repeat(260000);
  const snapshot = { recent: [{ search, result, at: 1 }], saved: [] };
  await write('history', snapshot);
  jest.spyOn(Storage, 'multiSet').mockRejectedValueOnce(Error('full'));
  await expect(write('history', empty)).rejects.toThrow('full');
  expect((await hydrate()).recent[0].result.itineraries[0].routeCard.length).toBe(260000);
});
