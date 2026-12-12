const fs = require('node:fs');
const v8 = require('node:v8');
const KDBush = require('kdbush').default;
const profile=require('../config/road-profile.mmr.json');
const TinyQueue = require('tinyqueue').default;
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
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) throw new RangeError('Invalid coordinates');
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
    dynamicWeight:Float32Array.from(edges,e=>e.flags & flags.arterial ? profile.arterialMultiplier : 1)};
}
function south(p) {
  let inside=false;
  const ring=profile.autoExclusionPolygon;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [xi,yi]=ring[i],[xj,yj]=ring[j];
    if((yi>p.lat)!==(yj>p.lat) && p.lng<(xj-xi)*(p.lat-yi)/(yj-yi)+xi) inside=!inside;
  }
  return inside;
}
class RoadRouter {
  constructor(graph) {
    this.graph=graph;
    if (!graph) { console.warn('Road binary absent: using offline geometric estimates'); return; }
    const points=[];

    for(let i=0;i<graph.coords.length;i+=2) {
      points.push({lng:graph.coords[i],lat:graph.coords[i+1]});

    }
    this.index=new SpatialIndex(points);
    // Reverse CSR retains the original edge index for direction and mode checks.
    const {headOffsets, edgeTarget} = graph;
    const offsets = new Uint32Array(headOffsets.length);
    const sources = new Uint32Array(edgeTarget.length);
    const edges = new Uint32Array(edgeTarget.length);
    for (const target of edgeTarget) offsets[target+1]++;
    for (let i=1; i<offsets.length; i++) offsets[i] += offsets[i-1];
    const cursor = offsets.slice();
    for (let u=0; u<points.length; u++) {
      for (let e=headOffsets[u]; e<headOffsets[u+1]; e++) {
        const position = cursor[edgeTarget[e]]++;
        sources[position] = u;
        edges[position] = e;
      }
    }
    this.incoming = {offsets, sources, edges};
    this.walkNetwork = this.components('walk', edge => graph.edgeMetaBitmask[edge] & flags.walk);
  }
  forIncoming(id, visit) {
    const {offsets, sources, edges} = this.incoming;
    for (let i=offsets[id]; i<offsets[id+1]; i++) visit(sources[i], edges[i]);
  }
  static load(file) {
    return new RoadRouter(fs.existsSync(file) ? v8.deserialize(fs.readFileSync(file)) : null);
  }
  // Label weak components once per access profile. Direction is enforced during A*.
  components(profileKey, usable) {
    this.componentCache ??= new Map();
    if (this.componentCache.has(profileKey)) return this.componentCache.get(profileKey);
    const {headOffsets, edgeTarget} = this.graph;
    const labels = new Uint32Array(headOffsets.length-1);
    const stack = [];
    let largest = 0, size = 0;
    for (let root = 0; root < labels.length; root++) {
      if (labels[root]) continue;
      let count = 0;
      labels[root] = root + 1;
      stack.push(root);
      const visit = (id, edge) => {
        if (labels[id] || !usable(edge)) return;
        labels[id] = root + 1;
        stack.push(id);
      };
      while (stack.length) {
        const id = stack.pop();
        count++;
        for (let e = headOffsets[id]; e < headOffsets[id + 1]; e++) visit(edgeTarget[e], e);
        this.forIncoming(id, visit);
      }
      if (count > size) {
        size = count;
        largest = root + 1;
      }
    }
    const components = {labels, largest, size};
    this.componentCache.set(profileKey, components);
    return components;
  }

  snap(point, network, usable, inbound) {
    const station = point.station === true;
    const maxDistance = station ? 500 : 250;
    const {labels, largest} = network;
    const {headOffsets} = this.graph;
    // Search within a bounded area even when an island contains many nearby vertices.
    const radius = maxDistance / 100000;
    let closest = null;
    for (const id of this.index.index.range(point.lng-radius, point.lat-radius, point.lng+radius, point.lat+radius)) {
      if (labels[id] !== largest) continue;
      const d = meters(point, this.index.points[id]);
      if (d > maxDistance || (closest && closest.d <= d)) continue;
      let accessible = false;
      if (inbound) this.forIncoming(id, (_,edge) => { accessible ||= usable(edge); });
      else {
        for (let edge = headOffsets[id]; edge < headOffsets[id+1]; edge++) {
          if (usable(edge)) { accessible = true; break; }
        }
      }
      if (!accessible && d < 1 && !station) return null;
      if (accessible) closest = {id, d};
    }
    return closest;
  }

