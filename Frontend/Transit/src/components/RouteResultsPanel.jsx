import { useState } from 'react';
import { motion } from 'framer-motion';
import { Clock, Footprints, Train, Car, ChevronRight, ChevronDown, ChevronUp } from 'lucide-react';
import FareBreakdown from './FareBreakdown';

// ── Helpers ──
function getBadgeClass(leg) {
  if (leg.type === 'rail') return 'rail';
  if (leg.mode === 'walk') return 'walk';
  if (leg.mode === 'cab') return 'cab';
  return 'auto';
}

function getBadgeLabel(leg) {
  if (leg.mode==='metro') return 'Metro';
  if (leg.mode==='bus') return 'Bus';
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

function getStopName(stop) {
  if (typeof stop === 'string') return stop;
  if (stop && stop.name) return stop.name;
  return String(stop);
}

function PlatformBadge({action, platform}) {
  const confidence = {fixed:'Fixed layout', typical_range:'Typical range', inferred:'Inferred'}[platform.confidence];
  return <span className="platform-badge" title={confidence + ' · Confirm on station indicators'}>
    {action} {platform.label} <small>{confidence}</small>
  </span>;
}

// ── Animation variants ──
const legVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: (i) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.05, duration: 0.3, ease: [0.4, 0, 0.2, 1] },
  }),
};

export default function RouteResultsPanel({ results, selected, onSelect, routeResult, loading, onLegClick, width, height, onResizeStart, onResizeStartTop }) {
  const [collapsed, setCollapsed] = useState(false);

  if (loading) {
    return (
      <div className="floating-results-panel glass-panel loading-state" style={{ width, height: collapsed ? undefined : height }}>
        <div className="spinner" />
        <span>Calculating optimal route...</span>
      </div>
    );
  }

  if (!routeResult) return null;
  const {cards,pricing,model,basis}=results;

  return (
    <div className={`floating-results-panel glass-panel ${collapsed ? 'collapsed' : ''}`} style={{ width, height: collapsed ? undefined : height }}>
      {/* Resizable handles */}
      <div className="resize-handle right" onMouseDown={onResizeStart} />
      <div className="resize-handle top" onMouseDown={onResizeStartTop} />

      {/* Header section (Always visible) */}
      <div className="panel-header" onClick={() => setCollapsed(!collapsed)}>
        <div className="header-info">
          <h3>Journey Summary</h3>
          <div className="summary-meta">
            <span className="summary-pill duration">
              <Clock size={12} />
              {routeResult.total_duration_mins?.toFixed(0)} mins
            </span>
            <span className="summary-pill distance">
              {routeResult.total_distance_km?.toFixed(2)} km
            </span>
            <span className="summary-pill fare">
              {routeResult.total_fare_display || `₹${routeResult.total_fare_base}`}
            </span>
          </div>
        </div>
        <button className="collapse-toggle-btn" aria-label="Toggle details">
          {collapsed ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>
      </div>

      {/* Expandable details content */}
      {!collapsed && (
        <div className="panel-details-content">
          <div className="legs-section-title">{cards.length} routes · {model} schedule</div>
          <div className="route-choices">
            {cards.map((card,i)=><button key={i} className="route-choice" aria-pressed={selected===i} onClick={()=>onSelect(i)}>
              <strong>{card.legs.map(l=>l.trip?l.train_name:getBadgeLabel(l)).join(' → ')}</strong>
              <span>{card.routeCard}</span>
            </button>)}
          </div>
          {pricing && <details className="comparison">
            <summary>Compare fares</summary>
            <p>Direct trip · {basis}</p>
            <p>Surge ₹{pricing.surgeModel.fare} · Convenience ₹{pricing.convenienceModel.fare}</p>
            <p>Metered taxi ₹{pricing.meteredTaxi}</p>
            <p>Pass per ride · {pricing.passPerRide==null?'Enter monthly pass cost':'₹'+pricing.passPerRide.toFixed(2)+' (50 rides, excludes feeders)'}</p>
          </details>}
          {routeResult.advisories.map((text,i)=><p key={i}>{text}</p>)}
          <div className="legs-section-title">Journey Steps</div>
          {routeResult.legs && routeResult.legs.length > 0 ? (
            routeResult.legs.map((leg, i) => (
              <motion.div
                key={i}
                className="leg-card"
                custom={i}
                initial="hidden"
                animate="visible"
                variants={legVariants}
                onClick={() => onLegClick && onLegClick(leg)}
              >
                {leg.transferHint && <p className="transfer-hint">{leg.transferHint}</p>}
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

                {(leg.boardingPlatform || leg.alightingPlatform) && (
                  <div className="platform-row">
                    {leg.boardingPlatform && <PlatformBadge action="Board" platform={leg.boardingPlatform}/>}
                    {leg.alightingPlatform && <PlatformBadge action="Alight" platform={leg.alightingPlatform}/>}
                    {leg.alightingPlatform?.exitSide && leg.alightingPlatform.exitSide !== 'unknown' &&
                      <span>Doors {leg.alightingPlatform.exitSide}{leg.alightingPlatform.confidence==='inferred'?' (inferred)':''}</span>}
                    {leg.boardingPlatform?.sideHint && <span>{leg.boardingPlatform.sideHint}</span>}
                  </div>
                )}
                {leg.platformNote && <p className="transfer-hint">{leg.platformNote}</p>}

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
            ))
          ) : (
            <div className="no-legs-error">No transit steps computed for this route.</div>
          )}

          {/* Fare Breakdown */}
          <FareBreakdown routeResult={routeResult} />
        </div>
      )}
    </div>
  );
}
