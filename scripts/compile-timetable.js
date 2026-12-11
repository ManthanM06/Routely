const fs=require('node:fs');
const v8=require('node:v8');
const {fromGTFS}=require('../Backend/core/timetable');
const table=fromGTFS(JSON.parse(fs.readFileSync(process.argv[2],'utf8')));
const {index,...staticArrays}=table;
fs.writeFileSync(process.argv[3],v8.serialize(staticArrays));
