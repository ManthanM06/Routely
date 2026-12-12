import Storage from '@react-native-async-storage/async-storage';
import { z } from 'zod';
import { base, place, response, stationsSchema } from './client';

export const searchSchema = z.object({
  origin: place,
  destination: place,
  departureTime: z.number(),
  persona: z.enum(['daily_commuter', 'student_budget', 'elderly_mobility']),
  depth: z.union([z.literal(0), z.literal(80), z.literal(160)]),
  sundayBlock: z.boolean(),
  monthlyPass: z.number().optional(),
});
export type Search = z.infer<typeof searchSchema>;
const journey = z.object({
  selected: z.number().optional(),
  search: searchSchema,
  result: response,
  at: z.number(),
});
export type Journey = z.infer<typeof journey>;
const history = z.object({ recent: z.array(journey), saved: z.array(journey) });
export type History = z.infer<typeof history>;
export const empty: History = { recent: [], saved: [] };
export const key = (s: Search) => JSON.stringify(searchSchema.parse(s));
const prefix = 'tranzmet:v2:' + base + ':';
// Split long road geometries into bounded Android storage rows. Switch the
// manifest only after the entire next generation has been written.
const chunkSize = 240000;
const manifest = z.object({ slot: z.enum(['a', 'b']), count: z.number().int().positive().max(1000) });
const rows = (id: string, m: z.infer<typeof manifest>) =>
  Array.from({ length: m.count }, (_, i) => id + ':' + m.slot + ':' + i);
async function read<T>(name: string, schema: z.ZodType<T>) {
  try {
    await pending.catch(() => {});
    const id = prefix + name;
    const raw = JSON.parse((await Storage.getItem(id)) ?? 'null');
    const parts = manifest.safeParse(raw);
    if (!parts.success) return schema.safeParse(raw).data;
    const data = await Storage.multiGet(rows(id, parts.data));
    if (data.some(([, v]) => v === null)) return undefined;
    return schema.safeParse(JSON.parse(data.map(([, v]) => v).join(''))).data;
  } catch {
    return undefined;
  }
}
let pending = Promise.resolve();
export function write(name: string, value: unknown) {
  pending = pending
    .catch(() => {})
    .then(async () => {
      const id = prefix + name;
      const existing = await Storage.getItem(id);
      let previous;
      try {
        previous = manifest.safeParse(JSON.parse(existing ?? 'null')).data;
      } catch {
        /* overwrite damaged manifest */
      }
      const raw = JSON.stringify(value);
      const next = manifest.parse({
        slot: previous?.slot === 'a' ? 'b' : 'a',
        count: Math.ceil(raw.length / chunkSize),
      });
      await Storage.multiSet(
        rows(id, next).map((row, i) => [row, raw.slice(i * chunkSize, (i + 1) * chunkSize)]),
      );
      await Storage.setItem(id, JSON.stringify(next));
      if (previous) await Storage.multiRemove(rows(id, previous));
    });
  return pending;
}
export const hydrate = async () => (await read('history', history)) ?? empty;
export const loadStations = () => read('stations', stationsSchema);
export function remember(h: History, j: Journey, save = false): History {
  const group = save ? 'saved' : 'recent';
  const rest = h[group].filter((x) => key(x.search) !== key(j.search));
  const remove = save && rest.length !== h.saved.length;
  return { ...h, [group]: remove ? rest : [j, ...rest].slice(0, save ? 30 : 8) };
}
