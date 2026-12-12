import { useMemo, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Polyline, Tooltip, useMap, useMapEvents, LayersControl } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// ── Constants ──
const MMR_CENTER = [19.0760, 72.8777];
const DEFAULT_ZOOM = 11;

const LINE_COLORS = {
  Central: '#c0392b',
  Western: '#6c3483',
  Harbour: '#27ae60',
  'Trans-Harbour': '#b7950b',
};

// ── Perpendicular Offset Bezier Curve Generator for Rail Tracks ──
function generateCurvedPoints(p1, p2, lineName) {
  const [lat1, lng1] = p1;
  const [lat2, lng2] = p2;

  const latMid = (lat1 + lat2) / 2;
  const lngMid = (lng1 + lng2) / 2;

  const dLat = lat2 - lat1;
  const dLng = lng2 - lng1;

  // Set curving directions to separate lines nicely
  let curveDir;
  if (lineName === 'Central') curveDir = 0.55;
  else if (lineName === 'Western') curveDir = -0.55;
  else if (lineName === 'Harbour') curveDir = 0.35;
  else if (lineName === 'Trans-Harbour') curveDir = -0.35;
  else curveDir = 0.2;

  // Calculate control point offset perpendicular to the segment direction
  const intensity = 0.085;
  const latCtrl = latMid + intensity * curveDir * (-dLng);
  const lngCtrl = lngMid + intensity * curveDir * (dLat);

  // Interpolate points along the quadratic Bezier curve
  const points = [];
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const lat = (1 - t) * (1 - t) * lat1 + 2 * (1 - t) * t * latCtrl + t * t * lat2;
    const lng = (1 - t) * (1 - t) * lng1 + 2 * (1 - t) * t * lngCtrl + t * t * lng2;
    points.push([lat, lng]);
  }
  return points;
}

// ── Multiple tile layers for user choice ──
const TILE_LAYERS = {
  dark: {
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    attr: '&copy; <a href="https://carto.com/">CARTO</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    name: 'Dark Mode (Premium)',
  },
  googleRoad: {
    url: 'https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
    attr: '&copy; Google Maps',
    name: 'Google Maps (Roads & POIs)',
  },
  googleSatellite: {
    url: 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',
    attr: '&copy; Google Maps',
    name: 'Google Maps (Satellite/Hybrid)',
  },
  detailed: {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attr: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    name: 'Detailed OpenStreetMap',
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attr: '&copy; Esri, Maxar, Earthstar Geographics',
    name: 'Esri Satellite',
  },
};

// ── Custom Station DivIcon factory ──
function createStationIcon() {
  return L.divIcon({
    className: '',
    html: '<div class="station-marker"></div>',
    iconSize: [10, 10],
    iconAnchor: [5, 5],
  });
}