  stationSnap(point, inbound = false) {
    return this.snap({...point, station:true}, this.walkNetwork, e => this.graph.edgeMetaBitmask[e] & flags.walk, inbound);
  }

  route(start,end,mode,hour=12) {
    const walk=mode==='walk', auto=mode.startsWith('auto');
    if(auto && (south(start)||south(end))) return null;
    const speed=walk?profile.walkKmh:hour>=profile.am.start&&hour<profile.am.end?profile.am.kmh:hour>=profile.pm.start&&hour<profile.pm.end?profile.pm.kmh:profile.motorKmh;
    const result=(coords,d,w)=>({success:!!this.graph,isFallback:!this.graph,mode,
      geometry:{type:'LineString',coordinates:coords.map(p=>[p.lng,p.lat])},distance_km:d/1000,duration_mins:w*.06/speed});
    if (start.lat === end.lat && start.lng === end.lng) return result([start,end], 0, 0);
    if(!this.graph) return result([start,end],meters(start,end),meters(start,end));
    const usable=e=>{
      const mask=this.graph.edgeMetaBitmask[e];
      return (mask & (walk?flags.walk:flags.motor)) && !(auto && mask & flags.autoBan);
    };
    const network = this.components(walk ? 'walk' : auto ? 'auto' : 'cab', usable);
    const a = this.snap(start, network, usable, false);
    const b = this.snap(end, network, usable, true);
    if (!a || !b) return null;
    if (a.id === b.id) return result([start, this.index.points[a.id], end], a.d+b.d, a.d+b.d);
    const g=this.graph, pts=this.index.points;
    const queue = new TinyQueue([], (x, y) => x.bound - y.bound);
    const side = (id, dir, target) => {
      queue.push({id, dir, cost: 0, bound: 0});
      return {cost: new Map([[id, 0]]), parent: new Map(), target};
    };
    const sides = [side(a.id, 0, b.id), side(b.id, 1, a.id)];
    let best = Infinity, meeting;
    while (queue.length) {
      const {id: chosen, dir, cost: current, bound} = queue.pop();
      if (bound >= best) break;
      const here = sides[dir], other = sides[1-dir];
      if (current !== here.cost.get(chosen)) continue;
      const relax=(v,e)=>{
        const mask=g.edgeMetaBitmask[e];
        if(!(mask & (walk?flags.walk:flags.motor)) || (auto && mask & flags.autoBan)) return;
        const cost=here.cost.get(chosen)+g.edgeDistMeters[e]*(walk?1:g.dynamicWeight[e]);
        if(cost >= (here.cost.get(v)??Infinity)) return;
        here.cost.set(v,cost); here.parent.set(v,[chosen,e]); queue.push({
          id: v, dir, cost, bound: cost + meters(pts[v], pts[here.target]) * .999
        });
        const joined=cost+(other.cost.get(v)??Infinity);
        if(joined<best){best=joined;meeting=v;}
      };
      if(dir) this.forIncoming(chosen, relax);
      else for(let e=g.headOffsets[chosen];e<g.headOffsets[chosen+1];e++) relax(g.edgeTarget[e],e);
    }

    if(meeting===undefined) return null;
    let distance=a.d+b.d, sidewalkMeters=0;
    const paths=sides.map(side=>{
      let u=meeting; const ids=[];
      while(side.parent.has(u)){const [v,e]=side.parent.get(u);ids.push(v);distance+=g.edgeDistMeters[e];if(g.edgeMetaBitmask[e]&flags.sidewalk) sidewalkMeters+=g.edgeDistMeters[e];u=v;}
      return ids;
    });
    return {...result([start,...[...paths[0].reverse(),meeting,...paths[1]].map(i=>pts[i]),end],distance,best+a.d+b.d),sidewalkQuality:distance?sidewalkMeters/distance:1};
  }
}
module.exports={RoadRouter,SpatialIndex,csr,meters,flags,south};
