const fs = require('node:fs');
const {Writable} = require('node:stream');
const {pipeline} = require('node:stream/promises');
const v8 = require('node:v8');
const parse = require('osm-pbf-parser');
const {csr,flags,south} = require('./roads');
function compile(nodes,ways) {
  const points=[],edges=[],ids=new Map();
  function index(id) {
    if(!ids.has(id)){ids.set(id,points.length);points.push(nodes.get(id));}
    return ids.get(id);
  }
  for(const {tags,refs} of ways) {
    if(!tags.highway || ['construction','proposed'].includes(tags.highway) || ['private','no'].includes(tags.access)) continue;
    const walk=!['motorway','motorway_link'].includes(tags.highway) && tags.foot!=='no';
    const motor=!['footway','steps','pedestrian','cycleway','path','bridleway'].includes(tags.highway) && tags.motor_vehicle!=='no';
    const direction=tags.oneway==='-1'?-1:['yes','1','true'].includes(tags.oneway)||tags.junction==='roundabout'?1:0;
    const classes = ['motorway','trunk','primary','secondary','tertiary','residential','service','footway','steps','path'];
    let meta=((classes.indexOf(tags.highway)+1)<<8) | (direction?flags.oneWay:0);
    if(['primary','secondary','trunk'].includes(tags.highway)) meta|=flags.arterial;
    if(tags.sidewalk && tags.sidewalk!=='no') meta|=flags.sidewalk;
    if(tags.highway==='steps') meta|=flags.stairs;
    if(tags.flood_prone==='yes'||tags.ford==='yes') meta|=flags.flood;
    for(let i=1;i<refs.length;i++) {
      if(!nodes.has(refs[i-1])||!nodes.has(refs[i])) continue;
      const a=index(refs[i-1]),b=index(refs[i]);
      const ban=south(points[a])||south(points[b])?flags.autoBan:0;
      for(const [from,to,dir] of [[a,b,1],[b,a,-1]]) {
        const access=(walk?flags.walk:0)|(motor&&direction!==-dir?flags.motor:0);
        if(access) edges.push({from,to,flags:meta|ban|access});
      }
    }
  }
  return csr(points,edges);
}
async function compilePbf(file,output) {
  const nodes=new Map(),ways=[];
  await pipeline(fs.createReadStream(file),parse(),new Writable({objectMode:true, write(batch, encoding, done) {
    for(const item of batch) {
      if(item.type==='node') nodes.set(item.id,{lat:item.lat,lng:item.lon});
      else if(item.type==='way' && item.tags?.highway) ways.push(item);
    }
    done();
  }}));
  fs.writeFileSync(output,v8.serialize(compile(nodes,ways)));
}
if(require.main===module) compilePbf(...process.argv.slice(2)).catch(error=>{ console.error(error);process.exitCode=1; });
module.exports={compile,compilePbf};
