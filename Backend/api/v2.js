const Ajv=require('ajv');
const express=require('express');
const tariffs=require('../core/tariffs');
const {Planner}=require('../core/planner');
const {Overlays}=require('../core/overlays');
const {rank,comparisons}=require('../core/ranking');
const schemas=require('./v2.schema.json');
function api(table,roads){
  const router=express.Router(),planner=new Planner(table,roads),overlays=new Overlays(table),ajv=new Ajv();
  const post=(path,schema,handle)=>{
    const validate=ajv.compile(schemas[schema]);
    router.post(path,(req,res)=>{
      if(!validate(req.body))return res.status(400).json({error:ajv.errorsText(validate.errors)});
      try{res.json(handle(req.body));}catch(error){if(error instanceof RangeError) return res.status(400).json({error:error.message});throw error;}
    });
  };
  post('/plan','plan',q=>{
    const persona=q.persona||'daily_commuter';
    const itineraries=rank(planner.plan(q,overlays),persona,q.departureTime);
    const hour=Math.floor(q.departureTime/3600)%24;
    const road=roads.route(q.origin,q.destination,'cab',hour);
    const context={tod:hour>=7&&hour<11||hour>=17&&hour<21?1.15:1,...q.pricing};
    return {persona,itineraries,pricing:road?comparisons(road.distance_km,hour,context):null,pricingDistanceBasis:road?.isFallback?'straight-line estimate':'road network'};
  });
  post('/fares/estimate','fares',q=>{
    const quote={rail:tariffs.railFare,metro:tariffs.metroFare,bus:tariffs.busFare,season:tariffs.seasonFare,
      aggregator:tariffs.aggregatorFare,meter:tariffs.meteredFare,shareAuto:tariffs.shareAutoFare,comparison:v=>comparisons(v.distanceKm,v.localHour,v.pricing)}[q.kind](q);
    return typeof quote==='object' && quote!==null?quote:{fare:quote};
  });
  router.get('/disruptions',(_,res)=>res.json({events:overlays.events}));
  post('/disruptions','disruptions',({events})=>{
    if(events.some(e=>e.end<=e.start))throw RangeError('Empty disruption window');
    overlays.events=events;return {events};
  });
  post('/telemetry/delay','delay',q=>{overlays.report(q.trip,q.stopIndex,q.seconds);return {accepted:true};});
  return router;
}
module.exports=api;
