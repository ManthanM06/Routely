import { useState, useEffect, useCallback } from 'react';
import MapComponent from '../components/MapComponent';
import Sidebar from '../components/Sidebar';

const API_BASE = 'http://localhost:3000';

export default function Explore() {
  const [stations, setStations] = useState({});
  const [strategy, setStrategy] = useState('Fastest');
  const [preferWalking, setPreferWalking] = useState(true);
  const [origin, setOrigin] = useState(null);
  const [destination, setDestination] = useState(null);
  const [routeResult, setRouteResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [flyTarget, setFlyTarget] = useState(null);
  const [pinMode, setPinMode] = useState(null); // 'origin' | 'destination' | null

  // Fetch stations on mount
  useEffect(() => {
    fetch(`${API_BASE}/api/stations`)
      .then((res) => res.json())
      .then(setStations)
      .catch((err) => console.error('Failed to load stations:', err));
  }, []);

  // Handle map click for pin dropping
  const handleMapClick = useCallback((coords) => {
    if (pinMode === 'origin') {
      setOrigin(coords);
      setPinMode('destination'); // Auto-switch to destination after placing origin
    } else if (pinMode === 'destination') {
      setDestination(coords);
      setPinMode(null); // Done placing pins
    }
  }, [pinMode]);

  // Compute route
  const handleComputeRoute = useCallback(async (o, d) => {
    setLoading(true);
    setRouteResult(null);

    try {
      const response = await fetch(`${API_BASE}/api/route`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: o,
          destination: d,
          strategy,
          preferWalking,
        }),
      });

      const data = await response.json();
      setRouteResult(data);

      // Pan map to show route midpoint
      const midLat = (o.lat + d.lat) / 2;
      const midLng = (o.lng + d.lng) / 2;
      setFlyTarget([midLat, midLng]);
    } catch (err) {
      console.error('Route computation failed:', err);
    } finally {
      setLoading(false);
    }
  }, [strategy, preferWalking]);

  // Handle leg click => fly map to that leg's first stop
  const handleLegClick = useCallback((leg) => {
    if (leg.stops && leg.stops.length > 0) {
      const firstStop = leg.stops[0];
      const code = typeof firstStop === 'string' ? firstStop : firstStop.id;
      const st = stations[code];
      if (st) {
        setFlyTarget([st.coordinates.lat, st.coordinates.lng]);
        return;
      }
    }
    if (leg.type === 'street' && origin) {
      setFlyTarget([origin.lat, origin.lng]);
    }
  }, [stations, origin]);

  return (
    <div className="explore-page">
      <div className="explore-map-container">
        <MapComponent
          stations={stations}
          routeResult={routeResult}
          flyTarget={flyTarget}
          origin={origin}
          destination={destination}
          pinMode={pinMode}
          onMapClick={handleMapClick}
        />
      </div>
      <Sidebar
        strategy={strategy}
        setStrategy={setStrategy}
        preferWalking={preferWalking}
        setPreferWalking={setPreferWalking}
        origin={origin}
        setOrigin={setOrigin}
        destination={destination}
        setDestination={setDestination}
        routeResult={routeResult}
        loading={loading}
        onComputeRoute={handleComputeRoute}
        onLegClick={handleLegClick}
        pinMode={pinMode}
        setPinMode={setPinMode}
      />
    </div>
  );
}
