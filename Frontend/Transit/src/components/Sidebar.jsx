import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Navigation, Clock, Footprints, Train, Car, MapPin, ChevronRight, Search, Crosshair } from 'lucide-react';
import StrategySelector from './StrategySelector';
import FareBreakdown from './FareBreakdown';

// ── Helpers ──
function getBadgeClass(leg) {
  if (leg.type === 'rail') return 'rail';
  if (leg.mode === 'walk') return 'walk';
  if (leg.mode === 'cab') return 'cab';
  return 'auto';
}

function getBadgeLabel(leg) {
  if (leg.type === 'rail') return 'Rail';
  if (leg.mode === 'walk') return 'Walk';
  if (leg.mode === 'auto-sharing') return 'Share-Auto';
  if (leg.mode === 'cab') return 'Cab';
  return 'Auto';
}

function getLegIcon(leg) {
  if (leg.type === 'rail') return <Train size={13} />;
  if (leg.mode === 'walk') return <Footprints size={13} />;
  return <Car size={13} />;
}

// Extract display name from a stop (handles both string and {id, name} object)
function getStopName(stop) {
  if (typeof stop === 'string') return stop;
  if (stop && stop.name) return stop.name;
  return String(stop);
}

// ── Animation variants ──
const legVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: (i) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.08, duration: 0.35, ease: [0.4, 0, 0.2, 1] },
  }),
};

export default function Sidebar({
  strategy, setStrategy,
  preferWalking, setPreferWalking,
  origin, setOrigin,
  destination, setDestination,
  routeResult,
  loading,
  onComputeRoute,
  onLegClick,
  pinMode, setPinMode,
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

  // ── Nominatim place search (debounced) ──
  const handleSearchInput = (value, target) => {
    setSearchQuery(value);
    setSearchTarget(target);
    if (searchTimeout.current) clearTimeout(searchTimeout.current);

    if (value.length < 3) {
      setSearchResults([]);
      return;
    }

    searchTimeout.current = setTimeout(async () => {
      try {
        // Search broadly within Maharashtra/MMR region with viewbox bias
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(value)}&limit=8&viewbox=72.6,18.8,73.5,19.6&bounded=0&countrycodes=in`
        );
        const data = await res.json();
        setSearchResults(data.map(r => ({
          name: r.display_name.split(',').slice(0, 4).join(', '),
          lat: parseFloat(r.lat),
          lng: parseFloat(r.lon),
        })));
      } catch {
        setSearchResults([]);
      }
    }, 400);
  };

  const selectSearchResult = (result) => {
    if (searchTarget === 'origin') {
      setOrigin({ lat: result.lat, lng: result.lng });
    } else {
      setDestination({ lat: result.lat, lng: result.lng });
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
    <div className="sidebar">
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
              value={searchTarget === 'origin' ? searchQuery : (origin ? `${origin.lat.toFixed(4)}, ${origin.lng.toFixed(4)}` : '')}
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
              value={searchTarget === 'destination' ? searchQuery : (destination ? `${destination.lat.toFixed(4)}, ${destination.lng.toFixed(4)}` : '')}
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

      {/* Scrollable results */}
      <div className="sidebar-content">
        <AnimatePresence mode="wait">
          {routeResult && (
            <motion.div
              key="results"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
            >
              {/* Summary Card */}
              <div className="route-summary">
                <div className="route-summary-row">
                  <span className="route-summary-label">Strategy</span>
                  <span className="route-summary-value">{routeResult.strategy}</span>
                </div>
                <div className="route-summary-divider" />
                <div className="route-summary-row">
                  <span className="route-summary-label">Distance</span>
                  <span className="route-summary-value">{routeResult.total_distance_km?.toFixed(2)} km</span>
                </div>
                <div className="route-summary-row">
                  <span className="route-summary-label">Duration</span>
                  <span className="route-summary-value">
                    <Clock size={13} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                    {routeResult.total_duration_mins?.toFixed(0)} mins
                  </span>
                </div>
                <div className="route-summary-divider" />
                <div className="route-summary-row">
                  <span className="route-summary-label">Estimated Fare</span>
                  <span className="route-summary-value" style={{ color: 'var(--accent)' }}>
                    {routeResult.total_fare_display || `₹${routeResult.total_fare_base}`}
                  </span>
                </div>
              </div>

              {/* Leg Steps */}
              {routeResult.legs && routeResult.legs.length > 0 && (
                <>
                  <div className="legs-section-title">Journey Steps</div>
                  {routeResult.legs.map((leg, i) => (
                    <motion.div
                      key={i}
                      className="leg-card"
                      custom={i}
                      initial="hidden"
                      animate="visible"
                      variants={legVariants}
                      onClick={() => onLegClick && onLegClick(leg)}
                    >
                      <div className="leg-card-header">
                        <span className={`leg-type-badge ${getBadgeClass(leg)}`}>
                          {getLegIcon(leg)}
                          {getBadgeLabel(leg)}
                        </span>
                        <span className="leg-card-meta">
                          {leg.distance_km?.toFixed(2)} km · {leg.duration_mins?.toFixed(0)} min
                        </span>
                      </div>

                      <div className="leg-card-instructions">{leg.instructions}</div>

                      {/* Rail stops chain */}
                      {leg.stops && leg.stops.length > 1 && (
                        <div className="leg-stops">
                          {leg.stops.map((stop, si) => (
                            <span key={si} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                              {si > 0 && <ChevronRight size={10} className="leg-stop-arrow" />}
                              <span className="leg-stop-dot" />
                              {getStopName(stop)}
                            </span>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  ))}
                </>
              )}

              {/* Fare Breakdown */}
              <FareBreakdown routeResult={routeResult} />
            </motion.div>
          )}
        </AnimatePresence>

        {!routeResult && !loading && (
          <div className="no-route">
            <MapPin size={32} style={{ color: 'var(--text-muted)' }} />
            <p>Search for a place, drop pins on the map, or enter coordinates manually.</p>
          </div>
        )}
      </div>
    </div>
  );
}
