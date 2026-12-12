const test=require('node:test'), assert=require('node:assert/strict');
const {charge}=require('../core/tickets');
const {Planner}=require('../core/planner');
const {compileTimetable}=require('../core/timetable');
const {RoadRouter}=require('../core/roads');
const {railFare}=require('../core/tariffs');
const stations=require('../data/stations.json');

for (const [ids,lines] of [
  [['DI','DIVA','TNA','AIRL','RABE','GNSL'],['Central','Trans-Harbour']],
  [['DI','TNA','DR','BA','ADH'],['Central','Western']]
]) test('through rail ticket via '+ids[2],()=>{
  const stops=ids.map(id=>({id,station:true,...stations[id].coordinates}));
  const trips=lines.map((line,i)=>({id:line,line,type:i?'slow':'fast',
    times:(i?ids.slice(2):ids.slice(0,3)).map((stop,j)=>({stop,arrival:100+1000*i+j*240,departure:100+1000*i+j*240}))}));
  const result=new Planner(compileTimetable(stops,trips),new RoadRouter()).plan({
    origin:stops[0],destination:stops.at(-1),departureTime:0,k:1});
  const route=result.find(r=>r.transfers===1);
  const legs=route.legs.filter(l=>l.trip);
  const distanceKm=legs.reduce((s,l)=>s+l.distanceKm,0);
  assert.equal(route.monetaryFare,railFare({distanceKm}).fare);
  if (ids.at(-1)==='GNSL') {
    assert.equal(distanceKm,27.5);
    assert.deepEqual(legs.map(l=>l.fare),[10,0]);
  }
});
test('unified metro, separate rail, bus and corridor-specific CIDCO',()=>{
  const pay=(ticket,type,line,km,config)=>charge(ticket,{type,line,operator:'BEST'},{},{},km,['JNJ'],config);
  const rail=pay(null,'slow','Harbour',8);
  const metro=pay(rail.ticket,'metro','2A',6);
  assert.equal(rail.fare+metro.fare,25);
  assert.equal(pay(metro.ticket,'metro','7',5).fare,0);
  assert.equal(pay(metro.ticket,'metro','9',7).fare,10);
  assert.equal(pay(metro.ticket,'bus','BEST',3).fare,10);
  const config={enabled:true,corridors:{Harbour:{stations:['JNJ'],amount:5}}};
  const first=pay(null,'slow','Harbour',4,config);
  assert.equal(first.fare,10);
  assert.equal(pay(first.ticket,'fast','Harbour',4,config).fare,0);
  assert.equal(pay(null,'slow','Western',4,config).fare,5);
});
