const {fromFeeds}=require('./timetable');
const {railLink}=require('./rail-links');
const profiles=require('../config/services.json');

function fullDay(stations,trains,feeds=[],transfers=[]) {
  const stops=Object.values(stations).map(s=>({id:s.id,name:s.name,station:true,
    feeder:profiles.feeders.includes(s.id),...s.coordinates}));
  const trips=[], patterns=new Map();
  for (const train of trains) {
    const key=train.train_id.replace(/-\d{4}$/,'');
    if (!patterns.has(key)) patterns.set(key,train);
  }
  // Model the Line 1 interchange pair as a single scheduled metro leg.
  for (const dir of ['UP','DN']) patterns.set('M1-'+dir,{train_type:'metro',line:'1',
    stations_halted:dir==='UP'?['GC','ADH']:['ADH','GC']});
  for (const [key,t] of patterns) {
    const type=t.train_type,line=t.line;
    const profile=profiles.headways[key.replace(/-(DN|UP)$/,'')];
    if (!profile) throw Error('No headway for '+key);
    const seq=t.stations_halted;
    let elapsed=0;
    const offsets=seq.map((id,i)=>{
      if (i) elapsed+=type==='metro'?profiles.metroSeconds:railLink(seq[i-1],id,type).seconds;
      return elapsed;
    });
    for (const [start,end,peak] of profiles.windows) {
      const interval=profile[peak];
      for(let min=start+(profile[2]||0); min<end; min+=interval) {
        const clock=String(Math.floor(min/60)).padStart(2,'0')+String(min%60).padStart(2,'0');
        const times=seq.map((stop,i)=>({stop,arrival:min*60+offsets[i],departure:min*60+offsets[i]}));
        trips.push({id:key+'-'+clock,type,line,direction:key.endsWith('UP')?'inbound':'outbound',times});
      }
    }
  }
  const table=fromFeeds(feeds,transfers,{stops,trips});
  table.transferSeconds=profiles.transferSeconds;
  table.modelled=true;
  return table;
}
module.exports={fullDay};
