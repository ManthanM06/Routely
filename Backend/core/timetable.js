const {railLink} = require('./rail-links');
const {SpatialIndex,meters}=require('./roads');
function compileTimetable(stops,trips,transfers=[]) {
  const ids=new Map(stops.map((s,i)=>[s.id,i]));
  const stopIds=[],arrivals=[],departures=[],groups=new Map(),routes=[];
  for(const trip of trips.slice().sort((a,b)=>a.times[0].departure-b.times[0].departure || a.id.localeCompare(b.id))) {
    const seq=trip.times.map(t=>ids.get(t.stop));
    if(seq.length<2 || seq.some(id=>id===undefined)) throw Error('Invalid stop sequence');
    const signature=JSON.stringify([trip.line,trip.type,seq]);
    const group=groups.get(signature)||[];
    groups.set(signature,group);
    let route=group.find(r=>trip.times.every((t,i)=>{
      const offset=r.trips.at(-1).offset+i;
      return t.arrival>=arrivals[offset] && t.departure>=departures[offset];
    }));
    if(!route){route={seq,trips:[]};group.push(route);routes.push(route);}
    const offset=arrivals.length;
    trip.times.forEach((t,i)=>{
      if(!Number.isInteger(t.arrival)||!Number.isInteger(t.departure)||t.departure<t.arrival || (i && t.arrival<trip.times[i-1].departure)) throw Error('Nonmonotone timetable');
      stopIds.push(seq[i]);arrivals.push(t.arrival);departures.push(t.departure);
    });
    const {times,...info}=trip;
    route.trips.push({...info,offset});
  }
  const shortcuts=stops.map(()=>[]);
  for(const e of transfers) shortcuts[ids.get(e.from)].push({...e,to:ids.get(e.to)});
  return {stops,routes,shortcuts,stopIds:Uint32Array.from(stopIds),arrivals:Int32Array.from(arrivals),
    departures:Int32Array.from(departures),index:new SpatialIndex(stops)};
}
function seconds(text){const [h,m,s=0]=text.split(':').map(Number);return h*3600+m*60+s;}
function hubTransfers(stops, explicit) {
  const hubs=['dadar','ghatkopar','kurla','thane','andheri','borivali','vashi','panvel'];
  const shortcuts=explicit.slice();
  const seen=new Set(explicit.map(e=>JSON.stringify([e.from,e.to])));
  for(const hub of hubs){
    const nearby=stops.filter(s=>s.name?.toLowerCase().split(/[^a-z]+/).includes(hub));
    for(const a of nearby)for(const b of nearby){
      const key=JSON.stringify([a.id,b.id]);
      if(a.id===b.id || seen.has(key))continue;
      const distance=meters(a,b);
      if(distance>800)continue;
      shortcuts.push({from:a.id,to:b.id,meters:distance,seconds:Math.max(60,Math.ceil(distance/1.1)),estimated:true});
      seen.add(key);
    }
  }
  return shortcuts;
}
function fromFeeds(feeds, transfers=[], generated) {
  const combinedStops=generated?.stops||[], combinedTrips=generated?.trips||[];
  for(const feed of feeds){
    const {stops,routes,calendar,namespace}=feed.metadata;
    const prefix=id=>feeds.length===1 && !generated?id:namespace+':'+id;
    for(const s of Object.values(stops)) combinedStops.push({id:prefix(s.stop_id),name:s.stop_name,lat:+s.stop_lat,lng:+s.stop_lon,
      feeder:s.feeder==='1'});
    for(const t of feed.trips){
      const route=routes[t.route_id];
      const type=route.route_type==='3'?'bus':route.route_type==='1'?'metro':t.train_type||'rail';
      const line=type==='metro'?route.route_short_name:t.line||t.route_id;
      combinedTrips.push({id:prefix(t.trip_id),line,type,operator:route.agency_id,direction:t.direction,
        calendar:calendar[t.service_id],times:t.times.map(([stop,a,d])=>({stop:prefix(stop),arrival:seconds(a),departure:seconds(d)}))});
    }
  }
  return compileTimetable(combinedStops,combinedTrips,hubTransfers(combinedStops,transfers));
}
function fromGTFS(feed){return fromFeeds([feed]);}
function legacySchedule(stations,trains) {
  const stops=Object.values(stations).map(s=>({id:s.id,name:s.name,station:true,...s.coordinates}));
  const trips=trains.map(t=>{
    let now=seconds(t.start_time);
    return {id:t.train_id,line:t.line,type:t.train_type,direction:t.train_id.includes('-UP-')?'inbound':'outbound',times:t.stations_halted.filter(id=>stations[id]).map((stop,i,ids)=>{
      if(i) now+=railLink(ids[i-1],stop,t.train_type).seconds;
      return {stop,arrival:now,departure:now};
    })};
  });
  const transfers=[];
  const hubs=/Dadar|Ghatkopar|Kurla|Thane|Andheri|Borivali|Vashi|Panvel/i;
  for(const a of stops) for(const b of stops) if(a!==b && hubs.test(a.name) && hubs.test(b.name) && meters(a,b)<800)
    transfers.push({from:a.id,to:b.id,seconds:Math.max(60,Math.ceil(meters(a,b)/1.1)),meters:meters(a,b)});
  return compileTimetable(stops,trips,transfers);
}
module.exports={compileTimetable,fromGTFS,fromFeeds,legacySchedule};
