#!/usr/bin/env node
"use strict";
const fs=require("node:fs"),path=require("node:path"),T=require("../src/wave.js");
const usage=`TrackLens · offline WAV inspection and splitting
Usage: tracklens input.wav [--markers saved.json] [--auto DB MIN_SECONDS] [--zip new.zip]

Without --zip prints a JSON report only. Without --auto quiet gaps are previewed,
not applied. --auto -36 0.50 adds internal quiet midpoints to existing markers.
--markers must match the input's audio fingerprint. --zip creates a new file.
Exit: 0 success, 2 invalid input, options, or I/O error.`;
const usageZh=`TrackLens · WAV 离线分析与分段
用法：tracklens input.wav [--markers saved.json] [--auto DB MIN_SECONDS] [--zip new.zip]

默认只输出 JSON 分析报告。省略 --auto 时仅预览静音候选，不会应用切点。
--auto -36 0.50 会把录音中段的静音切点追加到现有标记。
--markers 必须对应同一份录音；--zip 会新建压缩包，拒绝覆盖已有文件。
退出码：0 成功；2 输入、选项或读写错误。`;
function ensure(test,message){if(!test)throw Error(message)}
function readFile(name,limit){
  const info=fs.statSync(name);
  ensure(info.isFile()&&info.size<=limit,"Expected a regular file no larger than "+limit+" bytes.");
  return fs.readFileSync(name);
}
function options(argv){
  const out={source:argv[0],db:-36,seconds:.50,add:false};
  ensure(out.source&&!out.source.startsWith("--"),usage);
  const seen=new Set();
  for(let i=1;i<argv.length;i++){
    const name=argv[i];
    ensure(!seen.has(name),"Duplicate option: "+name);
    seen.add(name);
    if(name==="--markers"||name==="--zip"){
      const value=argv[++i];
      ensure(value&&!value.startsWith("--"),"Missing path after "+name);
      out[name.slice(2)]=value;
    }else if(name==="--auto"){
      const db=argv[++i],seconds=argv[++i];
      ensure(typeof db==="string"&&/^-?\d+(?:\.\d+)?$/.test(db)&&typeof seconds==="string"&&/^\d+(?:\.\d+)?$/.test(seconds),
        "Use --auto DB MIN_SECONDS, for example --auto -36 0.50");
      out.db=Number(db);out.seconds=Number(seconds);out.add=true;
      ensure(out.db>=-96&&out.db<=0&&out.seconds>0&&out.seconds<=60,
        "Expected DB from -96 to 0 and MIN_SECONDS in (0,60].");
    }else throw Error("Unknown option: "+name);
  }
  if(out.zip)ensure(path.extname(out.zip).toLowerCase()===".zip","Choose a new .zip file.");
  return out;
}
function render(argv,log=console){
  if(argv.length===1&&["--help","-h"].includes(argv[0])){log.log(usage);return 0}
  if(argv.length===1&&argv[0]==="--help-zh"){log.log(usageZh);return 0}
  try{
    const opt=options(argv);
    const w=T.parse(readFile(opt.source,T.limits.bytes)),index=T.analyze(w);
    const marks=opt.markers?T.restore(w,index,new TextDecoder("utf-8",{fatal:true}).decode(
      readFile(opt.markers,T.limits.session))):[{frame:0,label:""}];
    const proposed=T.gaps(w,index,opt.db,opt.seconds,marks);
    if(opt.add)ensure(marks.length+proposed.length<=T.limits.tracks,"Too many cuts; increase the minimum quiet length.");
    const tracks=opt.add?marks.concat(proposed.map(g=>({frame:g.frame,label:""}))).sort((a,b)=>a.frame-b.frame):marks;
    const segments=T.regions(w,tracks);
    const result={format:w.code===3?"Float32":"PCM"+w.bits,sampleRate:w.rate,channels:w.channels,
      frames:w.frames,durationSeconds:w.frames/w.rate,signature:index.signature,
      gapThresholdDb:opt.db,minimumSeconds:opt.seconds,proposals:proposed.length,
      firstGaps:proposed.slice(0,100),applied:opt.add?proposed.length:0,
      segments,zipCreated:false};
    if(opt.zip){
      const parts=T.archive(w,index,tracks);
      const fd=fs.openSync(opt.zip,"wx");
      try{
        for(const bytes of parts)fs.writeFileSync(fd,bytes);
      }finally{fs.closeSync(fd)}
      result.zipCreated=true;
    }
    log.log(JSON.stringify(result,null,2));return 0;
  }catch(err){
    log.error("TrackLens: "+err.message);return 2;
  }
}
if(require.main===module)process.exitCode=render(process.argv.slice(2));
module.exports=render;
