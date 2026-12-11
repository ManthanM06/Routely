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
