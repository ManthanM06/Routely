import { View } from 'react-native';
import { clock, useJourney } from '../Journey';
import { useHistory } from '../api/hooks';
import { key } from '../api/cache';
import { Button, Label, Rule } from './Controls';
import { service, Summary } from './Routes';
import { useColors } from '../theme/tokens';
import type { JourneyLeg, PlatformBadge } from '../types/v2';

const confidence = { fixed: 'Verified', typical_range: 'Typical', inferred: 'Estimated' };
function Platform({ action, badge, side }: { action: string; badge?: PlatformBadge; side?: string }) {
  const c = useColors();
  if (!badge) return null;
  const doors = side && side !== 'unknown' ? ' · Doors ' + side[0].toUpperCase() + side.slice(1) : '';
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
      <Label kind="strong">
        {action} {badge.label}
        {doors}
      </Label>
      <Label
        kind="small"
        muted
        style={{
          backgroundColor: c.ground,
          paddingHorizontal: 8,
          paddingVertical: 3,
          borderRadius: 10,
        }}
      >
        {confidence[badge.confidence]}
      </Label>
    </View>
  );
}
function Step({ leg, previous }: { leg: JourneyLeg; previous: number }) {
  const c = useColors();
  const { stations } = useJourney();
  const line = leg.mode === 'metro' ? 'Metro' : leg.line;
  const color = c.lines[line as keyof typeof c.lines] ?? c.quiet;
  const name = (id: string) => stations?.[id]?.name ?? id;
  const wait = Math.ceil((leg.start - previous) / 60);
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Label kind="strong" style={{ width: 54 }}>
        {clock(leg.start)}
      </Label>
      <View style={{ width: 14, alignItems: 'center' }}>
        <View
          style={{
            borderColor: color,
            borderWidth: 3,
            width: 13,
            height: 13,
            borderRadius: 9,
            marginTop: 4,
          }}
        />
        <View style={{ backgroundColor: color, width: 3, flex: 1 }} />
      </View>
      <View style={{ flex: 1, gap: 6, paddingBottom: 16 }}>
        {!!leg.transferHint && (
          <Label style={{ padding: 10, backgroundColor: c.ground, borderRadius: 8 }}>
            {leg.transferHint}
          </Label>
        )}
        {wait > 0 && (
          <Label muted kind="small">
            {wait} min wait and interchange
          </Label>
        )}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Label kind="strong" style={{ color, flex: 1 }}>
            {service(leg)}
          </Label>
          <Label kind="strong">{leg.fare === 0 && leg.trip ? 'Included' : '₹' + leg.fare}</Label>
        </View>
        {!!leg.from && typeof leg.to === 'string' && (
          <Label>
            {name(leg.from)} → {name(leg.to)}
          </Label>
        )}
        <Label muted kind="small">
          To {clock(leg.end)} · {Math.ceil((leg.end - leg.start) / 60)} min
          {leg.distanceKm != null ? ' · ' + leg.distanceKm.toFixed(1) + ' km' : ''}
        </Label>
        <Platform action="Board" badge={leg.boardingPlatform} />
        {!!leg.boardingPlatform?.sideHint && (
          <Label muted kind="small">
            {leg.boardingPlatform.sideHint}
          </Label>
        )}
        <Platform
          action="Alight"
          badge={leg.alightingPlatform}
          side={leg.alightingPlatform?.exitSide}
        />
        {!!leg.platformNote && <Label style={{ color: c.alert }}>{leg.platformNote}</Label>}
      </View>
    </View>
  );
}
export function Detail() {
  const { journey, active, selected, setSnap } = useJourney();
  const { history, add } = useHistory();
  const c = useColors();
  if (!journey || !active) return null;
  const { pricing: p } = journey.result;
  const saved = history.saved.some((j) => key(j.search) === key(journey.search));
  const prices = p
    ? ([
        ['Surge', p.surgeModel.fare],
        ['Convenience', p.convenienceModel.fare],
        ['Kaali-Peeli', p.meteredTaxi],
        ['Pass per ride', p.passPerRide],
      ] as const)
    : [];
  return (
    <>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Button label="All routes" onPress={() => setSnap(1)} />
        <Button
          label={saved ? 'Unsave' : 'Save journey'}
          onPress={() => add({ ...journey, selected }, true)}
        />
      </View>
      <Summary route={active} start={journey.search.departureTime} />
      <Label>
        {journey.search.origin.name} → {journey.search.destination.name}
      </Label>
      <Label muted kind="small">
        {journey.result.timetable} schedule · Confirm platforms on station indicators.
      </Label>
      <Rule />
      {active.legs.map((l, i) => (
        <Step key={i} leg={l} previous={i ? active.legs[i - 1].end : journey.search.departureTime} />
      ))}
      <Label kind="strong">
        Arrive {clock(active.arrivalTime)} · ₹{active.monetaryFare} total
      </Label>
      {[...new Set(active.advisories)].map((a) => (
        <Label key={a} style={{ color: c.alert }}>
          {a}
        </Label>
      ))}
      {journey.search.persona === 'elderly_mobility' && active.transfers > 0 && (
        <Label>Footbridges may involve stairs. Check lift access at the station.</Label>
      )}
      <Rule />
      <Label kind="strong">Compare fares</Label>
      {p ? (
        <>
          <Label muted kind="small">
            Direct road trip · {journey.result.pricingDistanceBasis}
          </Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {prices.map(([title, value]) => (
              <View key={title} style={{ width: '50%', paddingVertical: 10 }}>
                <Label muted kind="small">
                  {title}
                </Label>
                <Label kind="strong">
                  {value == null ? 'Set monthly pass' : '₹' + value.toFixed(2)}
                </Label>
              </View>
            ))}
          </View>
          {p.meteredTaxiCheaper && (
            <Label kind="strong">
              Metered taxi saves ₹{(p.surgeModel.fare - p.meteredTaxi).toFixed(2)} over surge.
            </Label>
          )}
          <Label muted kind="small">
            Maharashtra 2026 model · Surge capped at 0.75×–1.50× base. Pass assumes 50 rides and
            excludes feeders. Set the monthly amount in Saved.
          </Label>
        </>
      ) : (
        <Label>Road pricing unavailable</Label>
      )}
    </>
  );
}
