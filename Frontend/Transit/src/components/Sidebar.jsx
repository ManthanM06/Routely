import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Navigation, Search, Crosshair } from 'lucide-react';
import StrategySelector from './StrategySelector';

export default function Sidebar({
  strategy, setStrategy,
  preferWalking, setPreferWalking,
  origin, setOrigin,
  originName, setOriginName,
  destination, setDestination,
  destinationName, setDestinationName,
  loading,
  onComputeRoute,
  pinMode, setPinMode,
  width,
  onResizeStart,
}) {
  const [originLat, setOriginLat] = useState('');
  const [originLng, setOriginLng] = useState('');
  const [destLat, setDestLat] = useState('');
  const [destLng, setDestLng] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchTarget, setSearchTarget] = useState(null); // 'origin' or 'destination'
  const searchTimeout = useRef(null);

  // Sync coordinate inputs when pins are dropped on map
  useEffect(() => {
    if (origin) {
      setOriginLat(origin.lat.toFixed(6));
      setOriginLng(origin.lng.toFixed(6));
    }
  }, [origin]);

  useEffect(() => {
    if (destination) {
      setDestLat(destination.lat.toFixed(6));
      setDestLng(destination.lng.toFixed(6));
    }
  }, [destination]);

  // ── Esri ArcGIS / Nominatim Place Search ──
  const handleSearchInput = (value, target) => {
    setSearchQuery(value);
    setSearchTarget(target);
    if (searchTimeout.current) clearTimeout(searchTimeout.current);

    if (value.length < 3) {
      setSearchResults([]);
      return;
    }

    searchTimeout.current = setTimeout(async () => {
      let results = [];
      const parts = value.split(',').map(p => p.trim()).filter(Boolean);
      let attempt = 0;

      try {
        // Try Esri ArcGIS World Geocoding suggest API with segment splitting fallbacks
        while (results.length === 0 && attempt < parts.length && attempt < 3) {
          const queryToSearch = parts.slice(attempt).join(', ');
          const res = await fetch(
            `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/suggest?text=${encodeURIComponent(queryToSearch)}&location=73.0,19.1&distance=50000&f=json`
          );
          const data = await res.json();
          if (data.suggestions && data.suggestions.length > 0) {
            results = data.suggestions.map(s => ({
              name: s.text,
              magicKey: s.magicKey,
              provider: 'arcgis'
            }));
          }
          attempt++;
        }
      } catch (err) {
        console.error('ArcGIS search failed, falling back to OSM:', err);
      }

      // If ArcGIS returned nothing, try our segment-splitting OSM Nominatim geocoder fallback
      if (results.length === 0) {
        let osmData = [];
        const parts = value.split(',').map(p => p.trim()).filter(Boolean);
        let attempt = 0;

        while (osmData.length === 0 && attempt < parts.length && attempt < 3) {
          const queryToSearch = parts.slice(attempt).join(', ');
          try {
            const res = await fetch(
              `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(queryToSearch)}&limit=10&viewbox=72.3,18.3,73.8,19.9&bounded=0&countrycodes=in`,
              { headers: { 'User-Agent': 'TranzMetMMR-Transit-Planner-Application' } }
            );
            osmData = await res.json();
          } catch (e) {
            console.error('OSM fallback query failed:', e);
            break;
          }
          attempt++;
        }

        if (osmData && osmData.length > 0) {
          results = osmData.map(r => ({
            name: r.display_name.split(',').slice(0, 4).join(', '),
            lat: parseFloat(r.lat),
            lng: parseFloat(r.lon),
            provider: 'nominatim'
          }));
        }
      }

      setSearchResults(results);
    }, 400);
  };

  const selectSearchResult = async (result) => {
    if (result.provider === 'arcgis') {
      try {
        // Resolve coordinates using magicKey
        const res = await fetch(
          `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?SingleLine=${encodeURIComponent(result.name)}&magicKey=${result.magicKey}&f=json`
        );
        const data = await res.json();
        if (data.candidates && data.candidates.length > 0) {
          const candidate = data.candidates[0];
          const coords = { lat: candidate.location.y, lng: candidate.location.x };
          const shortName = result.name.split(',').slice(0, 3).join(', ');

          if (searchTarget === 'origin') {
            setOrigin(coords);
            setOriginName(shortName);
          } else {
            setDestination(coords);
            setDestinationName(shortName);
          }
        }
      } catch (err) {
        console.error('ArcGIS address resolution failed:', err);
      }
    } else {
      // Nominatim selection
      if (searchTarget === 'origin') {
        setOrigin({ lat: result.lat, lng: result.lng });
        setOriginName(result.name);
      } else {
        setDestination({ lat: result.lat, lng: result.lng });
        setDestinationName(result.name);
      }
    }

    setSearchQuery('');
    setSearchResults([]);
    setSearchTarget(null);
  };

  const handleCompute = () => {
    const oLat = parseFloat(originLat);
    const oLng = parseFloat(originLng);
    const dLat = parseFloat(destLat);
    const dLng = parseFloat(destLng);

    if (isNaN(oLat) || isNaN(oLng) || isNaN(dLat) || isNaN(dLng)) return;

    setOrigin({ lat: oLat, lng: oLng });
    setDestination({ lat: dLat, lng: dLng });
    onComputeRoute({ lat: oLat, lng: oLng }, { lat: dLat, lng: dLng });
  };

  return (
    <div className="sidebar" style={{ width }}>
      {/* Resizable handle on the left edge */}
      <div className="resize-handle left" onMouseDown={onResizeStart} />

      {/* Header / Input Section */}
      <div className="sidebar-header">
        <h2>Route Planner</h2>

        {/* Origin */}
        <div className="input-group">
          <label>Origin</label>
          <div className="search-input-wrap">
            <input
              className="coord-input search-input"
              type="text"
              placeholder="Search a place..."
              value={searchTarget === 'origin' ? searchQuery : (originName || (origin ? `${origin.lat.toFixed(4)}, ${origin.lng.toFixed(4)}` : ''))}
              onFocus={() => { setSearchTarget('origin'); setSearchQuery(''); }}
              onChange={(e) => handleSearchInput(e.target.value, 'origin')}
            />
            <button
              className={`pin-drop-btn ${pinMode === 'origin' ? 'active' : ''}`}
              onClick={() => setPinMode(pinMode === 'origin' ? null : 'origin')}
              title="Drop pin on map"
            >
              <Crosshair size={14} />
            </button>
          </div>
          {/* Search dropdown appears directly below origin input */}
          <AnimatePresence>
            {searchTarget === 'origin' && searchResults.length > 0 && (
              <motion.div
                className="search-results"
                initial={{ opacity: 0, scaleY: 0.95 }}
                animate={{ opacity: 1, scaleY: 1 }}
                exit={{ opacity: 0, scaleY: 0.95 }}
                style={{ transformOrigin: 'top' }}
              >
                {searchResults.map((r, i) => (
                  <div key={i} className="search-result-item" onClick={() => selectSearchResult(r)}>
                    <Search size={12} />
                    <span>{r.name}</span>
                  </div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
          <div className="coord-input-row">
            <input className="coord-input" type="text" placeholder="Lat" value={originLat} onChange={(e) => setOriginLat(e.target.value)} />
            <input className="coord-input" type="text" placeholder="Lng" value={originLng} onChange={(e) => setOriginLng(e.target.value)} />
          </div>
        </div>

        {/* Destination */}
        <div className="input-group">
          <label>Destination</label>
          <div className="search-input-wrap">
            <input
              className="coord-input search-input"
              type="text"
              placeholder="Search a place..."
              value={searchTarget === 'destination' ? searchQuery : (destinationName || (destination ? `${destination.lat.toFixed(4)}, ${destination.lng.toFixed(4)}` : ''))}
              onFocus={() => { setSearchTarget('destination'); setSearchQuery(''); }}
              onChange={(e) => handleSearchInput(e.target.value, 'destination')}
            />
            <button
              className={`pin-drop-btn ${pinMode === 'destination' ? 'active' : ''}`}
              onClick={() => setPinMode(pinMode === 'destination' ? null : 'destination')}
              title="Drop pin on map"
            >
              <Crosshair size={14} />
            </button>
          </div>
          {/* Search dropdown appears directly below destination input */}
          <AnimatePresence>
            {searchTarget === 'destination' && searchResults.length > 0 && (
              <motion.div
                className="search-results"
                initial={{ opacity: 0, scaleY: 0.95 }}
                animate={{ opacity: 1, scaleY: 1 }}
                exit={{ opacity: 0, scaleY: 0.95 }}
                style={{ transformOrigin: 'top' }}
              >
                {searchResults.map((r, i) => (
                  <div key={i} className="search-result-item" onClick={() => selectSearchResult(r)}>
                    <Search size={12} />
                    <span>{r.name}</span>
                  </div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
          <div className="coord-input-row">
            <input className="coord-input" type="text" placeholder="Lat" value={destLat} onChange={(e) => setDestLat(e.target.value)} />
            <input className="coord-input" type="text" placeholder="Lng" value={destLng} onChange={(e) => setDestLng(e.target.value)} />
          </div>
        </div>

        {/* Strategy Selector */}
        <StrategySelector selected={strategy} onChange={setStrategy} />

        {/* Walk Toggle */}
        <div className="walk-toggle">
          <span className="walk-toggle-label">Prefer Walking</span>
          <button
            className={`toggle-switch ${preferWalking ? 'active' : ''}`}
            onClick={() => setPreferWalking(!preferWalking)}
            aria-label="Toggle walking preference"
          >
            <span className="toggle-knob" />
          </button>
        </div>

        {/* Pin Mode Indicator */}
        {pinMode && (
          <motion.div
            className="pin-mode-indicator"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
          >
            <Crosshair size={13} />
            Click anywhere on the map to set {pinMode}
          </motion.div>
        )}

        {/* Compute Button */}
        <button
          className={`route-btn ${loading ? 'loading' : ''}`}
          onClick={handleCompute}
          disabled={loading || !originLat || !originLng || !destLat || !destLng}
        >
          {loading ? (
            <>
              <div className="spinner" />
              Computing...
            </>
          ) : (
            <>
              <Navigation size={15} />
              Find Route
            </>
          )}
        </button>
      </div>
    </div>
  );
}
