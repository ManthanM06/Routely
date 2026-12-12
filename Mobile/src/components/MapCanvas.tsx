import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, useColorScheme, View } from 'react-native';
import {
  Map,
  Camera,
  GeoJSONSource,
  Layer,
  Marker,
  type CameraRef,
  type LngLat,
  type LngLatBounds,
} from '@maplibre/maplibre-react-native';
import type { Itinerary, Coordinate, JourneyLeg } from '../types/v2';
import type { Stations } from '../api/client';
import { useColors } from '../theme/tokens';
import { Label } from './Controls';

type Props = {
  origin?: Coordinate;
  destination?: Coordinate;
  itinerary?: Itinerary;
  stations?: Stations;
  top: number;
  bottom: number;
};
const xy = (p: Coordinate): LngLat => [p.lng, p.lat];
export function corridor(l: JourneyLeg) {
  if (l.mode === 'metro') return 'Metro';
  return l.line;
}
function plot({ origin, destination, itinerary, stations }: Props) {
  const all: LngLat[] = [];
  const changes: LngLat[] = [];
  const lines = (itinerary?.legs ?? []).map((l, i) => {
    const coordinates: LngLat[] =
      l.geometry?.coordinates.map(([x, y]) => [x, y]) ??
      (l.stops ?? []).flatMap((id) => (stations?.[id] ? [xy(stations[id].coordinates)] : []));
    if (l.change && coordinates.length) changes.push(coordinates[0]);
    for (const p of coordinates) all.push(p);
    return { id: 'leg' + i, line: corridor(l), coordinates };
  });
  if (origin) all.push(xy(origin));
  if (destination) all.push(xy(destination));
  const bounds: LngLatBounds = [180, 90, -180, -90];
  for (const [x, y] of all) {
    bounds[0] = Math.min(x - 0.001, bounds[0]);
    bounds[1] = Math.min(y - 0.001, bounds[1]);
    bounds[2] = Math.max(x + 0.001, bounds[2]);
    bounds[3] = Math.max(y + 0.001, bounds[3]);
  }
  return { lines, changes, bounds: all.length ? bounds : null };
}
export default function MapCanvas({ origin, destination, itinerary, stations, top, bottom }: Props) {
  const camera = useRef<CameraRef>(null);
  const [ready, setReady] = useState(false);
  const c = useColors();
  const dark = useColorScheme() === 'dark';
  const style =
    process.env.EXPO_PUBLIC_MAP_STYLE_URL ||
    'https://tiles.openfreemap.org/styles/' + (dark ? 'dark' : 'positron');
  const { lines, changes, bounds } = useMemo(
    () => plot({ origin, destination, itinerary, stations, top, bottom }),
    [origin, destination, itinerary, stations, top, bottom],
  );
  useEffect(() => {
    if (ready && bounds)
      camera.current?.fitBounds(bounds, {
        padding: { top, bottom, left: 32, right: 32 },
        duration: 480,
      });
  }, [bounds, ready, top, bottom]);
  return (
    <Map
      style={StyleSheet.absoluteFill}
      mapStyle={style}
      attributionPosition={{ bottom: bottom + 4, right: 8 }}
      logoPosition={{ bottom: bottom + 4, left: 8 }}
      dragPan
      onDidFinishLoadingStyle={() => setReady(true)}
    >
      <Camera ref={camera} initialViewState={{ center: [72.97, 19.1], zoom: 10 }} />
      {lines
        .filter((l) => l.coordinates.length > 1)
        .map(({ id, line, coordinates }) => (
          <GeoJSONSource key={id} id={id} data={{ type: 'LineString', coordinates }}>
            <Layer
              id={id + 'stroke'}
              type="line"
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{
                'line-color': c.lines[line as keyof typeof c.lines] ?? c.ink,
                'line-width': line ? 5 : 3,
                ...(!line ? { 'line-dasharray': [2, 2] } : {}),
              }}
            />
          </GeoJSONSource>
        ))}
      <GeoJSONSource id="changes" data={{ type: 'MultiPoint', coordinates: changes }}>
        <Layer
          id="interchanges"
          type="circle"
          paint={{
            'circle-radius': 6,
            'circle-color': c.paper,
            'circle-stroke-width': 3,
            'circle-stroke-color': c.ink,
          }}
        />
      </GeoJSONSource>
      {[origin, destination].map((p, i) =>
        p ? (
          <Marker key={i} lngLat={xy(p)}>
            <View
              style={{
                backgroundColor: c.ink,
                borderColor: c.paper,
                borderWidth: 2,
                borderRadius: 18,
                width: 32,
                height: 32,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Label kind="strong" style={{ color: c.paper }}>
                {i ? 'B' : 'A'}
              </Label>
            </View>
          </Marker>
        ) : null,
      )}
    </Map>
  );
}
