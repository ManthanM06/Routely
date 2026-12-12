export interface Coordinate { lat: number; lng: number }
export type Persona = 'daily_commuter' | 'student_budget' | 'elderly_mobility';
export interface PricingFactors { tod?: number; rain?: number; disruption?: number; passPerRide?: number }
export interface PlanRequest {
  origin: Coordinate; destination: Coordinate; departureTime: number;
  monsoon?: boolean; sundayBlock?: boolean; monthlyPass?: number;
  date?: string; persona?: Persona; pricing?: PricingFactors;
}
export interface PlatformBadge {
  label: string;
  numbers: string[];
  confidence: 'fixed' | 'typical_range' | 'inferred';
}
export interface JourneyLeg {
  boardingPlatform?: PlatformBadge & {sideHint?: string};
  alightingPlatform?: PlatformBadge & {exitSide: 'left' | 'right' | 'both' | 'unknown'};
  platformNote?: string;
  transferHint?: string;
  mode: string; start: number; end: number; fare: number; distanceKm?: number;
  stops?: string[]; from?: string; to?: string | number; change?: boolean; exertion?: number;
  fareConfidence?: 'official' | 'estimated'; sidewalkQuality?: number;
  trip?: string; line?: string; direction?: string; geometry?: { type: 'LineString'; coordinates: number[][] };
}
export interface Itinerary {
  arrivalTime: number; monetaryFare: number; transfers: number; physicalExertion: number;
  generalizedCost: number; routeCard: string; advisories: string[]; legs: JourneyLeg[];
}
export interface ModelFare { fare: number; driverAmount: number }
export interface FareComparison {
  base: number; surgeModel: ModelFare; convenienceModel: ModelFare; meteredTaxi: number;
  meteredTaxiCheaper: boolean; passPerRide: number | null;
}
export interface PlanResponse {
  timetable: 'generated' | 'compiled'; persona: Persona; itineraries: Itinerary[]; pricing: FareComparison | null; pricingDistanceBasis: string;
}
export interface Disruption {
  type: 'flood' | 'diversion' | 'suspension'; line: string; stops: string[];
  start: number; end: number; date?: string; depthMm?: number;
}
export interface DisruptionsResponse { events: Disruption[] }
export interface DelayRequest { trip: string; stopIndex: number; seconds: number }
export interface DelayResponse { accepted: true }

export type FareRequest =
  | { kind: 'rail'; distanceKm: number; travelClass?: 'second' | 'first' | 'ac'; digital?: boolean; child?: boolean; cidcoApplicable?: boolean; cidcoSurcharge?: number }
  | { kind: 'metro'; distanceKm: number; line: '1' | '2A' | '7' | '9' | '2B' | '3' | 'NM1'; from?: string; to?: string; pwd?: boolean }
  | { kind: 'bus'; operator: 'BEST' | 'TMT' | 'KDMT' | 'NMMT'; distanceKm?: number; ac?: boolean; concession?: boolean; outerToll?: boolean; pass?: 'student60' | 'monthly' | 'daily' }
  | { kind: 'meter'; mode: 'auto' | 'taxi'; distanceKm: number; localHour: number; idleMinutes?: number; ac?: boolean }
  | { kind: 'comparison'; distanceKm: number; localHour: number; pricing?: PricingFactors }
  | { kind: 'season'; monthlyFare: number; period: 'MST' | 'QST' | 'HST' | 'YST'; student?: boolean }
  | { kind: 'shareAuto'; distanceKm: number; corridorActive: boolean; autoAllowed: boolean }
  | { kind: 'aggregator'; distanceKm: number; localHour: number; tier?: 0 | 1 | 2; surge?: number; convenienceMultiplier?: number };
export type FareResponse = FareComparison | Omit<FareComparison, 'passPerRide'> |
  { fare: number | null; perRide?: number; fareConfidence?: 'official' | 'estimated'; cidcoApplicable?: boolean };
export type DisruptionsRequest = DisruptionsResponse;
export interface ApiError { error: string }
