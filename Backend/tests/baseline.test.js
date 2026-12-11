const { test } = require('node:test');
const assert = require('node:assert/strict');
const stations = require('../data/stations.json');
const trains = require('../data/trains.json');
const Router = require('../router');
const router = new Router(stations, trains);

test('baseline network has 116 stations and 66 services', () => {
  assert.equal(Object.keys(stations).length, 116);
  assert.equal(trains.length, 66);
});

async function plan(t, from, to) {
  t.mock.method(globalThis, 'fetch', async () => { throw Error('offline fixture'); });
  return router.computeOptimalRoute(stations[from].coordinates, stations[to].coordinates, 'Fastest', true);
}

test('EX-001 Dombivli to Thakurli is a single street leg', async t => {
  const route = await plan(t, 'DI', 'THK');
  assert.equal(route.strategy, 'PURE_STREET_FALLBACK');
  assert.deepEqual(route.legs.map(leg => leg.type), ['street']);
});

test('EX-002 Kalyan to Thakurli arrives on a slow service', async t => {
  const route = await plan(t, 'KY', 'THK');
  const rail = route.legs.filter(leg => leg.type === 'rail');
  assert.equal(rail.length, 1);
  assert.equal(rail[0].train_type, 'slow');
  assert.deepEqual(rail[0].stops.map(stop => stop.id), ['KY', 'THK']);
});
