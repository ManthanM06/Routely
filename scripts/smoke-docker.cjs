// Run from the host with Node 24, or via the backend image on the Compose network.
const assert = require('node:assert/strict');
const [web = 'http://127.0.0.1:5173', api = 'http://127.0.0.1:3000', expected] = process.argv.slice(2);
const journey = {
  origin: {lat: 19.227797, lng: 73.082439},
  destination: {lat: 19.120171, lng: 72.998203},
  departureTime: 30600,
  persona: 'daily_commuter',
};

async function request(url, body) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(30000),
    ...(body && {method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body)}),
  });
  assert.equal(res.status, 200, url + ' returned ' + res.status);
  return res;
}

async function smoke() {
  const home = await (await request(web + '/')).text();
  assert.match(home, /TranzMetMMR/);
  for (const path of ['/explore', '/lines', '/about']) {
    assert.equal(await (await request(web + path)).text(), home, 'SPA fallback failed on ' + path);
  }
  const asset = home.match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
  assert.ok(asset, 'Missing production bundle');
  const script = await (await request(web + asset)).text();
  assert.match(script, /\/api\/v2\/plan/);
  assert.doesNotMatch(script, /localhost:3000/);
  const stations = await (await request(web + '/api/stations')).json();
  assert.ok(stations.DI && stations.TNA && stations.GNSL);
  const events = await (await request(api + '/api/v2/disruptions')).json();
  assert.ok(Array.isArray(events.events));
  const path = '/api/v2/plan';
  const plan = await (await request(web + path, journey)).json();
  const direct = await (await request(api + path, journey)).json();
  assert.deepEqual(plan, direct, 'Proxy and direct planner responses differ');
  const routes = plan.itineraries;
  assert.ok(routes.length > 1 && routes.every(r => r.legs.length && r.arrivalTime > journey.departureTime &&
    [r.monetaryFare, r.transfers, r.physicalExertion].every(Number.isFinite)));
  const walk = routes.find(r => r.monetaryFare === 10 && r.legs.some(l => l.to === 'GNSL'));
  assert.ok(walk, 'Missing ₹10 through-ticket');
  const [central, trans] = walk.legs.filter(l => l.trip);
  assert.deepEqual([central.from, central.to, trans.from, trans.to], ['DI','TNA','TNA','GNSL']);
  assert.equal(central.boardingPlatform.label, 'PF 5');
  assert.equal(central.alightingPlatform.label, 'PF 5');
  assert.equal(trans.boardingPlatform.label, 'PF 9 / 10');
  assert.match(trans.transferHint, /FOB.*Kopri/);
  assert.equal(trans.alightingPlatform.label, 'PF 1');
  assert.equal(trans.alightingPlatform.exitSide, 'right');
  if (expected) assert.equal(plan.pricingDistanceBasis, expected);
  console.log('PASS SPA, assets, station lookup, direct and proxied planning, platforms and transfer');
  console.log(plan.pricingDistanceBasis, routes.length, 'routes;', walk.routeCard);
}
smoke().catch(error => { console.error(error); process.exitCode = 1; });
