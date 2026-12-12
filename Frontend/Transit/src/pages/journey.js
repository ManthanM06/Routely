const clock = seconds => new Date(seconds * 1000).toISOString().slice(11,16);
const modes = {walk:'Walk',auto:'Auto','auto-sharing':'Share-auto',cab:'Metered taxi',transfer:'Transfer'};

export function journey(itinerary, stations, departure) {
  const name = id => stations[id]?.name || id;
  const legs = itinerary.legs.map((leg,i) => {
    const distance = leg.distanceKm ?? (leg.meters || 0)/1000;
    const wait = leg.start - (itinerary.legs[i-1]?.end ?? departure);
    const service = leg.mode === 'metro' ? 'Metro '+leg.line : leg.line+' '+leg.mode;
    const action = leg.trip ? service+' from '+name(leg.from)+' to '+name(leg.to)
      : modes[leg.mode]+' to '+(name(itinerary.legs[i+1]?.from) || 'destination');
    return {...leg, type:leg.trip?'rail':'street',train_name:service,
      mode:leg.mode==='transfer'?'walk':leg.mode,
      duration_mins:(leg.end-leg.start)/60,distance_km:distance,
      stops:leg.stops?.map(id=>({id,name:name(id)})),
      instructions:(wait>0?Math.ceil(wait/60)+' min wait · ':'')+clock(leg.start)+'–'+clock(leg.end)+' · '+action};
  });
  return {...itinerary, legs, total_duration_mins:Math.ceil((itinerary.arrivalTime-departure)/60),
    total_distance_km:legs.reduce((sum,l)=>sum+l.distance_km,0),total_fare_display:'₹'+itinerary.monetaryFare};
}
