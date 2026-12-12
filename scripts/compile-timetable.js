const fs=require('node:fs');
const v8=require('node:v8');
const {fromGTFS,fromFeeds}=require('../Backend/core/timetable');
const path=require('node:path');
const input=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const feeds=input.feeds?.map(file=>JSON.parse(fs.readFileSync(path.resolve(path.dirname(process.argv[2]),file),'utf8')));
const table=input.includeGenerated
  ? require('../Backend/core/day').fullDay(require('../Backend/data/stations.json'),require('../Backend/data/trains.json'),feeds,input.transfers)
  : feeds ? fromFeeds(feeds,input.transfers) : fromGTFS(input);
const {index,...staticArrays}=table;
fs.writeFileSync(process.argv[3],v8.serialize(staticArrays));
