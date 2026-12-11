const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {execFileSync} = require('node:child_process');
test('offline compiler orders stops, retains service days and reproduces artifact bytes', t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(),'transit-fixture-'));
  t.after(() => fs.rmSync(tmp,{recursive:true,force:true}));
  const file = path.join(tmp,'feed.json');
  const args = [path.resolve(__dirname,'../../scripts/compile-transit.py'),path.join(__dirname,'fixtures/gtfs'),'fixture',file];
  execFileSync('python3',args);
  const first = fs.readFileSync(file,'utf8');
  execFileSync('python3',args);
  assert.equal(fs.readFileSync(file,'utf8'),first);
  const {trips,metadata} = JSON.parse(first);
  assert.equal(metadata.calendar.weekday.sunday,'0');
  assert.deepEqual(trips[0].times.map(row=>row[0]),['A','B']);
  assert.equal(trips[0].times[0][1],'25:00:00');
});

test('merged rail and metro feeds get namespaced stops and local interchange shortcuts',()=>{
  const feed=(namespace,type)=>({metadata:{namespace,calendar:{},stops:{A:{stop_id:'A',stop_name:'Dadar',stop_lat:19.01,stop_lon:72.84},
    B:{stop_id:'B',stop_name:'Terminal',stop_lat:19.10,stop_lon:72.85}},routes:{R:{route_type:type,route_short_name:'3'}}},
    trips:[{trip_id:'T',route_id:'R',times:[['A','08:30','08:30'],['B','08:45','08:45']]}]});
  const t=require('../core/timetable').fromFeeds([feed('CR','2'),feed('Aqua','1')]);
  assert.deepEqual(t.stops.map(s=>s.id),['CR:A','CR:B','Aqua:A','Aqua:B']);
  assert.ok(t.shortcuts[0].some(e=>e.to===2));
  assert.ok(t.routes.some(r=>r.trips[0].type==='metro'));
});
