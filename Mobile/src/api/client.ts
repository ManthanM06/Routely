import { Platform } from 'react-native';
import { z } from 'zod';
import type {
  Coordinate,
  PlanRequest,
  PlanResponse,
  FareRequest,
  FareResponse,
  DelayRequest,
  DisruptionsResponse,
} from '../types/v2';

export const base = (
  process.env.EXPO_PUBLIC_API_BASE_URL ||
  'http://' + (Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1') + ':3000'
).replace(/\/$/, '');
const moderate = process.env.EXPO_PUBLIC_FLOOD_API_URL || base.replace(/:3000$/, ':3001');
export const point = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });
export const place = point.extend({ name: z.string() });
export type Place = z.infer<typeof place>;
const badge = z.object({
  label: z.string(),
  numbers: z.array(z.string()),
  confidence: z.enum(['fixed', 'typical_range', 'inferred']),
});
const n = z.number(),
  str = z.string();
const leg = z.object({
  mode: str,
  start: n,
  end: n,
  fare: n,
  distanceKm: n.optional(),
  trip: str.optional(),
  line: str.optional(),
  direction: str.optional(),
  from: str.optional(),
  to: z.union([n, str]).optional(),
  stops: z.array(str).optional(),
  change: z.boolean().optional(),
  exertion: n.optional(),
  sidewalkQuality: n.optional(),
  fareConfidence: z.enum(['estimated', 'official']).optional(),
  boardingPlatform: badge.extend({ sideHint: str.optional() }).optional(),
  alightingPlatform: badge
    .extend({ exitSide: z.enum(['left', 'right', 'both', 'unknown']) })
    .optional(),
  platformNote: str.optional(),
  transferHint: str.optional(),
  geometry: z
    .object({ type: z.literal('LineString'), coordinates: z.array(z.array(n).length(2)) })
    .optional(),
});
const quote = z.object({ fare: n, driverAmount: n });
const comparison = z.object({
  base: n,
  surgeModel: quote,
  convenienceModel: quote,
  meteredTaxi: n,
  meteredTaxiCheaper: z.boolean(),
});
export const response = z.object({
  persona: z.enum(['daily_commuter', 'student_budget', 'elderly_mobility']),
  timetable: z.enum(['generated', 'compiled']),
  itineraries: z.array(
    z.object({
      arrivalTime: n,
      monetaryFare: n,
      transfers: n,
      physicalExertion: n,
      generalizedCost: n,
      advisories: z.array(str),
      routeCard: str,
      legs: z.array(leg).min(1),
    }),
  ),
  pricing: comparison.extend({ passPerRide: n.nullable() }).nullable(),
  pricingDistanceBasis: str,
});
const events = z.object({
  events: z.array(
    z.object({
      type: z.enum(['flood', 'diversion', 'suspension']),
      line: str,
      stops: z.array(str),
      start: n,
      end: n,
      date: str.optional(),
      depthMm: n.optional(),
    }),
  ),
});
export const stationsSchema = z.record(str, z.object({ name: str, coordinates: point }));
export type Stations = z.infer<typeof stationsSchema>;
async function request<T>(url: string, schema: z.ZodType<T>, body?: unknown): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      ...(body === undefined
        ? {}
        : {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }),
    });
    const value = await res.json();
    if (!res.ok) throw Error(value?.error || 'Request failed (' + res.status + ')');
    const parsed = schema.safeParse(value);
    if (!parsed.success) throw Error('Unexpected planner response. Please retry.');
    return parsed.data;
  } finally {
    clearTimeout(timer);
  }
}
export const api = {
  stations: () => request(base + '/api/v1/stations', stationsSchema),
  plan: (q: PlanRequest, mild = false): Promise<PlanResponse> =>
    request((mild ? moderate : base) + '/api/v2/plan', response, q),
  fare: (q: FareRequest): Promise<FareResponse> =>
    request(
      base + '/api/v2/fares/estimate',
      z.union([
        comparison.extend({ passPerRide: n.nullish() }),
        z.object({
          fare: n.nullable(),
          perRide: n.optional(),
          cidcoApplicable: z.boolean().optional(),
          fareConfidence: z.enum(['official', 'estimated']).optional(),
        }),
      ]),
      q,
    ),
  disruptions: (mild = false): Promise<DisruptionsResponse> =>
    request((mild ? moderate : base) + '/api/v2/disruptions', events),
  delay: (q: DelayRequest, mild = false) =>
    request(
      (mild ? moderate : base) + '/api/v2/telemetry/delay',
      z.object({ accepted: z.literal(true) }),
      q,
    ),
};
const geocoder = 'https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/';
const extent = '&searchExtent=72.3,18.3,73.8,19.9&f=json';
export type Match = { name: string; coordinates?: Coordinate; magicKey?: string };
export async function suggest(term: string): Promise<Match[]> {
  const query = term.replace(/\bclg\b/gi, 'college').replace(/\bdombivali\b/gi, 'Dombivli');
  const data = await request(
    geocoder +
      'suggest?text=' +
      encodeURIComponent(query) +
      '&location=73,19.1&countryCode=IND' +
      extent,
    z.object({ suggestions: z.array(z.object({ text: str, magicKey: str })) }),
  );
  return data.suggestions.map(({ text, magicKey }) => ({ name: text, magicKey }));
}
export async function resolve(match: Match): Promise<Place> {
  if (match.coordinates) return { ...match.coordinates, name: match.name };
  const { candidates } = await request(
    geocoder +
      'findAddressCandidates?SingleLine=' +
      encodeURIComponent(match.name) +
      '&magicKey=' +
      encodeURIComponent(match.magicKey ?? '') +
      extent,
    z.object({ candidates: z.array(z.object({ location: z.object({ x: n, y: n }) })) }),
  );
  const loc = candidates[0]?.location;
  if (!loc || loc.x < 72.3 || loc.x > 73.8 || loc.y < 18.3 || loc.y > 19.9)
    throw Error('Choose a location in Mumbai region.');
  return { lat: loc.y, lng: loc.x, name: match.name.split(',').slice(0, 2).join(', ') };
}
