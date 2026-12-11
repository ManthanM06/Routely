export interface Coordinate { lat: number; lng: number }
export type Persona = 'daily_commuter' | 'student_budget' | 'elderly_mobility';
export interface PricingFactors { tod?: number; rain?: number; disruption?: number; passPerRide?: number }
export interface PlanRequest {
  origin: Coordinate; destination: Coordinate; departureTime: number;
  date?: string; persona?: Persona; pricing?: PricingFactors;
}
export interface JourneyLeg {
  mode: string; start: number; end: number; fare: number; distanceKm?: number;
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
  persona: Persona; itineraries: Itinerary[]; pricing: FareComparison | null; pricingDistanceBasis: string;
}
export interface Disruption {
  type: 'flood' | 'diversion' | 'suspension'; line: string; stops: string[];
  start: number; end: number; date?: string; depthMm?: number;
}
export interface DisruptionsResponse { events: Disruption[] }
export interface DelayRequest { trip: string; stopIndex: number; seconds: number }
export interface DelayResponse { accepted: true }
