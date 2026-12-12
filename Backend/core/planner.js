const {meters}=require('./roads');
const {meteredFare,shareAutoFare}=require('./tariffs');
const {charge,linkKm,canReplace}=require('./tickets');
const criteria=['arrivalTime','monetaryFare','transfers','physicalExertion'];
function dominates(a,b){return criteria.every(k=>a[k]<=b[k]);}
function insert(bag,label,compatible=()=>true){
  if(bag.some(old=>compatible(old,label) && dominates(old,label))) return false;
  for(let i=bag.length-1;i>=0;i--) if(compatible(label,bag[i]) && dominates(label,bag[i])) bag.splice(i,1);
  bag.push(label);return true;
}
function extend(label,leg){
  return {arrivalTime:leg.end,monetaryFare:Math.round((label.monetaryFare+leg.fare)*100)/100,
    transfers:label.transfers+(leg.change?1:0),physicalExertion:label.physicalExertion+(leg.exertion||0),legs:[...label.legs,leg]};
}
class Planner {
  constructor(table,roads){this.table=table;this.roads=roads;}
  plan({origin,destination,departureTime,k=3,maxBoardings=4,date},overlay={}) {
    const table=this.table,front=[],base={arrivalTime:departureTime,monetaryFare:0,transfers:0,physicalExertion:0,legs:[]};
    const street=(label,start,end,mode,feeder=false)=>{
      const hour=Math.floor(label.arrivalTime/3600)%24;
      const road=this.roads.route(start,end,mode,hour);
      if(!road) return null;
      const d=road.distance_km;
      let fare=0;
      if(mode==='auto-sharing') fare=shareAutoFare({distanceKm:d,corridorActive:feeder && hour>=6 && hour<23,autoAllowed:true});
      else if(mode!=='walk') fare=meteredFare({mode:mode==='auto'?'auto':'taxi',distanceKm:d,localHour:hour});
      if(fare===null) return null;
      return extend(label,{mode,start:label.arrivalTime,end:label.arrivalTime+Math.ceil(road.duration_mins*60),fare,
        distanceKm:d,geometry:road.geometry,sidewalkQuality:road.sidewalkQuality,exertion:mode==='walk'?d*1000:0});
    };
    for(const mode of ['walk','auto','cab']){const l=street(base,origin,destination,mode);if(l) insert(front,l);}
    let previous=new Map();
    const put=(bags,id,label)=>{if(!bags.has(id))bags.set(id,[]);return insert(bags.get(id),label,canReplace);};
    for(const {id} of table.index.nearest(origin,k)) {
      const stop=table.stops[id];
      for(const mode of ['walk','auto-sharing','auto']) {
        const l=street(base,origin,stop,mode,stop.feeder);
        if(l) put(previous,id,l);
      }
    }
    const exit=new Set(table.index.nearest(destination,k).map(s=>s.id));
    for(let round=1;round<=maxBoardings && previous.size;round++){
      const next=new Map();
      for(const route of table.routes) for(const trip of route.trips){
        if(date && trip.calendar){
          const day=date.replaceAll('-',''),weekday=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'][new Date(date+'T00:00:00Z').getUTCDay()];
          if(day<trip.calendar.start_date||day>trip.calendar.end_date||trip.calendar[weekday]!=='1') continue;
        }
        const seq=route.seq;
        for(let i=0;i<seq.length-1;i++){
          const boarding=previous.get(seq[i]);
          if(!boarding) continue;
          const state=overlay.state?.(trip,i,seq,table,date)||{};
          if(state.skipped || state.closed) continue;
          const depart=table.departures[trip.offset+i]+(state.delay||0);
          let distance=0;
          for(let j=i+1;j<seq.length;j++){
            const event=overlay.state?.(trip,j,seq,table,date)||{};
            if(event.closed) break;
            const a=table.stops[seq[j-1]],b=table.stops[seq[j]];
            distance+=linkKm(a,b,trip);
            if(event.skipped) continue;
            const end=table.arrivals[trip.offset+j]+(event.delay||0);
            const codes=seq.slice(i,j+1).map(id=>table.stops[id].id);
            for(const l of boarding){
              if(l.arrivalTime>depart || end<depart) continue;
              const ticket=charge(l.ticket,trip,table.stops[seq[i]],b,distance,codes);
              const ride=extend(l,{mode:trip.type,direction:trip.direction,load:trip.load,line:trip.line,trip:trip.id,from:table.stops[seq[i]].id,to:b.id,start:depart,end,distanceKm:distance,fare:ticket.fare,fareConfidence:ticket.fareConfidence,change:round>1});
              ride.ticket=ticket.ticket;
              if(!front.some(d=>dominates(d,ride))) put(next,seq[j],ride);
            }
          }
        }
      }
      const queue=[...next].flatMap(([id,bag])=>bag.map(l=>[id,l]));
      for(let pos=0;pos<queue.length;pos++){
        const [id,l]=queue[pos];
        for(const e of table.shortcuts[id]){
          const transfer=extend(l,{...e,mode:'transfer',start:l.arrivalTime,end:l.arrivalTime+e.seconds,fare:0,exertion:e.meters});
          transfer.ticket=l.ticket;
          if(put(next,e.to,transfer))queue.push([e.to,transfer]);
        }
      }
      for(const id of exit) for(const l of next.get(id)||[]) for(const mode of ['walk','auto','cab']){
        const candidate=street(l,table.stops[id],destination,mode);
        if(candidate)insert(front,candidate);
      }
      previous=next;
    }
    return front;
  }
}
module.exports={Planner,dominates,insert};
