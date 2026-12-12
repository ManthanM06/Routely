const test=require('node:test'), assert=require('node:assert/strict');
const {compile}=require('../core/compile-roads');
const {RoadRouter,SpatialIndex,meters}=require('../core/roads');
const points=[{lat:19.1,lng:73},{lat:19.11,lng:73},{lat:19.12,lng:73}];
const nodes=new Map(points.map((p,i)=>[i,p]));
test('walk, auto and cab obey one-way access, peak speeds and auto restrictions',()=>{
  const roads=new RoadRouter(compile(nodes,[{refs:[0,1,2],tags:{highway:'primary',oneway:'yes'}}]));
  assert.ok(roads.route(points[2],points[0],'walk'));
  assert.equal(roads.route(points[2],points[0],'cab'),null);
  const day=roads.route(points[0],points[2],'auto',12);
  assert.ok(roads.route(points[0],points[2],'cab',18).duration_mins > day.duration_mins);
  assert.equal(roads.route({lat:18.95,lng:72.83},points[0],'auto'),null);
});
test('indexed nearest matches brute force',()=>{
  const idx=new SpatialIndex(points);
  for(let i=0;i<20;i++){
    const p={lat:19.09+i*.002,lng:73.001};
    assert.deepEqual(idx.nearest(p,2).map(x=>x.id),points.map((q,id)=>({id,d:meters(p,q)})).sort((a,b)=>a.d-b.d).slice(0,2).map(x=>x.id));
  }
});
test('legacy query makes zero outbound network calls',async t=>{
  const net=t.mock.method(require('node:net').Socket.prototype,'connect',()=>{throw Error('network');});
  const fetch=t.mock.method(globalThis,'fetch',()=>{throw Error('network');});
  const Router=require('../router');
  const r=new Router(require('../data/stations.json'),require('../data/trains.json'));
  await r.computeOptimalRoute(points[0], points[1]);
  assert.equal(fetch.mock.callCount()+net.mock.callCount(),0);
});

test('address pins can reach the connected street beside an isolated driveway', () => {
  const points = [
    {lat:19.12, lng:73}, {lat:19.1201, lng:73},
    {lat:19.12, lng:73.0004}, {lat:19.12, lng:73.008}, {lat:19.12, lng:73.009}
  ];
  const graph = compile(new Map(points.entries()), [[0,1],[2,3,4]].map(refs => ({
    refs, tags:{highway:'residential'}
  })));
  const roads = new RoadRouter(graph);
  const pin = {lat:19.12005, lng:73};
  for (const mode of ['walk','auto','cab']) {
    const path = roads.route(pin,points[3],mode);
    assert.ok(path.distance_km > 0.75);
    assert.deepEqual(path.geometry.coordinates[0],[pin.lng,pin.lat]);
    assert.deepEqual(path.geometry.coordinates.at(-1),[points[3].lng,points[3].lat]);
    assert.equal(roads.route(pin,{lat:19.2,lng:73},mode),null);
  }
});

test('door-to-door journey uses the next reachable station when the closest is disconnected', async () => {
  const Router = require('../router');
  const stations = require('../data/stations.json');
  const router = new Router(stations, require('../data/trains.json'));
  const origin = {lat:19.227797,lng:73.082439};
  const destination = {lat:19.120171,lng:72.998203};
  const points = [origin, stations.DI.coordinates, stations.GNSL.coordinates, destination, stations.RABE.coordinates];
  const build = exit => new RoadRouter(compile(new Map(points.entries()), [
    {refs:[0,1], tags:{highway:'residential'}},
    {refs:[1,exit], tags:{highway:'residential'}},
    {refs:[exit,3], tags:{highway:'residential'}}
  ]));
  for (const [exit, code] of [[2,'GNSL'],[4,'RABE']]) {
    router.roads = build(exit);
    const {legs} = await router.computeOptimalRoute(origin,destination);
    assert.equal(legs[0].type,'street');
    assert.equal(legs[1].stops[0].id,'DI');
    assert.equal(legs.at(-2).stops.at(-1).id,code);
    assert.equal(legs.at(-1).type,'street');
    assert.deepEqual(legs.at(-1).geometry.coordinates.at(-1),[destination.lng,destination.lat]);
  }
});
