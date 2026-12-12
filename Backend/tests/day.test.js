const test=require('node:test'),assert=require('node:assert/strict');
const stations=require('../data/stations.json');
const {fullDay}=require('../core/day');
const table=fullDay(stations,require('../data/trains.json'));
test('model day covers all stations and keeps peak fast and slow departures distinct',()=>{
  const served=new Set(table.stopIds);
  assert.equal(served.size,116);
  for(const [type,line,minutes,seconds] of [['fast','Central',8,750],['slow','Central',6,1290],['slow','Trans-Harbour',16,810]]){
    const from=line==='Central'?'DI':'TNA',to=line==='Central'?'TNA':'GNSL';
    const route=table.routes.find(r=>r.trips[0].line===line && r.trips[0].type===type &&
      r.trips[0].direction===(line==='Central'?'inbound':'outbound') && r.seq.length<30);
    const ids=route.seq.map(i=>table.stops[i].id);
    if(type==='fast')assert.ok(!ids.includes('KOPR')&&!ids.includes('MBQ'));
    const times=route.trips.map(t=>table.departures[t.offset+ids.indexOf(from)]);
    assert.ok(times[0]<21600 && times.at(-1)>=86400);
    const i=times.findIndex(t=>t>=30600);
    assert.equal(times[i+1]-times[i],minutes*60);
    assert.equal(table.arrivals[route.trips[i].offset+ids.indexOf(to)]-times[i],seconds);
  }
});
test('real address routing includes walking and shared feeders on a through ticket',async t=>{
  const app=require('../index'),server=app.listen(0,'127.0.0.1');
  await new Promise(r=>server.once('listening',r));
  t.after(()=>server.close());
  const q={origin:{lat:19.227797,lng:73.082439},destination:{lat:19.120171,lng:72.998203},departureTime:30600};
  const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/v2/plan',
    {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(q)});
  assert.equal(response.status,200);
  const {itineraries}=await response.json();
  const walk=itineraries.find(i=>i.monetaryFare===10 && i.legs.some(l=>l.to==='GNSL'));
  const minutes=i=>(i.arrivalTime-q.departureTime)/60;
  assert.ok(walk && minutes(walk)>=55 && minutes(walk)<=75);
  assert.ok(itineraries.some(i=>i.legs.some(l=>l.mode.startsWith('auto')) && i.legs.some(l=>l.trip) &&
    minutes(i)<87 && i.monetaryFare<441));
});
