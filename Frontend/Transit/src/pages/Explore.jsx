import { useState, useEffect, useCallback } from 'react';
import MapComponent from '../components/MapComponent';
import Sidebar from '../components/Sidebar';
import RouteResultsPanel from '../components/RouteResultsPanel';

const API_BASE = 'http://localhost:3000';

export default function Explore() {
  const [stations, setStations] = useState({});
  const [strategy, setStrategy] = useState('Fastest');
  const [preferWalking, setPreferWalking] = useState(true);
  const [origin, setOrigin] = useState(null);
  const [originName, setOriginName] = useState('');
  const [destination, setDestination] = useState(null);
  const [destinationName, setDestinationName] = useState('');
  const [routeResult, setRouteResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [flyTarget, setFlyTarget] = useState(null);
  const [pinMode, setPinMode] = useState(null); // 'origin' | 'destination' | null

  // Width/height states for resizable panels
  const [sidebarWidth, setSidebarWidth] = useState(420);
  const [panelWidth, setPanelWidth] = useState(380);
  const [panelHeight, setPanelHeight] = useState(450);
  const [stationClickCount, setStationClickCount] = useState(0);

  // Fetch stations on mount
  useEffect(() => {
    fetch(`${API_BASE}/api/stations`)
      .then((res) => res.json())
      .then(setStations)
      .catch((err) => console.error('Failed to load stations:', err));
  }, []);

  // Helper for reverse geocoding when dropping a pin
  const fetchPlaceName = async (lat, lng) => {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
        { headers: { 'User-Agent': 'TranzMetMMR-Transit-Planner-Application' } }
      );
      const data = await res.json();
      if (data && data.display_name) {
        return data.display_name.split(',').slice(0, 3).join(', ');
      }
    } catch (e) {
      console.error('Reverse geocoding failed:', e);
    }
    return `Pin at ${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  };

  // Handle map click for pin dropping (outside station nodes)
  const handleMapClick = useCallback(async (coords) => {
    // Reset the station clicking sequence when clicking outside a station
    setStationClickCount(0);

    if (pinMode === 'origin') {
      setOrigin(coords);
      setOriginName('Locating origin...');
      setPinMode('destination');
      const name = await fetchPlaceName(coords.lat, coords.lng);
      setOriginName(name);
    } else if (pinMode === 'destination') {
      setDestination(coords);
      setDestinationName('Locating destination...');
      setPinMode(null);
      const name = await fetchPlaceName(coords.lat, coords.lng);
      setDestinationName(name);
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

  // Click on a station marker: alternates setting Origin and Destination, loops until clicked outside
  const handleStationClick = useCallback((st) => {
    if (stationClickCount % 2 === 0) {
      setOrigin({ lat: st.coordinates.lat, lng: st.coordinates.lng });
      setOriginName(`${st.name} Station`);
    } else {
      setDestination({ lat: st.coordinates.lat, lng: st.coordinates.lng });
      setDestinationName(`${st.name} Station`);
    }
    setStationClickCount(prev => prev + 1);
  }, [stationClickCount]);

  // Sidebar drag resize handler (resizes from left edge of sidebar)
  const handleSidebarResize = useCallback((e) => {
    e.preventDefault();
    const handleMouseMove = (moveEvent) => {
      const newWidth = window.innerWidth - moveEvent.clientX;
      if (newWidth > 300 && newWidth < 800) {
        setSidebarWidth(newWidth);
      }
    };
    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  }, []);

  // Floating results panel drag resize handler (resizes from right edge of panel)
  const handlePanelResize = useCallback((e) => {
    e.preventDefault();
    const handleMouseMove = (moveEvent) => {
      const newWidth = moveEvent.clientX - 24; // starts at left: 24px
      if (newWidth > 300 && newWidth < 800) {
        setPanelWidth(newWidth);
      }
    };
    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  }, []);

  // Floating results panel drag resize handler (resizes from top edge of panel)
  const handlePanelResizeTop = useCallback((e) => {
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = panelHeight;

    const handleMouseMove = (moveEvent) => {
      // Dragging UP (smaller Y) increases height
      const newHeight = startHeight + (startY - moveEvent.clientY);
      if (newHeight > 180 && newHeight < window.innerHeight - 100) {
        setPanelHeight(newHeight);
      }
    };
    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  }, [panelHeight]);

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
          onStationClick={handleStationClick}
        />
        
        {/* Floating results panel overlaid on the bottom-left of the map */}
        <RouteResultsPanel
          routeResult={routeResult}
          loading={loading}
          onLegClick={handleLegClick}
          stations={stations}
          origin={origin}
          width={panelWidth}
          height={panelHeight}
          onResizeStart={handlePanelResize}
          onResizeStartTop={handlePanelResizeTop}
        />
      </div>
      <Sidebar
        strategy={strategy}
        setStrategy={setStrategy}
        preferWalking={preferWalking}
        setPreferWalking={setPreferWalking}
        origin={origin}
        setOrigin={setOrigin}
        originName={originName}
        setOriginName={setOriginName}
        destination={destination}
        setDestination={setDestination}
        destinationName={destinationName}
        setDestinationName={setDestinationName}
        loading={loading}
        onComputeRoute={handleComputeRoute}
        pinMode={pinMode}
        setPinMode={setPinMode}
        width={sidebarWidth}
        onResizeStart={handleSidebarResize}
      />
    </div>
  );
}
