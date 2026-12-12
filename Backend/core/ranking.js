const presets=require('../config/personas.mmr.json');
const {aggregatorFare}=require('./tariffs');
function comparisons(distanceKm,hour,{tod=1,rain=1,disruption=1,passPerRide=null}={}){
  return {...aggregatorFare({distanceKm,localHour:hour,surge:tod*rain*disruption,convenienceMultiplier:1.05}),passPerRide};
}
function rank(front,persona,departure){
  const weights=presets[persona];
  if(!weights) throw RangeError('Unknown persona');
  const quickest=front.reduce((best,l)=>Math.min(best,l.arrivalTime),Infinity);
  const cheapest=front.reduce((best,l)=>Math.min(best,l.monetaryFare),Infinity);
  return front.map(label=>{
    let minutes=(label.arrivalTime-departure)/60;
    let exertion=label.physicalExertion;
    const advisories=[];
    for(const leg of label.legs){
      const hour=Math.floor(leg.start/3600)%24;
      const peak=(leg.direction==='inbound'&&hour>=7&&hour<11)||(leg.direction==='outbound'&&hour>=17&&hour<21);
      const multiplier=peak?({seated:1,crowded:1.81,standing:1.94,crush:3.82}[leg.load||'standing']):1;
      if(['slow','fast','rail'].includes(leg.mode))minutes+=(leg.end-leg.start)/60*(multiplier-1);
      if(leg.mode==='transfer' && leg.stairs && !leg.lift){
        const narrow=leg.width<=2.15;
        const speed=leg.density>=4?(narrow?17.86:22.10):(narrow?34.07:38.26);
        minutes+=weights.stairs*leg.meters/speed;
      }
      if(leg.mode==='walk')exertion+=(leg.exertion||0)*(1-Math.min(1,Math.max(0,leg.sidewalkQuality??1)));
      if(persona==='elderly_mobility' && leg.mode.startsWith('auto'))advisories.push('Auto boarding may require a 250–350 mm step.');
    }
    const gc=minutes*weights.time+label.monetaryFare*weights.rupees+label.transfers*weights.transfer+exertion*weights.walkMeter;
    const duration=Math.ceil((label.arrivalTime-departure)/60);
    return {...label,generalizedCost:gc,advisories,routeCard:`${duration} min · ₹${label.monetaryFare} · ${label.transfers} transfer${label.transfers===1?"":"s"} · ${Math.round(label.physicalExertion)} m on foot · ${Math.ceil((label.arrivalTime-quickest)/60)} min above fastest · ₹${(label.monetaryFare-cheapest).toFixed(2)} above cheapest`};
  }).sort((a,b)=>a.generalizedCost-b.generalizedCost);
}
module.exports={rank,comparisons};