// ── Pin icons for origin/destination ──
function createPinIcon(color) {
  return L.divIcon({
    className: '',
    html: `<div style="
      width: 14px; height: 14px; border-radius: 50%;
      background: ${color}; border: 2px solid #fff;
      box-shadow: 0 0 12px ${color}80;
    "></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });
}

// ── Route mode icon SVGs (shown on hover) ──
const MODE_ICONS = {
  rail: `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11V4a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7"/><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/><path d="M4 11h16"/><path d="M4 15h16"/><circle cx="8.5" cy="18.5" r=".5"/><circle cx="15.5" cy="18.5" r=".5"/></svg>`,
  walk: `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="1"/><path d="m9 20 3-6 3 6"/><path d="m6 8 6 2 6-2"/><path d="M12 10v4"/></svg>`,
  auto: `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/></svg>`,
  cab: `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#e040fb" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/></svg>`,
};

function createModeIcon(mode, color) {
  const svgHtml = MODE_ICONS[mode] || MODE_ICONS.auto;
  return L.divIcon({
    className: '',
    html: `<div class="route-mode-icon" style="background: ${color};">${svgHtml}</div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
}

const originIcon = createPinIcon('#00d4ff');
const destIcon = createPinIcon('#e040fb');
const stationIcon = createStationIcon();

// ── Sub-component: Fly to coordinates ──
function FlyToHandler({ center, zoom }) {
  const map = useMap();
  if (center) {
    map.flyTo(center, zoom || 13, { duration: 1.2 });
  }
  return null;
}

// ── Sub-component: Fit bounds to include route elements ──
function RouteBoundsHandler({ origin, destination, routeResult, stations }) {
  const map = useMap();
  useEffect(() => {
    if (origin && destination) {
      const bounds = L.latLngBounds([
        [origin.lat, origin.lng],
        [destination.lat, destination.lng],
      ]);
      
      for (const leg of routeResult?.legs || []) {
        for (const [lng,lat] of leg.geometry?.coordinates || []) bounds.extend([lat,lng]);
        for (const stop of leg.stops || []) {
          const point=stations[stop.id]?.coordinates;
          if (point) bounds.extend([point.lat,point.lng]);
        }
      }
      map.fitBounds(bounds, {
        padding: [60, 60],
        maxZoom: 13,
        animate: true,
        duration: 1.2,
      });
    } else if (origin) {
      map.setView([origin.lat, origin.lng], 13, { animate: true });
    } else if (destination) {
      map.setView([destination.lat, destination.lng], 13, { animate: true });
    }
  }, [origin, destination, routeResult, stations, map]);
  return null;
}

// ── Sub-component: Map click handler for dropping pins ──
function MapClickHandler({ pinMode, onMapClick }) {
  useMapEvents({
    click(e) {
      if (pinMode && onMapClick) {
        onMapClick({ lat: e.latlng.lat, lng: e.latlng.lng });
      }
    },
  });
  return null;
}

// ── Build rail lines from stations JSON ──
// ── Route Leg Polyline with midpoint mode icon ──
function RouteLegPolyline({ positions, color, weight, opacity, dashArray, className, modeKey, label }) {
  // Compute midpoint of the polyline for the icon
  const midpoint = useMemo(() => {
    if (positions.length < 2) return positions[0] || [0, 0];
    const midIdx = Math.floor(positions.length / 2);
    return positions[midIdx];
  }, [positions]);

  const modeIcon = useMemo(() => createModeIcon(modeKey, color), [modeKey, color]);

  return (
    <>
      <Polyline
        positions={positions}
        pathOptions={{ color, weight, opacity, dashArray, lineCap: 'round', className }}
      >
        {label && <Tooltip sticky className="station-tooltip">{label}</Tooltip>}
      </Polyline>
      {midpoint && (
        <Marker position={midpoint} icon={modeIcon}>
          {label && <Tooltip className="station-tooltip" direction="top" offset={[0, -10]}>{label}</Tooltip>}
        </Marker>
      )}
    </>
  );
}

// ── Route polylines (rail + street) ──
function RoutePolylines({ routeResult, stations, origin, destination }) {
  if (!routeResult || !routeResult.legs) return null;

  return routeResult.legs.map((leg, i) => {
    // RAIL legs
    if (leg.type === 'rail' && leg.stops && leg.stops.length > 1) {
      const positions = leg.stops
        .map((stop) => {
          const code = typeof stop === 'string' ? stop : stop.id;
          const st = stations[code];
          return st ? [st.coordinates.lat, st.coordinates.lng] : null;
        })
        .filter(Boolean);

      if (positions.length < 2) return null;

      // Draw curved railway segments along the stops chain
      const curvedPositions = [];
      for (let s = 0; s < positions.length - 1; s++) {
        const p1 = positions[s];
        const p2 = positions[s + 1];
        const segmentPoints = generateCurvedPoints(p1, p2, leg.line);
        if (s > 0) segmentPoints.shift();
        curvedPositions.push(...segmentPoints);
      }

      const color = LINE_COLORS[leg.line] || '#366771';
      const label = `🚆 ${leg.train_name || 'Local Train'} · ${leg.duration_mins?.toFixed(0)} min`;

      return (
        <RouteLegPolyline
          key={`route-rail-${i}`}
          positions={curvedPositions}
          color={color}
          weight={5}
          opacity={1}
          dashArray="12 6"
          className="pulsing-path"
          modeKey="rail"
          label={label}
        />
      );
    }

    // STREET legs (walk, auto, cab)
    if (leg.type === 'street' && leg.distance_km > 0.01) {
      let startPos = null;
      let endPos = null;

      if (i === 0 && origin) {
        startPos = [origin.lat, origin.lng];
        const nextRailLeg = routeResult.legs[i + 1];
        if (nextRailLeg && nextRailLeg.stops && nextRailLeg.stops.length > 0) {
          const code = typeof nextRailLeg.stops[0] === 'string' ? nextRailLeg.stops[0] : nextRailLeg.stops[0].id;
          const st = stations[code];
          if (st) endPos = [st.coordinates.lat, st.coordinates.lng];
        }
      } else if (i === routeResult.legs.length - 1 && destination) {
        endPos = [destination.lat, destination.lng];
        const prevRailLeg = routeResult.legs[i - 1];
        if (prevRailLeg && prevRailLeg.stops && prevRailLeg.stops.length > 0) {
          const lastStop = prevRailLeg.stops[prevRailLeg.stops.length - 1];
          const code = typeof lastStop === 'string' ? lastStop : lastStop.id;
          const st = stations[code];
          if (st) startPos = [st.coordinates.lat, st.coordinates.lng];
        }
      }

      if (!startPos && origin) startPos = [origin.lat, origin.lng];
      if (!endPos && destination) endPos = [destination.lat, destination.lng];

      if (!startPos || !endPos) return null;

      const isWalk = leg.mode === 'walk';
      const isAuto = leg.mode === 'auto' || leg.mode === 'auto-sharing';
      const color = isWalk ? '#00d4ff' : isAuto ? '#ff9100' : '#e040fb';
      const modeKey = isWalk ? 'walk' : leg.mode === 'cab' ? 'cab' : 'auto';
      const modeLabel = isWalk ? '🚶 Walk' : isAuto ? '🛺 Auto' : '🚕 Cab';
      const label = `${modeLabel} · ${leg.distance_km?.toFixed(2)} km · ${leg.duration_mins?.toFixed(0)} min`;

      return (
        <RouteLegPolyline
          key={`route-street-${i}`}
          positions={leg.geometry?.coordinates?.length > 1
            ? leg.geometry.coordinates.map(([lng, lat]) => [lat, lng])
            : [startPos, endPos]}
          color={color}
          weight={isWalk ? 3 : 4}
          opacity={0.85}
          dashArray={isWalk ? '6 8' : '8 4'}
          className=""
          modeKey={modeKey}
          label={label}
        />
      );
    }

    return null;
  });
}

// ── Main MapComponent ──
export default function MapComponent({ corridors, stations, routeResult, flyTarget, origin, destination, pinMode, onMapClick, onStationClick }) {
  const stationList = useMemo(() => {
    if (!stations) return [];
    return Object.entries(stations);
  }, [stations]);

  const containerStyle = useMemo(() => ({
    width: '100%',
    height: '100%',
    cursor: pinMode ? 'crosshair' : '',
  }), [pinMode]);

  return (
    <MapContainer
      center={MMR_CENTER}
      zoom={DEFAULT_ZOOM}
      zoomControl={true}
      style={containerStyle}
    >
      {/* Multiple tile layers via LayersControl */}
      <LayersControl position="topright">
        <LayersControl.BaseLayer checked name={TILE_LAYERS.dark.name}>
          <TileLayer url={TILE_LAYERS.dark.url} attribution={TILE_LAYERS.dark.attr} maxZoom={20} />
        </LayersControl.BaseLayer>
        <LayersControl.BaseLayer name={TILE_LAYERS.googleRoad.name}>
          <TileLayer url={TILE_LAYERS.googleRoad.url} attribution={TILE_LAYERS.googleRoad.attr} maxZoom={20} />
        </LayersControl.BaseLayer>
        <LayersControl.BaseLayer name={TILE_LAYERS.googleSatellite.name}>
          <TileLayer url={TILE_LAYERS.googleSatellite.url} attribution={TILE_LAYERS.googleSatellite.attr} maxZoom={20} />
        </LayersControl.BaseLayer>
        <LayersControl.BaseLayer name={TILE_LAYERS.detailed.name}>
          <TileLayer url={TILE_LAYERS.detailed.url} attribution={TILE_LAYERS.detailed.attr} maxZoom={19} />
        </LayersControl.BaseLayer>
        <LayersControl.BaseLayer name={TILE_LAYERS.satellite.name}>
          <TileLayer url={TILE_LAYERS.satellite.url} attribution={TILE_LAYERS.satellite.attr} maxZoom={18} />
        </LayersControl.BaseLayer>
      </LayersControl>

      {/* Fly handler */}
      {flyTarget && <FlyToHandler center={flyTarget} />}

      {/* Auto fit bounds handler */}
      <RouteBoundsHandler routeResult={routeResult} stations={stations} origin={origin} destination={destination} />

      {/* Map click handler for pin dropping */}
      <MapClickHandler pinMode={pinMode} onMapClick={onMapClick} />

      {/* Background rail polylines (faded, curved) */}
      {corridors.map(({line, stops}) => {
        const lineStations = stops.map(id => stations[id]).filter(Boolean);
        if (lineStations.length < 2) return null;
        const curvedPositions = [];
        for (let i = 0; i < lineStations.length - 1; i++) {
          const p1 = [lineStations[i].coordinates.lat, lineStations[i].coordinates.lng];
          const p2 = [lineStations[i + 1].coordinates.lat, lineStations[i + 1].coordinates.lng];
          const segmentPoints = generateCurvedPoints(p1, p2, line);
          if (i > 0) segmentPoints.shift();
          curvedPositions.push(...segmentPoints);
        }
        return (
          <Polyline
            key={`bg-${line}-${stops.join('-')}`}
            positions={curvedPositions}
            pathOptions={{
              color: LINE_COLORS[line] || '#555',
              weight: 3.5,
              opacity: 0.35,
            }}
          />
        );
      })}

      {/* Active route polylines (rail + street with hover icons) */}
      <RoutePolylines routeResult={routeResult} stations={stations} origin={origin} destination={destination} />

      {/* Station markers */}
      {stationList.map(([id, st]) => (
        <Marker
          key={id}
          position={[st.coordinates.lat, st.coordinates.lng]}
          title={st.name}
          icon={stationIcon}
          eventHandlers={{
            click: () => onStationClick && onStationClick(st)
          }}
        >
          <Tooltip className="station-tooltip" direction="top" offset={[0, -8]}>
            <div>{st.name}</div>
            {st.marathi && <div className="tooltip-marathi">{st.marathi}</div>}
          </Tooltip>
        </Marker>
      ))}

      {/* Origin pin */}
      {origin && (
        <Marker position={[origin.lat, origin.lng]} icon={originIcon}>
          <Tooltip direction="top" offset={[0, -10]} className="station-tooltip" permanent>
            Origin
          </Tooltip>
        </Marker>
      )}

      {/* Destination pin */}
      {destination && (
        <Marker position={[destination.lat, destination.lng]} icon={destIcon}>
          <Tooltip direction="top" offset={[0, -10]} className="station-tooltip" permanent>
            Destination
          </Tooltip>
        </Marker>
      )}
    </MapContainer>
  );
}
