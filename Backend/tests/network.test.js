const test = require('node:test');
const assert = require('node:assert/strict');
const { RoadRouter, csr, flags } = require('../core/roads');
const { railLink } = require('../core/rail-links');
const { audit } = require('../scripts/audit-network');

test('station access bypasses an exact island pin and rejects remote points', () => {
  const points = [0,1,2,3,4].map(i => ({lat:19+i/10000, lng:73}));
  const edges = [[0,1],[2,3],[3,4]].flatMap(([a,b]) => [
    {from:a,to:b,flags:flags.walk},{from:b,to:a,flags:flags.walk}
  ]);
  const roads = new RoadRouter(csr(points, edges));
  assert.equal(roads.walkNetwork.size, 3);
  assert.equal(roads.stationSnap(points[0]).id, 2);
  const report = audit(roads, {A:points[0], B:points[1]},
    {A:{coordinates:points[0]}, B:{coordinates:{lat:20,lng:73}}}, []);
  assert.deepEqual(report.disconnected,['B']);
  assert.deepEqual(report.misplaced,['B']);
});

test('corridor chainage and running time include intermediate track', () => {
  for (const [path,type,distance,seconds] of [
    ['DI DIVA TNA','fast',16.5,750],
    ['DI KOPR DIVA MBQ KLVA TNA','slow',16.5,1290],
    ['TNA AIRL RABE GNSL','slow',11,810]
  ]) {
    const ids = path.split(' ');
    const links = ids.slice(1).map((to,i) => railLink(ids[i],to,type));
    assert.equal(links.reduce((sum,l) => sum+l.seconds,0),seconds);
    assert.ok(Math.abs(links.reduce((sum,l) => sum+l.km,0)-distance) < .001);
  }
});

test('all bundled stations and service links pass the offline reference audit', () => {
  const reference = require('../data/station-reference.json');
  const points = Object.values(reference);
  // The CLI checks the real road graph. Here connect the stations via short
  // interpolated edges to exercise the same audit without a regional download.
  const nodes = [points[0]], edges = [];
  for (const point of points.slice(1)) {
    const start = nodes.at(-1);
    for (let n=1; n<=5; n++) {
      const i = nodes.length;
      nodes.push({lat:start.lat+(point.lat-start.lat)*n/5,lng:start.lng+(point.lng-start.lng)*n/5});
      edges.push({from:i-1,to:i,flags:flags.walk},{from:i,to:i-1,flags:flags.walk});
    }
  }
  const roads = new RoadRouter(csr(nodes,edges));
  const report = audit(roads, reference);
  assert.equal(report.stations,116);
  assert.ok(report.directedLinks > 200);
  for (const key of ['misplaced','disconnected','anomalies']) assert.deepEqual(report[key],[]);
});
