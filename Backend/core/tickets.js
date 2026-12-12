const {railFare,metroFare,busFare} = require('./tariffs');
const rules = require('../config/tariffs.mmr.2026.json');
const {railLink} = require('./rail-links');
const {meters} = require('./roads');
const suburban = new Set(['Central','Western','Harbour','Trans-Harbour','Panvel-Karjat','CR','WR','Port','TH','HR']);
function linkKm(a,b,trip) {
  if (a.station && b.station && suburban.has(trip.line)) return railLink(a.id,b.id,trip.type).km;
  return meters(a,b)/1000;
}

function charge(previous,trip,from,to,km,codes,cidco=rules.rail.cidco) {
  const metro = trip.type==='metro';
  const travelClass = /ac/i.test(trip.type)?'ac':'second';
  const group = metro ? (rules.metro.unified.includes(trip.line)?'mmrda':null)
    : trip.type!=='bus' && suburban.has(trip.line) ? 'suburban-'+travelClass : null;
  const prior = group && previous?.group===group ? previous : null;
  const distanceKm = km+(prior?.distanceKm||0);
  const corridor = cidco.corridors[trip.line];
  const surcharge = Math.max(prior?.surcharge||0, cidco.enabled && corridor &&
    codes.some(id=>corridor.stations.includes(id)) ? corridor.amount : 0);
  const price = metro ? metroFare({line:trip.line,distanceKm,from:from.name,to:to.name})
    : trip.type==='bus' ? busFare({operator:trip.operator,distanceKm})
    : railFare({distanceKm,travelClass,cidcoApplicable:surcharge>0,cidcoSurcharge:surcharge});
  const ticket = group ? {group,distanceKm,surcharge,paid:price.fare} : null;
  return {ticket,fare:price.fare-(prior?.paid||0),fareConfidence:price.fareConfidence};
}

// A cheaper partial path may reach the next fare slab earlier.
function canReplace(a,b) {
  const x=a.ticket,y=b.ticket;
  if (!x || !y) return !x && !y;
  return x.group===y.group && x.distanceKm<=y.distanceKm && x.surcharge<=y.surcharge &&
    a.monetaryFare-x.paid<=b.monetaryFare-y.paid;
}
module.exports={charge,linkKm,canReplace};
