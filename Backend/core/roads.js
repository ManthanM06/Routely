const fs = require('node:fs');
const v8 = require('node:v8');
const KDBush = require('kdbush').default;
const rad = Math.PI / 180;
const flags = { walk:1, motor:2, autoBan:4, arterial:8, oneWay:16, sidewalk:32, stairs:64, flood:128 };
function meters(a,b) {
  const h = Math.sin((a.lat-b.lat)*rad/2)**2 + Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((a.lng-b.lng)*rad/2)**2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1,h)));
}
class SpatialIndex {
  constructor(points) {
    this.points = points;
    this.index = new KDBush(points.length);
    for (const p of points) this.index.add(p.lng,p.lat);
    this.index.finish();
  }
  nearest(p,k=1) {
    if (!this.points.length) return [];
    let radius = 100;
    for (;;) {
      const dy = radius / 111000;
      const dx = dy / Math.max(.001,Math.cos(Math.min(89.99,Math.abs(p.lat)+dy)*rad));
      const candidates = this.index.range(p.lng-dx,p.lat-dy,p.lng+dx,p.lat+dy)
        .map(id=>({id,d:meters(p,this.points[id])})).filter(n=>n.d<=radius)
        .sort((a,b)=>a.d-b.d || a.id-b.id);
      if (candidates.length >= Math.min(k,this.points.length)) return candidates.slice(0,k);
      radius *= 2;
    }
  }
}
function csr(points, edges) {
  edges.sort((a,b)=>a.from-b.from || a.to-b.to);
  const headOffsets = new Uint32Array(points.length+1);
  for (const e of edges) headOffsets[e.from+1]++;
  for (let i=1;i<headOffsets.length;i++) headOffsets[i]+=headOffsets[i-1];
  return {headOffsets,coords:Float32Array.from(points.flatMap(p=>[p.lng,p.lat])),
    edgeTarget:Uint32Array.from(edges,e=>e.to),edgeDistMeters:Uint16Array.from(edges,e=>{
      const d=Math.ceil(meters(points[e.from],points[e.to]));
      if(d>65535) throw new RangeError('Split road segment before compilation');
      return d;
    }), edgeMetaBitmask:Uint16Array.from(edges,e=>e.flags),
    dynamicWeight:Float32Array.from(edges,e=>e.flags & flags.arterial ? 1.5 : 1)};
}
function south(p) {
  // Approximate city boundary south of the Bandra/Sion approaches.
  return p.lat<19.045 && p.lat>18.88 && p.lng>72.77 && p.lng<72.89;
}
class RoadRouter {
  constructor(graph) {
    this.graph=graph;
    if (!graph) { console.warn('Road binary absent: using offline geometric estimates'); return; }
    const points=[];
    this.incoming=[];
    for(let i=0;i<graph.coords.length;i+=2) {
      points.push({lng:graph.coords[i],lat:graph.coords[i+1]});
      this.incoming.push([]);
    }
    this.index=new SpatialIndex(points);
    for(let u=0;u<points.length;u++)
      for(let e=graph.headOffsets[u];e<graph.headOffsets[u+1];e++) this.incoming[graph.edgeTarget[e]].push([u,e]);
  }
  static load(file) {
    return new RoadRouter(fs.existsSync(file) ? v8.deserialize(fs.readFileSync(file)) : null);
  }
  route(start,end,mode,hour=12) {
    const walk=mode==='walk', auto=mode.startsWith('auto');
    if(auto && (south(start)||south(end))) return null;
    const speed=walk?5:hour>=7&&hour<11?18.5:hour>=17&&hour<21?16.9:20.8;
    const result=(coords,d,w)=>({success:!!this.graph,isFallback:!this.graph,mode,
      geometry:{type:'LineString',coordinates:coords.map(p=>[p.lng,p.lat])},distance_km:d/1000,duration_mins:w*.06/speed});
    if(!this.graph) return result([start,end],meters(start,end),meters(start,end));
    const a=this.index.nearest(start)[0], b=this.index.nearest(end)[0];
    if(!a || !b) return null;
    const g=this.graph, pts=this.index.points;
    const side=(id)=>({cost:new Map([[id,0]]),parent:new Map(),open:new Set([id])});
    const sides=[side(a.id),side(b.id)];
    let best=Infinity,meeting;
    for (;;) {
      let chosen,dir,bound=Infinity;
      for (let s=0;s<2;s++) for(const u of sides[s].open) {
        const estimate=sides[s].cost.get(u)+meters(pts[u],pts[s?a.id:b.id])*.999;
        if(estimate<bound){bound=estimate;chosen=u;dir=s;}
      }
      if(chosen===undefined || bound>=best) break;
      const here=sides[dir], other=sides[1-dir];
      here.open.delete(chosen);
      const relax=(v,e)=>{
        const mask=g.edgeMetaBitmask[e];
        if(!(mask & (walk?flags.walk:flags.motor)) || (auto && mask & flags.autoBan)) return;
        const cost=here.cost.get(chosen)+g.edgeDistMeters[e]*(walk?1:g.dynamicWeight[e]);
        if(cost >= (here.cost.get(v)??Infinity)) return;
        here.cost.set(v,cost); here.parent.set(v,[chosen,e]); here.open.add(v);
        const joined=cost+(other.cost.get(v)??Infinity);
        if(joined<best){best=joined;meeting=v;}
      };
      if(dir) for(const [v,e] of this.incoming[chosen]) relax(v,e);
      else for(let e=g.headOffsets[chosen];e<g.headOffsets[chosen+1];e++) relax(g.edgeTarget[e],e);
    }
    if(a.id===b.id){best=0;meeting=a.id;}
    if(meeting===undefined) return null;
    let distance=a.d+b.d;
    const paths=sides.map(side=>{
      let u=meeting; const ids=[];
      while(side.parent.has(u)){const [v,e]=side.parent.get(u);ids.push(v);distance+=g.edgeDistMeters[e];u=v;}
      return ids;
    });
    return result([start,...[...paths[0].reverse(),meeting,...paths[1]].map(i=>pts[i]),end],distance,best+a.d+b.d);
  }
}
module.exports={RoadRouter,SpatialIndex,csr,meters,flags,south};
