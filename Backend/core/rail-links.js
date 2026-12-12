const { meters } = require('./roads');
const stations = require('../data/stations.json');
const track = require('../data/track-km.json');

// Seconds include dwell at intermediate stations. Calibrated corridor lengths
// include track curvature. Unmeasured links use a documented 8% detour estimate.
const corridors = [
  ['TNA KLVA MBQ DIVA KOPR DI', [2.6,4.4,3.4,5.0,1.1], [210,300,270,360,150]],
  ['TNA AIRL RABE GNSL', [5.6,2.9,2.5], [390,240,180]],
];
const links = new Map();
const key = (a,b) => [a,b].sort().join('/');
for (const [sequence, distances, times] of corridors) {
  const stops = sequence.split(' ');
  distances.forEach((km,i) => links.set(key(stops[i],stops[i+1]), {km, seconds:times[i]}));
}
links.set(key('TNA','DIVA'), {km:10.4,seconds:480});
links.set(key('DIVA','DI'), {km:6.1,seconds:270});

const slowPatterns = require('../data/trains.json')
  .filter(train => train.train_type === 'slow')
  .map(train => train.stations_halted);
function segment(a,b) {
  return links.get(key(a,b))?.km ?? track[key(a,b)] ?? meters(stations[a].coordinates,stations[b].coordinates) * 0.00108;
}
function railLink(a,b,type) {
  const measured = links.get(key(a,b));
  if (measured) return measured;
  const fast = type === 'fast';
  const local = fast && slowPatterns.find(stops => stops.includes(a) && stops.includes(b));
  let km = segment(a,b);
  if (local && !track[key(a,b)]) {
    const start = local.indexOf(a), end = local.indexOf(b);
    km = 0;
    for (let i = Math.min(start,end); i < Math.max(start,end); i++) km += segment(local[i],local[i+1]);
  }
  // Approximate commercial speed, including a minimum dwell/acceleration period.
  const seconds = Math.round(45 + km * 3600 / (fast ? 65 : 48));
  return {km:Math.round(km*1000)/1000, seconds};
}
module.exports = {railLink};
