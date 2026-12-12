import { Train, Footprints, Car } from 'lucide-react';

function getModeIcon(mode) {
  switch (mode) {
    case 'walk': return <Footprints size={13} />;
    case 'auto':
    case 'auto-sharing': return <Car size={13} />;
    case 'cab': return <Car size={13} />;
    default: return <Train size={13} />;
  }
}

function getModeLabel(mode) {
  switch (mode) {
    case 'walk': return 'Walking';
    case 'auto': return 'Auto-Rickshaw';
    case 'auto-sharing': return 'Share-Auto';
    case 'cab': return 'Metered taxi';
    case 'metro': return 'Metro';
    case 'bus': return 'Bus';
    default: return 'Local Train';
  }
}

export default function FareBreakdown({ routeResult }) {
  if (!routeResult || !routeResult.legs) return null;

  const fareEntries = routeResult.legs.filter(leg=>leg.fare>0)
    .map(({mode,fare})=>({label:getModeLabel(mode),fare,mode}));
  const totalFare = fareEntries.reduce((sum,leg)=>sum+leg.fare,0);

  if (fareEntries.length === 0) return null;

  return (
    <div className="fare-breakdown">
      <div className="fare-breakdown-title">Fare Breakdown</div>

      {fareEntries.map((entry, i) => (
        <div key={i} className="fare-row">
          <div className="fare-mode">
            {getModeIcon(entry.mode)}
            {entry.label}
          </div>
          <span className="fare-amount">₹{entry.fare.toFixed(0)}</span>
        </div>
      ))}

      <div className="fare-total-row">
        <span className="fare-total-label">Total Estimated</span>
        <span className="fare-total-amount">
          {routeResult.total_fare_display || `₹${totalFare.toFixed(0)}`}
        </span>
      </div>
    </div>
  );
}
