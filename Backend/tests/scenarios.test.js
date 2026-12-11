const test=require('node:test'),assert=require('node:assert/strict');
const {compileTimetable}=require('../core/timetable');
const {Planner}=require('../core/planner');
const {RoadRouter}=require('../core/roads');
const {Overlays}=require('../core/overlays');
const {rank,comparisons}=require('../core/ranking');
const stations=require('../data/stations.json');
const stops=['DI','GC','CLA','DR','ADH'].map(id=>({id,...stations[id].coordinates}));
const trip=(id,line,type,seq,minutes)=>({id,line,type,direction:'inbound',load:'crush',times:seq.map((stop,i)=>({stop,arrival:30600+60*minutes[i],departure:30600+60*minutes[i]}))});
const table=compileTimetable(stops,[
  trip('central','CR','fast',['DI','GC','CLA','DR'],[1,20,24,30]),
  trip('western','WR','slow',['DR','ADH'],[32,42]),
  trip('metro','1','metro',['GC','ADH'],[25,47])
]);
test('08:30 Dombivli to Andheri: flood removes Dadar path and leaves metro and metered road choices',()=>{
  const planner=new Planner(table,new RoadRouter()), overlay=new Overlays(table);
  const q={origin:stops[0],destination:stops[4],departureTime:30600,k:1};
  const baseline=planner.plan(q,overlay);
  assert.ok(baseline.some(p=>p.legs.some(l=>l.trip==='western')));
  overlay.events=[{type:'flood',line:'CR',stops:['CLA'],depthMm:151,start:0,end:86400}];
  const flood=planner.plan(q,overlay);
  for(const persona of ['daily_commuter','student_budget','elderly_mobility']){
    const cards=rank(flood,persona,q.departureTime);
    assert.ok(cards.some(p=>p.legs.some(l=>l.trip==='metro')));
    assert.ok(!cards.some(p=>p.legs.some(l=>l.trip==='western')));
    assert.ok(cards.every(p=>p.routeCard && Number.isFinite(p.generalizedCost)));
  }
  const fares=comparisons(30,8,{rain:2,disruption:2});
  assert.ok(fares.surgeModel.fare<=fares.base*1.5);
});
test('damping, partial flooding and block window boundaries are query-time effects',()=>{
  const o=new Overlays(table),route=table.routes.find(r=>r.trips[0].id==='central'),t=route.trips[0];
  o.report(t.id,0,100);
  assert.equal(o.state(t,2,route.seq,table).delay,72);
  const event={type:'flood',line:'CR',stops:['CLA'],depthMm:100,start:0,end:86400};
  o.events=[event];assert.ok(o.state(t,2,route.seq,table).delay>600);
  event.type='diversion';assert.equal(o.state(t,2,route.seq,table).skipped,true);
  event.type='suspension';assert.equal(o.state(t,2,route.seq,table).closed,true);
  event.end=table.departures[t.offset+2];assert.equal(o.state(t,2,route.seq,table).closed,false);
});
