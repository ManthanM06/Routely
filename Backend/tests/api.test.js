const test=require('node:test'),assert=require('node:assert/strict');
const app=require('../index');
test('HTTP contract: compatibility, planning, fares, overlays and delay validation',async t=>{
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const root='http://127.0.0.1:'+server.address().port;
  const post=(path,value)=>fetch(root+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
  const stations=await(await fetch(root+'/api/v1/stations')).json();
  assert.equal(Object.keys(stations).length,116);
  const od={origin:stations.DI.coordinates,destination:stations.ADH.coordinates};
  for(const path of ['/api/route','/api/v1/route']) assert.ok((await(await post(path,od)).json()).legs.length);
  assert.equal((await post('/api/v2/plan',{...od,departureTime:30600,unexpected:true})).status,400);
  const result=await(await post('/api/v2/plan',{...od,departureTime:30600})).json();
  assert.ok(result.itineraries[0].routeCard);
  assert.ok(result.pricing.surgeModel);
  const quote=await(await post('/api/v2/fares/estimate',{kind:'bus',operator:'BEST',ac:true,distanceKm:50.1,concession:true})).json();
  assert.equal(quote.fare,35);
  const event={type:'suspension',line:'Central',start:0,end:3600,stops:[]};
  assert.equal((await post('/api/v2/disruptions',{events:[event]})).status,200);
  assert.deepEqual((await(await fetch(root+'/api/v2/disruptions')).json()).events,[event]);
  assert.equal((await post('/api/v2/telemetry/delay',{trip:'missing',stopIndex:0,seconds:60})).status,400);
  assert.equal((await post('/api/v2/telemetry/delay',{trip:'W-SLOW-DN-0800',stopIndex:0,seconds:60})).status,200);
});

test('in-process v2 query cannot use fetch or open a network socket',t=>{
  const sockets=t.mock.method(require('node:net').Socket.prototype,'connect',()=>{throw Error('outbound socket');});
  const fetch=t.mock.method(globalThis,'fetch',()=>{throw Error('outbound fetch');});
  const stations=require('../data/stations.json');
  const table=require('../core/timetable').legacySchedule(stations,require('../data/trains.json'));
  const planner=new (require('../core/planner').Planner)(table,new (require('../core/roads').RoadRouter)());
  assert.ok(planner.plan({origin:stations.DI.coordinates,destination:stations.ADH.coordinates,departureTime:30600}).length);
  assert.equal(sockets.mock.callCount()+fetch.mock.callCount(),0);
});

test('web route summaries include zero and paid street fares and reject invalid coordinates', async t => {
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = {lat: 19.187, lng: 72.975};
  const post = lat => fetch(`http://127.0.0.1:${server.address().port}/api/route`, {
    method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({origin, destination: {lat, lng: origin.lng}})
  });
  for (const lat of [19.188, 19.205]) {
    const result = await (await post(lat)).json();
    assert.equal(result.total_fare_base, result.legs[0].fare);
    assert.equal(result.total_fare_display, '₹' + result.total_fare_base);
    assert.equal(result.total_fare_base === 0, lat === 19.188);
    assert.ok(result.total_duration_mins > 0 && result.total_distance_km > 0);
  }
  assert.equal((await post('invalid')).status, 400);
});

test('v2 web simulations are request-local and price comparisons respect the pass input',async t=>{
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  t.after(()=>server.close());
  const url='http://127.0.0.1:'+server.address().port+'/api/v2/';
  const current=async()=> (await fetch(url+'disruptions')).json();
  const before=await current();
  const q={origin:{lat:19.2188,lng:73.0901},destination:{lat:19.119,lng:72.843},departureTime:30600};
  const post=opts=>fetch(url+'plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...q,...opts})});
  for(const invalid of [{monthlyPass:-1},{monsoon:'true'},{sundayBlock:1}])assert.equal((await post(invalid)).status,400);
  const flood=await(await post({monsoon:true,monthlyPass:500})).json();
  assert.equal(flood.timetable,'generated');
  assert.equal(flood.pricing.passPerRide,10);
  assert.ok(flood.pricing.surgeModel.fare<=1.5*flood.pricing.base);
  assert.ok(flood.itineraries.every(i=>i.legs.every(l=>l.to!=='DR')));
  assert.ok(flood.itineraries.some(i=>i.legs.some(l=>l.mode==='metro')));
  const normal=await(await post({})).json();
  assert.ok(normal.itineraries.some(i=>i.legs.some(l=>l.to==='DR')));
  assert.deepEqual(await current(),before);
});
