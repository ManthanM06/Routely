import { Train, Footprints, Car, Share2 } from 'lucide-react';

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
    case 'cab': return 'Cab (Ola/Uber)';
    default: return 'Local Train';
  }
}

export default function FareBreakdown({ routeResult }) {
  if (!routeResult || !routeResult.legs) return null;

  // Collect unique fare entries
  const fareEntries = [];
  let totalFare = 0;
  let trainTicketAdded = false;

  routeResult.legs.forEach((leg) => {
    const fare = typeof leg.fare === 'object' ? leg.fare.base : leg.fare;
    if (fare > 0) {
      if (leg.type === 'rail') {
        if (!trainTicketAdded) {
          fareEntries.push({ label: 'Local Train Ticket', fare, mode: 'rail' });
          totalFare += fare;
          trainTicketAdded = true;
        }
      } else {
        const label = getModeLabel(leg.mode);
        fareEntries.push({ label, fare, mode: leg.mode });
        totalFare += fare;
      }
    }
  });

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
