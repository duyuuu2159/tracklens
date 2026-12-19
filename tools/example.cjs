#!/usr/bin/env node
"use strict";
const fs=require("node:fs"),path=require("node:path");
const T=require("../src/wave.js"),demo=require("../src/demo.js");
const audio=demo.build(),w=T.parse(audio),index=T.analyze(w);
const tracks=["Lanterns","Passing feet","Last bus"].map((label,i)=>({frame:i*w.rate*10,label}));
const root=process.argv[2]||"night-market";
fs.mkdirSync(root);
for(const [name,data] of [
  ["Night Market.wav",audio],
  ["tracks.csv",T.csv(w,tracks)],
  ["tracks.cue",T.cue(w,tracks,"Night Market.wav")],
  ["markers.tracklens.json",T.session(w,index,tracks)],
  ["tracklens.zip",T.concat(T.archive(w,index,tracks))]
]){
  fs.writeFileSync(path.join(root,name),data,{flag:"wx"});
  console.log(name,Buffer.byteLength(data),"bytes");
}
