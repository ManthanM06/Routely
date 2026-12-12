import { useState, useEffect, useCallback, useRef } from 'react';
import { journey } from './journey';
import MapComponent from '../components/MapComponent';
import Sidebar from '../components/Sidebar';
import RouteResultsPanel from '../components/RouteResultsPanel';

const API_BASE = 'http://localhost:3000';

export default function Explore() {
  const [stations, setStations] = useState({});
  const [corridors, setCorridors] = useState([]);
  const [routeError, setRouteError] = useState('');
  const [options,setOptions]=useState({time:'08:30',persona:'daily_commuter',monsoon:false,sundayBlock:false,pass:'',order:'generalizedCost'});
  const [selected,setSelected]=useState(0);
  const [origin, setOrigin] = useState(null);
  const [originName, setOriginName] = useState('');
  const [destination, setDestination] = useState(null);
  const [destinationName, setDestinationName] = useState('');
  const [results, setRouteResult] = useState(null);
  const routeResult=results?.cards[selected];
  const [loading, setLoading] = useState(false);
  const [flyTarget, setFlyTarget] = useState(null);
  const [pinMode, setPinMode] = useState(null); // 'origin' | 'destination' | null

  const request = useRef(null);
  const clearJourney = useCallback(() => {
    request.current?.abort();
    setLoading(false);
    setRouteError('');
    setRouteResult(null);
  }, []);

  // Width/height states for resizable panels
  const [sidebarWidth, setSidebarWidth] = useState(420);
  const [panelWidth, setPanelWidth] = useState(380);
  const [panelHeight, setPanelHeight] = useState(450);
  const [stationClickCount, setStationClickCount] = useState(0);

  // Fetch stations on mount
  useEffect(() => {
    fetch(`${API_BASE}/api/corridors`)
      .then(res => res.ok ? res.json() : [])
      .then(setCorridors)
      .catch(() => setCorridors([]));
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
    clearJourney();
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
  }, [pinMode, clearJourney]);

  // Compute route
  const handleComputeRoute = useCallback(async (o, d) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setRouteError('');
    setLoading(true);
    setRouteResult(null);

    try {
      const [hour,minute]=options.time.split(':').map(Number);
      const departureTime=(hour===0 && minute<=30 ? 86400 : 0)+hour*3600+minute*60;
      const response = await fetch(`${API_BASE}/api/v2/plan`, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: o,
          destination: d,
          departureTime,persona:options.persona,monsoon:options.monsoon,sundayBlock:options.sundayBlock,
          monthlyPass:options.pass===''?undefined:Number(options.pass),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setRouteError(response.status === 422 ? data.error : 'Could not plan this journey. Check both locations and try again.');
        return;
      }
      if (controller.signal.aborted) return;
      if (!data.itineraries?.length) {
        setRouteError('No connected journey found. Check that both pins are within the local road network.');
        return;
      }
      const cards=data.itineraries.map(i=>journey(i,stations,departureTime))
        .sort((a,b)=>a[options.order]-b[options.order]);
      setSelected(0);
      setRouteResult({cards,pricing:data.pricing,model:data.timetable,basis:data.pricingDistanceBasis});
    } catch {
      if (controller.signal.aborted) return;
      setRouteError('Cannot reach the route planner. Check the backend on port 3000 and try again.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [options, stations]);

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
    clearJourney();
    setPinMode(null);
    if (stationClickCount % 2 === 0) {
      setOrigin({ lat: st.coordinates.lat, lng: st.coordinates.lng });
      setOriginName(`${st.name} Station`);
    } else {
      setDestination({ lat: st.coordinates.lat, lng: st.coordinates.lng });
      setDestinationName(`${st.name} Station`);
    }
    setStationClickCount(prev => prev + 1);
  }, [stationClickCount, clearJourney]);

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
          corridors={corridors}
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
        {routeError && <div role="alert" className="floating-results-panel glass-panel no-route">{routeError}</div>}
        <RouteResultsPanel
          key={loading ? 'loading' : 'result'}
          routeResult={routeResult}
          results={results} selected={selected} onSelect={setSelected}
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
        stations={stations}
        options={options}
        update={(key,value)=>{clearJourney();setOptions({...options,[key]:value});}}
        onEdit={clearJourney}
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
