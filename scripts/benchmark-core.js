// Reproducible station-centred graph fixture. Set MMR_ROADS for an OSM benchmark.
const {performance}=require('node:perf_hooks');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),v8=require('node:v8');
const {RoadRouter,csr,flags,meters,south}=require('../Backend/core/roads');
const {legacySchedule}=require('../Backend/core/timetable');
const {Planner}=require('../Backend/core/planner');
const {Overlays}=require('../Backend/core/overlays');
const Legacy=require('../Backend/router');
const stations=require('../Backend/data/stations.json'),trains=require('../Backend/data/trains.json');
const points=Object.values(stations).map(s=>s.coordinates);
function fixture(){
  const edges=[];
  for(const [i,p] of points.entries()){
    const nearest=points.map((q,j)=>({j,d:meters(p,q)})).filter(n=>n.j!==i).sort((a,b)=>a.d-b.d).slice(0,4);
    for(const {j} of nearest){
      const mask=flags.walk|flags.motor|(south(p)||south(points[j])?flags.autoBan:0);
      edges.push({from:i,to:j,flags:mask},{from:j,to:i,flags:mask});
    }
  }
  // Link disconnected branches along the scheduled corridors.
  const ids=Object.keys(stations);
  for(const trip of trains) for(let n=1;n<trip.stations_halted.length;n++){
    const a=ids.indexOf(trip.stations_halted[n-1]),b=ids.indexOf(trip.stations_halted[n]);
    if(a<0||b<0||meters(points[a],points[b])>65000)continue;
    const mask=flags.walk|flags.motor|(south(points[a])||south(points[b])?flags.autoBan:0);
    edges.push({from:a,to:b,flags:mask},{from:b,to:a,flags:mask});
  }
  return csr(points,edges);
}
async function run(engine){
  const legacy=engine==='legacy'?new Legacy(stations,trains):null;
  const table=legacy?null:legacySchedule(stations,trains);
  const planner=legacy?null:new Planner(table,RoadRouter.load(process.env.MMR_ROADS));
  const overlay=legacy?null:new Overlays(table);
  let seed=12345,affected=0,rerouted=0,totalSize=0,failures=0;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
  const latencies=[];
  for(let i=0;i<1000;i++){
    const a=Math.floor(random()*points.length),b=(a+1+Math.floor(random()*(points.length-1)))%points.length;
    const q={origin:points[a],destination:points[b],departureTime:25200+Math.floor(random()*10800),k:2,maxBoardings:2};
    const begin=performance.now();
    const results=legacy?[await legacy.computeOptimalRoute(q.origin,q.destination)]:planner.plan(q,overlay);
    latencies.push(performance.now()-begin);totalSize+=results.length;
    if(!results.length)failures++;
    const leg=results.flatMap(r=>r.legs).find(l=>l.trip || l.type==='rail');
    if(!leg)continue;
    affected++;
    if(overlay){
      overlay.events=[{type:'suspension',line:leg.line,stops:[],start:0,end:172800}];
      const alternate=planner.plan(q,overlay);
      if(alternate.length && alternate.every(p=>p.legs.every(l=>l.line!==leg.line)))rerouted++;
      overlay.events=[];
    }
  }
  latencies.sort((a,b)=>a-b);
  return {queries:1000,emptyResults:failures,p50Ms:latencies[499],p95Ms:latencies[949],peakRssMiB:process.resourceUsage().maxRSS/1024,
    meanReturnedItineraries:totalSize/1000,affectedQueries:affected,rerouted,rerouteSuccessRate:legacy?null:rerouted/affected};
}
if(process.argv[2])run(process.argv[2]).then(value=>console.log(JSON.stringify(value))).catch(e=>{console.error(e);process.exitCode=1;});
else{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'mmr-benchmark-'));
  try{
    const source=process.env.MMR_ROADS?'supplied road binary':'synthetic station-centred CSR';
    if(!process.env.MMR_ROADS){process.env.MMR_ROADS=path.join(tmp,'fixture.bin');fs.writeFileSync(process.env.MMR_ROADS,v8.serialize(fixture()));}
    const report={source,seed:12345};
    for(const engine of ['legacy','v2'])report[engine]=JSON.parse(execFileSync(process.execPath,[__filename,engine],{encoding:'utf8'}));
    console.log(JSON.stringify(report,null,2));
  }finally{fs.rmSync(tmp,{recursive:true,force:true});}
}
