const config = require('../config/platforms.mmr.json');
const code = id => String(id).split(':').at(-1);

function resolvePlatform({stationId, line, direction, speedClass, isOriginating=false}) {
  stationId = code(stationId);
  line = config.aliases[line] ?? String(line);
  const key=String(direction).toLowerCase();
  if (key==='up') direction='inbound';
  if (key==='dn' || key==='down') direction='outbound';
  // A numeric GTFS direction_id has no universal geographic meaning.
  if (direction!=='inbound' && direction!=='outbound') {
    const alternatives=['inbound','outbound'].map(dir=>
      resolvePlatform({stationId,line,direction:dir,speedClass,isOriginating}));
    const numbers=new Set(alternatives.flatMap(rule=>rule.platform.split(' / ')));
    return {...config.facilities[stationId],platform:[...numbers].sort((a,b)=>parseInt(a,10)-parseInt(b,10)).join(' / '),
      confidence:'inferred',exitSide:'unknown'};
  }
  const matches = rule =>
    (rule.direction === undefined || rule.direction === direction) &&
    (rule.speedClass === undefined || rule.speedClass === speedClass) &&
    (rule.isOriginating === undefined || rule.isOriginating === isOriginating);
  const station = config.stations[stationId]?.[line]?.find(matches);
  let profile;
  if (config.metroLines.includes(line) || speedClass==='metro') profile='metro';
  else if (line==='Trans-Harbour' && config.transHarbourIslands.includes(stationId)) profile='island';
  else if (config.twoTrackLines.includes(line) || config.beyondKalyan.includes(stationId)) profile='twoTrack';
  else if (line==='Central' || line==='Western') profile='fourTrack';
  const rule = station ?? config.defaults[profile]?.find(matches) ?? config.unknown;
  return {...config.facilities[stationId],...rule};
}

function badge(rule, boarding) {
  const result = {label:'PF '+rule.platform, numbers:rule.platform.split(' / '), confidence:rule.confidence};
  if (!boarding) result.exitSide=rule.exitSide;
  else if (rule.sideHint) result.sideHint=rule.sideHint;
  return result;
}

function interchange(previous, current) {
  const a=previous.alightingPlatform, b=current.boardingPlatform;
  const sameStation=previous.to===current.from;
  if (sameStation && previous.line===current.line && a.label===b.label &&
      a.confidence==='fixed' && b.confidence==='fixed') return 'Same-platform interchange';
  const line=current.mode==='metro'?'Metro '+current.line:current.line;
  const details=b.sideHint ? line+', '+b.sideHint : line;
  const hub=config.facilities[code(current.from)];
  const access=[hub?.hasLift && 'lift',hub?.hasEscalator && 'escalator'].filter(Boolean);
  const advice=access.length ? '. Check '+access.join(' or ')+' access' : '';
  const crossing=sameStation && hub && previous.mode!=='metro' && current.mode!=='metro'
    ? 'Cross FOB to ' : 'Follow signs to ';
  return 'Alight '+a.label+' → '+crossing+b.label+' · '+details+advice;
}

// Use the original stopping sequence: skipped halts are absent from the public leg.
function platformsFor(leg,table,overlay,date) {
  const {offset,length}=overlay.trips.get(leg.trip);
  const ids=Array.from(table.stopIds.subarray(offset,offset+length),i=>table.stops[i].id);
  const start=ids.indexOf(leg.from), end=ids.indexOf(leg.to,start+1);
  const speedClass=/semi.fast/i.test(leg.mode)?'semi-fast':/fast/i.test(leg.mode)?'fast':
    leg.mode==='metro'?'metro':'slow';
  let boardFast=false, alightFast=false, diverted=false;
  for (const event of overlay.events) {
    if (speedClass!=='slow' || event.type!=='diversion' || event.line!==leg.line ||
        (event.date && event.date!==date)) continue;
    const affected=[];
    ids.forEach((id,i)=>{
      const time=table.departures[offset+i];
      if (time>=event.start && time<event.end && event.stops.includes(id)) affected.push(i);
    });
    if (!affected.length) continue;
    const first=affected[0]-1, last=affected.at(-1)+1;
    if (end<=first || start>=last) continue;
    diverted=true;
    boardFast ||= start>=first;
    alightFast ||= end<=last;
  }
  const resolve=(stationId,fast,terminal)=>resolvePlatform({
    stationId,line:leg.line,direction:leg.direction,
    speedClass:fast?'fast':speedClass,isOriginating:terminal
  });
  leg.boardingPlatform=badge(resolve(leg.from,boardFast,start===0),true);
  leg.alightingPlatform=badge(resolve(leg.to,alightFast,end===length-1),false);
  if (diverted) leg.platformNote='Diverted to fast tracks during the block. Check platform indicators.';
}

function attachPlatforms(itineraries,table,overlay,date) {
  for (const itinerary of itineraries) {
    // Pareto candidates can share leg objects, but their onward transfers differ.
    itinerary.legs=itinerary.legs.map(leg=>({...leg}));
    let previous, transfer;
    for (const leg of itinerary.legs) {
      if (leg.mode==='transfer') { transfer=leg; continue; }
      if (!leg.trip || leg.mode==='bus') { previous=transfer=undefined; continue; }
      platformsFor(leg,table,overlay,date);
      if (previous && (transfer || previous.to===leg.from)) {
        (transfer ?? leg).transferHint=interchange(previous,leg);
      }
      previous=leg;
      transfer=undefined;
    }
  }
}
module.exports={resolvePlatform,attachPlatforms};
