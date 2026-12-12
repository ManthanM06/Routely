const test=require('node:test');
const assert=require('node:assert/strict');
const Ajv=require('ajv');
const {resolvePlatform,attachPlatforms}=require('../services/platformResolver');
const {compileTimetable}=require('../core/timetable');
const {Overlays}=require('../core/overlays');
const {Planner}=require('../core/planner');
const {RoadRouter}=require('../core/roads');
const stations=require('../data/stations.json');
const validate=new Ajv().compile(require('../api/v2.schema.json').planResponse);
const pf=(stationId,line,speedClass,direction='inbound',isOriginating=false)=>
  resolvePlatform({stationId,line,speedClass,direction,isOriginating});

test('Dadar uses separate post-renumbering CR and WR platforms',()=>{
  assert.equal(pf('DR','WR','slow').platform,'1 / 2');
  assert.equal(pf('DR','Western','fast').platform,'3 / 4 / 5');
  assert.equal(pf('DR','CR','slow').platform,'8 / 9');
  assert.equal(pf('DR','CR','fast').platform,'12');
  assert.equal(pf('DR','Central','fast','outbound').platform,'9A / 10');
  assert.equal(pf('DR','Central','fast','outbound',true).platform,'11');
});

test('Kurla, Thane and intermediate stops respect service, direction and terminal status',()=>{
  assert.equal(pf('DR','CR','fast',null).platform,'9A / 10 / 12');
  assert.equal(pf('CR:DI','Central','fast','UP').platform,'5');
  assert.equal(pf('CLA','CR','fast','outbound').platform,'5');
  assert.equal(pf('CLA','CR','fast').platform,'6');
  assert.equal(pf('CLA','Harbour','slow').platform,'7 / 8');
  assert.equal(pf('CLA','CR','slow','inbound',true).platform,'2 / 3');
  assert.equal(pf('CLA','CR','slow').platform,'1 / 1A / 4');
  assert.equal(pf('TNA','Central','fast','outbound').platform,'6');
  assert.equal(pf('TNA','TH','slow').platform,'9 / 10 / 10A');
  assert.equal(pf('TNA','TH','slow').hasLift,true);
  for(const id of ['GNSL','AIRL','RABE']){
    assert.equal(pf(id,'TH','slow').confidence,'inferred');
    assert.equal(pf(id,'TH','slow','outbound').platform,'1');
  }
  assert.equal(pf('BUD','CR','fast').platform,'2');
  assert.equal(pf('GC','CR','fast').platform,'4');
  for(const line of ['1','2A','7','9','2B','3']){
    assert.equal(pf('metro:ADH',line,'metro').platform,'2');
    assert.equal(pf('ADH',line,'metro','outbound').platform,'1');
  }
});

function fixture(services) {
  const ids=[...new Set(services.flatMap(s=>s.ids))];
  const table=compileTimetable(ids.map(id=>({id,...stations[id].coordinates})),
    services.map(({id,ids,line='Central',type='slow'})=>({id,line,type,direction:'inbound',
      times:ids.map((stop,i)=>({stop,arrival:30600+i*120,departure:30600+i*120}))})));
  return {table,overlay:new Overlays(table)};
}

test('Sunday block resolves both boundaries using skipped stops, without leaking outside the window',()=>{
  const {table,overlay}=fixture([{id:'local',ids:['DI','KOPR','DIVA','MBQ','KLVA','TNA']}]);
  const planner=new Planner(table,new RoadRouter());
  const q={origin:table.stops[0],destination:table.stops.at(-1),departureTime:30600,k:1};
  const journey=()=>{
    const plans=planner.plan(q,overlay);
    attachPlatforms(plans,table,overlay);
    return plans.flatMap(p=>p.legs).find(l=>l.trip==='local');
  };
  const normal=journey();
  assert.equal(normal.alightingPlatform.label,'PF 4');
  overlay.events=[{type:'diversion',line:'Central',stops:['KOPR','MBQ','KLVA'],start:30600,end:36000}];
  const diverted=journey();
  assert.equal(diverted.mode,'slow');
  assert.deepEqual(diverted.stops,['DI','DIVA','TNA']);
  assert.equal(diverted.boardingPlatform.label,'PF 5');
  assert.equal(diverted.alightingPlatform.label,'PF 5');
  assert.match(diverted.platformNote,/fast tracks/);
  overlay.events[0].end=30600;
  assert.deepEqual(journey(),normal);
});

test('explicit transfer hints stay local to each itinerary and require a fixed match for same platform',()=>{
  const {table,overlay}=fixture([{id:'a',ids:['DI','DR'],type:'fast'},
    {id:'b',ids:['DR','ADH'],line:'Western',type:'fast'}, {id:'c',ids:['DR','CSMT'],type:'fast'}]);
  const leg=(trip,from,to,line='Central')=>({trip,from,to,line,mode:'fast',direction:'inbound'});
  const shared=[leg('a','DI','DR'),{mode:'transfer'}];
  const plans=[{legs:[...shared,leg('b','DR','ADH','Western')]},{legs:[...shared,leg('c','DR','CSMT')]}];
  attachPlatforms(plans,table,overlay);
  assert.match(plans[0].legs[1].transferHint,/PF 12 .*PF 3 \/ 4 \/ 5.*WR side/);
  assert.equal(plans[1].legs[1].transferHint,'Same-platform interchange');
  assert.equal(shared[1].transferHint,undefined);
});

test('Umesh Nagar to college plan retains the through fare, Thane interchange and optional v2 fields',async t=>{
  const server=require('../index').listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  t.after(()=>server.close());
  const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/v2/plan',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({origin:{lat:19.227797,lng:73.082439},destination:{lat:19.120171,lng:72.998203},departureTime:30600})
  });
  assert.equal(response.status,200);
  const result=await response.json();
  assert.ok(validate(result),JSON.stringify(validate.errors));
  const walk=result.itineraries.find(p=>p.monetaryFare===10 && p.legs.some(l=>l.to==='GNSL'));
  const [first,second]=walk.legs.filter(l=>l.trip);
  assert.deepEqual([first.from,first.to,second.from,second.to],['DI','TNA','TNA','GNSL']);
  assert.equal(first.boardingPlatform.label,'PF 5');
  assert.equal(first.alightingPlatform.label,'PF 5');
  assert.deepEqual(second.boardingPlatform.numbers,['9','10']);
  assert.match(second.transferHint,/PF 5 .*FOB.*PF 9 \/ 10.*Kopri/);
  assert.equal(second.alightingPlatform.exitSide,'right');
  second.alightingPlatform.exitSide='invalid';
  assert.equal(validate(result),false);
  for(const plan of result.itineraries) for(const leg of plan.legs){
    if(!leg.trip) assert.equal(leg.boardingPlatform,undefined);
    for(const field of ['boardingPlatform','alightingPlatform','platformNote','transferHint']) delete leg[field];
  }
  assert.ok(validate(result));
});
