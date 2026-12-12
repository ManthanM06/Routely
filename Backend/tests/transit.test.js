const test=require('node:test'),assert=require('node:assert/strict');
const {compileTimetable}=require('../core/timetable');
const {Planner,insert}=require('../core/planner');
const {RoadRouter}=require('../core/roads');
const stops=['A','B','C'].map((id,i)=>({id,lat:19.2,lng:73+[0,.001,.15][i]}));
const trip=(id,type,seq,times)=>({id,line:'CR',type,times:seq.map((stop,i)=>({stop,arrival:times[i],departure:times[i]}))});
test('signature and FIFO splitting: express overtakes without serving skipped halt',()=>{
  const table=compileTimetable(stops,[trip('local','slow',['A','B','C'],[100,250,900]),trip('overtake','slow',['A','B','C'],[120,260,650]),trip('express','fast',['A','C'],[200,420])]);
  assert.equal(table.routes.length,3);
  assert.deepEqual(table.routes.find(r=>r.trips[0].id==='express').seq,[0,2]);
  const plans=new Planner(table,new RoadRouter()).plan({origin:stops[0],destination:stops[2],departureTime:80,k:1});
  assert.equal(Math.min(...plans.map(p=>p.arrivalTime)),420);
  assert.ok(plans.some(p=>p.legs.some(l=>l.trip==='express')));
});
test('round zero can reach a better junction and preserves slower cheaper direct choices',()=>{
  const table=compileTimetable(stops,[trip('junction','fast',['B','C'],[250,480])]);
  const planner=new Planner(table,new RoadRouter());
  const query={origin:stops[0],destination:stops[2],departureTime:100};
  assert.ok(Math.min(...planner.plan({...query,k:2}).map(p=>p.arrivalTime)) < Math.min(...planner.plan({...query,k:1}).map(p=>p.arrivalTime)));
  assert.ok(planner.plan({...query,k:2}).some(p=>p.monetaryFare===0));
});
test('four-dimensional dominance retains incomparable labels',()=>{
  const bag=[],add=(arrivalTime,monetaryFare,transfers,physicalExertion)=>insert(bag,{arrivalTime,monetaryFare,transfers,physicalExertion});
  add(100,10,1,50);add(90,11,1,50);add(100,9,1,50);add(101,12,2,51);add(100,10,0,50);add(100,10,1,40);
  assert.equal(bag.length,4);
});
