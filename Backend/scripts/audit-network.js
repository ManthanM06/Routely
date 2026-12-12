const fs = require('node:fs');
const path = require('node:path');
const { RoadRouter, meters } = require('../core/roads');
const { railLink } = require('../core/rail-links');
const stations = require('../data/stations.json');
const trains = require('../data/trains.json');

function audit(roads, reference, network = stations, services = trains) {
  const disconnected = [], misplaced = [], anomalies = [], checked = new Set();
  let maxAccessMeters = 0;
  for (const [code, station] of Object.entries(network)) {
    const point = station.coordinates;
    const verified = reference[code];
    if (!verified || !(meters(point,verified) <= 150)) misplaced.push(code);
    const snaps = [roads.stationSnap(point), roads.stationSnap(point,true)];
    if (snaps.some(snap => !snap || roads.walkNetwork.labels[snap.id] !== roads.walkNetwork.largest)) {
      disconnected.push(code);
    } else {
      maxAccessMeters = Math.max(maxAccessMeters, ...snaps.map(s => s.d));
    }
  }
  for (const train of services) {
    const stops = train.stations_halted;
    for (let i=1; i<stops.length; i++) {
      const a = stops[i-1], b = stops[i];
      const key = [a,b,train.train_type].join('/');
      if (checked.has(key)) continue;
      checked.add(key);
      if (!network[a] || !network[b] || a === b) {
        anomalies.push({key, error:'Missing or repeated stop'});
        continue;
      }
      const {km,seconds} = railLink(a,b,train.train_type);
      const kph = km * 3600 / seconds;
      const direct = meters(network[a].coordinates,network[b].coordinates)/1000;
      if (!(kph >= 8 && kph <= 100 && km >= direct * 0.95 && km < direct * 2.5)) {
        anomalies.push({key,km,seconds,kph,direct});
      }
    }
  }
  return {stations:Object.keys(network).length, directedLinks:checked.size,
    lccVertices:roads.walkNetwork.size, maxAccessMeters:Math.ceil(maxAccessMeters),
    disconnected, misplaced, anomalies};
}

if (require.main === module) {
  const root = path.resolve(__dirname,'..');
  const envFile = path.join(root,'.env.local');
  if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
  const binary = process.argv[2] || process.env.MMR_ROADS || path.join(root,'data/roads.bin');
  if (!fs.existsSync(binary)) throw Error('Network audit requires a compiled road graph');
  const report = audit(RoadRouter.load(binary),require('../data/station-reference.json'));
  console.log(JSON.stringify(report,null,2));
  if (report.disconnected.length || report.misplaced.length || report.anomalies.length) process.exitCode = 1;
}
module.exports = {audit};
