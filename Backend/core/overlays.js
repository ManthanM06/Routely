class Overlays {
  constructor(table){
    this.events=[];this.offsets=new Int16Array(table.arrivals.length);
    this.trips=new Map(table.routes.flatMap(r=>r.trips.map(t=>[t.id,{offset:t.offset,length:r.seq.length}])));
  }
  report(id,index,seconds){
    const trip=this.trips.get(id);
    if(!trip || !Number.isInteger(index)||index<0||index>=trip.length||!Number.isInteger(seconds)||Math.abs(seconds)>32767)throw RangeError('Invalid delay report');
    this.hasReports=true;
    for(let i=index;i<trip.length;i++) this.offsets[trip.offset+i]=Math.round(seconds*.85**(i-index));
  }
  state(trip,i,seq,table,date){
    const stop=table.stops[seq[i]].id, time=table.departures[trip.offset+i];
    let delay=this.offsets[trip.offset+i],closed=false,skipped=false;
    for(const e of this.events){
      if(e.line!==trip.line || (e.date && e.date!==date) || time<e.start || time>=e.end)continue;
      if(e.type==='suspension'){closed=true;continue;}
      const earlier=seq.slice(0,i+1).filter(id=>e.stops.includes(table.stops[id].id));
      if(!earlier.length)continue;
      if(e.type==='diversion'){skipped ||= e.stops.includes(stop);delay+=900;}
      if(e.type==='flood'){
        if(e.depthMm>100){closed ||= e.stops.includes(stop);continue;}
        if(e.depthMm>0){
          delay+=600;
          for(let j=1;j<=i;j++) if(e.stops.includes(table.stops[seq[j]].id))
            delay+=Math.round(1.5*(table.arrivals[trip.offset+j]-table.departures[trip.offset+j-1]));
        }
      }
    }
    return {delay,closed,skipped};
  }
}
module.exports={Overlays};
