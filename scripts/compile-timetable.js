const fs=require('node:fs');
const v8=require('node:v8');
const {fromGTFS,fromFeeds}=require('../Backend/core/timetable');
const path=require('node:path');
const input=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const table=input.feeds ? fromFeeds(input.feeds.map(file=>JSON.parse(fs.readFileSync(path.resolve(path.dirname(process.argv[2]),file),'utf8'))), input.transfers) : fromGTFS(input);
const {index,...staticArrays}=table;
fs.writeFileSync(process.argv[3],v8.serialize(staticArrays));
