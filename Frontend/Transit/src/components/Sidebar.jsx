import { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Navigation, Search, Crosshair } from 'lucide-react';


export default function Sidebar({
  stations, options, update,
  origin, setOrigin,
  originName, setOriginName,
  destination, setDestination,
  destinationName, setDestinationName,
  loading,
  onComputeRoute, onEdit,
  pinMode, setPinMode,
  width,
  onResizeStart,
}) {
  // Keep unfinished edits only while the selected point is still the same.
  const [drafts, setDrafts] = useState({});
  const valueFor = (field, point, axis) => {
    const draft = drafts[field];
    return draft && draft.point === point ? draft.value : point?.[axis].toFixed(6) ?? '';
  };
  const originLat = valueFor('originLat', origin, 'lat');
  const originLng = valueFor('originLng', origin, 'lng');
  const destLat = valueFor('destLat', destination, 'lat');
  const destLng = valueFor('destLng', destination, 'lng');
  const editCoordinate = (field, point, value) => {
    onEdit();
    setInputError('');
    setDrafts(previous => ({ ...previous, [field]: {point, value} }));
  };
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchTarget, setSearchTarget] = useState(null); // 'origin' or 'destination'
  const [inputError, setInputError] = useState('');
  const searchVersion = useRef(0);
  const searchTimeout = useRef(null);

  // ── Esri ArcGIS / Nominatim Place Search ──
  const handleSearchInput = (value, target) => {
    onEdit();
    setInputError('');
    const version = ++searchVersion.current;
    setSearchQuery(value);
    setSearchTarget(target);
    if (searchTimeout.current) clearTimeout(searchTimeout.current);

    const query = value.trim().toLowerCase().replace(/ station$/, '');
    const local = Object.values(stations)
      .filter(st => query.length >= 2 && st.name.toLowerCase().startsWith(query))
      .map(st => ({ name: st.name + ' Station', ...st.coordinates }));
    setSearchResults(local);
    if (value.length < 3 && !local.length) {
      setSearchResults([]);
      return;
    }

    if (local.length && value.length < 3) return;
    searchTimeout.current = setTimeout(async () => {
      let results = [];
      const expanded = value.replace(/\bclg\b/gi, 'college').replace(/\bdombivali\b/gi, 'Dombivli');
      const parts = expanded.split(',').map(p => p.trim()).filter(Boolean);
      const queries = parts.map((_, index) => parts.slice(index).join(', '));
      if (parts.length === 1 && expanded.trim().split(/\s+/).length > 3) {
        const locality = expanded.replace(/\bpost office\b/gi, '').replace(/\s+/g, ' ').trim();
        if (locality !== expanded.trim()) queries.push(locality);
        queries.push(expanded.trim().split(/\s+/).slice(0, -1).join(' '));
      }
      let attempt = 0;

      try {
        // Try Esri ArcGIS World Geocoding suggest API with segment splitting fallbacks
        while (results.length === 0 && attempt < queries.length && attempt < 3) {
          const queryToSearch = queries[attempt];
          const res = await fetch(
            `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/suggest?text=${encodeURIComponent(queryToSearch)}&location=73.0,19.1&searchExtent=72.3,18.3,73.8,19.9&countryCode=IND&f=json`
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

        let attempt = 0;

        while (osmData.length === 0 && attempt < queries.length && attempt < 3) {
          const queryToSearch = queries[attempt];
          try {
            const res = await fetch(
              `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(queryToSearch)}&limit=10&viewbox=72.3,18.3,73.8,19.9&bounded=1&countrycodes=in`,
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

      // Prefer results matching the requested landmark over similarly named streets.
      const terms = expanded.toLowerCase().split(/[^a-z0-9]+/).filter(term => term.length > 2);
      const relevance = result => terms.filter(term => result.name.toLowerCase().includes(term)).length;
      results.sort((left, right) => relevance(right) - relevance(left));
      if (version !== searchVersion.current) return;
      setSearchResults([...local, ...results]);
      if (!local.length && !results.length) setInputError('No matches. Try a nearby landmark or drop a map pin.');
    }, 400);
  };

  const selectSearchResult = async (result) => {
    onEdit();
    ++searchVersion.current;
    clearTimeout(searchTimeout.current);
    setPinMode(null);
    if (result.provider === 'arcgis') {
      try {
        // Resolve coordinates using magicKey
        const res = await fetch(
          `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?SingleLine=${encodeURIComponent(result.name)}&magicKey=${encodeURIComponent(result.magicKey)}&searchExtent=72.3,18.3,73.8,19.9&f=json`
        );
        const data = await res.json();
        if (data.candidates && data.candidates.length > 0) {
          const candidate = data.candidates[0];
          const coords = { lat: candidate.location.y, lng: candidate.location.x };
          if (coords.lat < 18.3 || coords.lat > 19.9 || coords.lng < 72.3 || coords.lng > 73.8) {
            setInputError('This result is outside the Mumbai region. Choose a local address or drop a pin.');
            return;
          }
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
    const [oLat, oLng, dLat, dLng] = [originLat, originLng, destLat, destLng].map(Number);
    if (![oLat, oLng, dLat, dLng].every(Number.isFinite) ||
        Math.max(Math.abs(oLat), Math.abs(dLat)) > 90 || Math.max(Math.abs(oLng), Math.abs(dLng)) > 180) {
      setInputError('Enter valid latitude and longitude values.');
      return;
    }
    if (oLat === dLat && oLng === dLng) {
      setInputError('Choose a different destination.');
      return;
    }
    setInputError('');
    setSearchTarget(null);
    setDrafts({});
    setPinMode(null);
    if (origin?.lat !== oLat || origin?.lng !== oLng) setOriginName('');
    if (destination?.lat !== dLat || destination?.lng !== dLng) setDestinationName('');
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
              onFocus={() => { ++searchVersion.current; setSearchResults([]); setSearchTarget('origin'); setSearchQuery(''); }}
              onChange={(e) => handleSearchInput(e.target.value, 'origin')}
            />
            <button
              className={`pin-drop-btn ${pinMode === 'origin' ? 'active' : ''}`}
              onClick={() => { setSearchTarget(null); setPinMode(pinMode === 'origin' ? null : 'origin'); }}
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
            <input className="coord-input" type="text" placeholder="Lat" value={originLat} onChange={(e) => editCoordinate('originLat', origin, e.target.value)} />
            <input className="coord-input" type="text" placeholder="Lng" value={originLng} onChange={(e) => editCoordinate('originLng', origin, e.target.value)} />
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
              onFocus={() => { ++searchVersion.current; setSearchResults([]); setSearchTarget('destination'); setSearchQuery(''); }}
              onChange={(e) => handleSearchInput(e.target.value, 'destination')}
            />
            <button
              className={`pin-drop-btn ${pinMode === 'destination' ? 'active' : ''}`}
              onClick={() => { setSearchTarget(null); setPinMode(pinMode === 'destination' ? null : 'destination'); }}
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
            <input className="coord-input" type="text" placeholder="Lat" value={destLat} onChange={(e) => editCoordinate('destLat', destination, e.target.value)} />
            <input className="coord-input" type="text" placeholder="Lng" value={destLng} onChange={(e) => editCoordinate('destLng', destination, e.target.value)} />
          </div>
        </div>

        <div className="plan-options">
          <label>Departure (IST)<input type="time" required value={options.time} onChange={e=>update('time',e.target.value)}/></label>
          <label>Persona<select aria-label="Persona" value={options.persona} onChange={e=>update('persona',e.target.value)}>
            <option value="daily_commuter">Daily commuter</option><option value="student_budget">Student budget</option>
            <option value="elderly_mobility">Elderly mobility</option>
          </select></label>
          <label>Sort routes<select value={options.order} onChange={e=>update('order',e.target.value)}>
            <option value="generalizedCost">Persona fit</option><option value="arrivalTime">Fastest</option>
            <option value="monetaryFare">Cheapest</option><option value="transfers">Fewest transfers</option>
            <option value="physicalExertion">Least walking</option>
          </select></label>
          <label>Monthly pass (₹)<input type="number" min="0" max="100000" placeholder="Optional" value={options.pass} onChange={e=>update('pass',e.target.value)}/></label>
          <label><input type="checkbox" checked={options.monsoon} onChange={e=>update('monsoon',e.target.checked)}/> Monsoon · 160 mm at Sion/Kurla</label>
          <label><input type="checkbox" checked={options.sundayBlock} onChange={e=>update('sundayBlock',e.target.checked)}/> Sunday Mega Block · 5 h simulation</label>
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

        {inputError && <p role="alert">{inputError}</p>}
        <button
          className={`route-btn ${loading ? 'loading' : ''}`}
          onClick={handleCompute}
          disabled={!options.time || options.pass<0 || options.pass>100000 || loading || [originLat, originLng, destLat, destLng].some(value => !value.trim()) || Boolean(searchTarget && searchQuery)}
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
