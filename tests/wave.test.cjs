"use strict";
const {test}=require("node:test");
const a=require("node:assert/strict");
const T=require("../src/wave.js"),Demo=require("../src/demo.js"),build=require("../tools/inline.cjs");
const buf=bytes=>Buffer.from(bytes);
function chunk(tag,body){
  const out=Buffer.alloc(8+body.length+(body.length&1));
  out.write(tag,0,4,"ascii");out.writeUInt32LE(body.length,4);out.set(body,8);return out;
}
function riff(...parts){
  const data=Buffer.concat([Buffer.from("RIFF____WAVE"),...parts]);
  data.writeUInt32LE(data.length-8,4);return data;
}
// Deliberately independent of the product's WAV encoder.
function format(bits=16,channels=1,rate=8000,code=1,extra=0){
  const stride=bits*channels/8;
  const body=Buffer.alloc(16+extra);
  body.writeUInt16LE(code,0);body.writeUInt16LE(channels,2);body.writeUInt32LE(rate,4);
  body.writeUInt32LE(stride*rate,8);body.writeUInt16LE(stride,12);body.writeUInt16LE(bits,14);
  return chunk("fmt ",body);
}
function input(values,bits=16,ch=1,rate=8000,code=1){
  const payload=Buffer.alloc(values.length*bits/8);
  values.forEach((v,i)=>{
    const at=i*bits/8;
    if(code===3)payload.writeFloatLE(v,at);
    else if(bits===8)payload.writeUInt8(v,at);
    else payload.writeIntLE(v,at,bits/8);
  });
  return riff(format(bits,ch,rate,code),chunk("data",payload));
}
const mono=()=>T.parse(input([1,2,3,4,5,6,7,8]));
const track=(frame=0,label="")=>({frame,label});
const base=()=>[track(0,"intro"),track(3,"middle"),track(6,"end")];
const data=chunk("data",Buffer.from([1,0,2,0]));

test("a sliced node Buffer stays within its own bounds",()=>{
  const src=input([-32768,32767,0]);
  const all=Buffer.concat([Buffer.alloc(9,49),src,Buffer.alloc(7,95)]);
  const w=T.parse(all.subarray(9,9+src.length));
  a.equal(w.frames,3);a.equal(w.stride,2);
  a.deepEqual([...T.decode(w)[0]],[-1,32767/32768,0]);
});
test("ArrayBuffer and Uint8Array agree",()=>{
  const v=Uint8Array.from(input([1,2,3,4],16,2));
  a.deepEqual(T.parse(v),T.parse(v.buffer));
  a.throws(()=>T.parse("no bytes"));
});
test("ancillary chunks and odd padding, even when data precedes fmt",()=>{
  const odd=chunk("JUNK",Buffer.from("abc"));
  const src=riff(odd,data,format(),chunk("LIST",Buffer.from("private")));
  const w=T.parse(src);
  a.equal(w.frames,2);
  a.equal(buf(T.wav(w)).includes(Buffer.from("private")),false);
  a.deepEqual(buf(T.wav(w)),input([1,2]));
});
test("mono 8-bit is unsigned and output always gets its final pad",()=>{
  const src=input([0,128,255],8);
  const unpadded=src.subarray(0,src.length-1);
  unpadded.writeUInt32LE(unpadded.length-8,4);
  const w=T.parse(unpadded);
  a.deepEqual([...T.decode(w)[0]],[-1,0,127/128]);
  const full=buf(T.wav(w));
  a.equal(full.length,48);a.equal(full.readUInt32LE(40),3);a.equal(full.at(-1),0);
  a.deepEqual(buf(T.parse(full).data),Buffer.from([0,128,255]));
});
test("stereo frames deinterleave without a channel swap",()=>{
  const w=T.parse(input([1,2,3,4,5,6],16,2,44100));
  const channels=T.decode(w,1,3);
  a.deepEqual([...channels[0]],[3/32768,5/32768]);
  a.deepEqual([...channels[1]],[4/32768,6/32768]);
});
test("24-bit PCM sign extension is correct at the boundaries",()=>{
  const w=T.parse(input([-8388608,-1,0,1,8388607],24));
  a.deepEqual([...T.decode(w)[0]],[-1,-1/8388608,0,1/8388608,8388607/8388608]);
});
test("32-bit integer keeps low bits even when playback cannot",()=>{
  const raw=input([-2147483648,2147483647,2147483646],32),w=T.parse(raw);
  a.deepEqual([...T.decode(w)[0]],[-1,1,1]);
  a.deepEqual(buf(T.wav(w,1,3)),input([2147483647,2147483646],32));
});
test("float overs are clamped for playback but untouched in exported fact WAV",()=>{
  const w=T.parse(input([-2,.25,1.25,0],32,2,48000,3));
  a.deepEqual([...T.decode(w)[0]],[-1,1]);a.equal(T.analyze(w).levels[0].peaks[0][0],2);
  const src=buf(T.wav(w,1,2));a.equal(src.toString("ascii",38,42),"fact");
  a.equal(src.readUInt32LE(46),1);a.equal(src.readFloatLE(58),1.25);
  a.equal(T.parse(src).frames,1);
});
test("nonfinite float samples fail before a workspace is indexed",()=>{
  for(const sample of [NaN,-Infinity,Infinity]){
    const w=T.parse(input([0,sample],32,1,8000,3));
    a.throws(()=>T.analyze(w),/float/);a.throws(()=>T.decode(w),/float/);
  }
});
test("classic and WAVEFORMATEX with zero extension are supported",()=>{
  a.equal(T.parse(riff(format(16,1,96000,1,2),data)).rate,96000);
  const fmt=format(16,1,8000,1,2);fmt.writeUInt16LE(2,24);
  a.throws(()=>T.parse(riff(fmt,data)),/fmt/);
});
test("short, big-endian and non-wave inputs are refused",()=>{
  for(const src of [Buffer.alloc(0),Buffer.from("RIFF0000WAVE").subarray(0,11),
    Buffer.from("RIFX0000WAVE"),Buffer.from("RIFF0000AVI ")])a.throws(()=>T.parse(src),/container/);
});
test("declared RIFF size must match the complete input",()=>{
  for(const extra of [-1,1,100,0xffffffff]){
    const src=input([1]);src.writeUInt32LE((src.length-8+extra)>>>0,4);
    a.throws(()=>T.parse(src),/size/);
  }
});
test("truncated headers and out-of-bounds chunk lengths are rejected",()=>{
  const bad=Buffer.from(data);bad.writeUInt32LE(0xffffffff,4);
  for(const part of [bad,Buffer.alloc(3),chunk("INFO",Buffer.from("x")).subarray(0,-1)])
    a.throws(()=>T.parse(riff(format(),data,part)),/chunk/);
});
test("missing and duplicate chunks are distinguishable",()=>{
  a.throws(()=>T.parse(riff(format())),/data/);
  a.throws(()=>T.parse(riff(data)),/fmt/);
  a.throws(()=>T.parse(riff(data,data,format())),/multiple/);
  a.throws(()=>T.parse(riff(format(),format(),data)),/fmt/);
});
test("zero bytes and partial interleaved frames are not valid audio",()=>{
  a.throws(()=>T.parse(riff(format(),chunk("data",Buffer.alloc(0)))),/data/);
  a.throws(()=>T.parse(riff(format(24,2),data)),/data/);
});
test("the parser refuses unsupported rates, channel counts and encodings",()=>{
  for(const rate of [7999,96001])a.throws(()=>T.parse(riff(format(16,1,rate),data)),/rate/);
  for(const n of [0,3,8])a.throws(()=>T.parse(riff(format(16,n),data)),/channels/);
  for(const code of [2,3,7,65534])a.throws(()=>T.parse(riff(format(16,1,8000,code),data)),/codec/);
});
test("inconsistent byte rates and frame alignments never silently change stride",()=>{
  for(const at of [16,20]){
    const fmt=format();fmt[at]^=1;a.throws(()=>T.parse(riff(fmt,data)),/align/);
  }
});
test("short payload padding never changes a 24-bit single-frame split",()=>{
  const w=T.parse(input([5,17,-200],24));
  const piece=buf(T.wav(w,2,3));
  a.equal(piece.readUInt32LE(40),3);a.equal(piece.at(-1),0);
  a.deepEqual(piece,input([-200],24));
});
test("invalid edit spans never wrap or round",()=>{
  const w=mono();
  for(const [lo,hi] of [[-1,2],[0,9],[3,3],[5,4],[1.5,4],[NaN,2],[1,Infinity]]){
    a.throws(()=>T.wav(w,lo,hi),/span/);
    a.throws(()=>T.decode(w,lo,hi),/span/);
  }
});
test("100 randomized partitions across integer bit depths reconstruct the source byte-for-byte",()=>{
  let seed=83612;
  const next=()=>seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  for(let n=0;n<100;n++){
    const bits=[8,16,24,32][n%4],ch=n%8<4?1:2,frames=1+next()%257;
    const source=Buffer.from(Array.from({length:frames*ch*bits/8},()=>next()&255));
    const w=T.parse(riff(format(bits,ch,44100),chunk("data",source)));
    const tracks=[track()];
    for(let i=1;i<frames;i++)if(next()%11===0)tracks.push(track(i));
    const restored=T.regions(w,tracks).map(({frame,end})=>buf(T.parse(T.wav(w,frame,end)).data));
    a.deepEqual(Buffer.concat(restored),source);
  }
});
test("speech on either channel prevents a false silent gap",()=>{
  const samples=Array.from({length:160*2*5},(_,i)=>i%2?0:10000);
  const w=T.parse(input(samples,16,2));
  a.deepEqual(T.gaps(w,T.analyze(w),-36,.02),[]);
});
test("leading and trailing runs, including all-silent files, are ignored",()=>{
  for(const parts of [[0,0,0],[0,1,1],[1,1,0],[0,1,0]]){
    const w=T.parse(input(parts.flatMap(k=>Array(160).fill(k*8000))));
    a.deepEqual(T.gaps(w,T.analyze(w),-36,.02),[]);
  }
});
test("a gap must reach the requested duration, midpoint is a frame offset",()=>{
  const w=T.parse(input([1,0,0,0,1].flatMap(k=>Array(160).fill(k*10000))));
  const ix=T.analyze(w);
  a.deepEqual(T.gaps(w,ix,-36,.06),[{start:160,end:640,frame:400}]);
  a.deepEqual(T.gaps(w,ix,-36,.061),[]);
  for(const n of [160,200,639,640])a.deepEqual(T.gaps(w,ix,-36,.04,[track(),track(n)]),[]);
  a.throws(()=>T.gaps(w,ix,1,.05));a.throws(()=>T.gaps(w,ix,-30,0));
});
test("a 140 ms gap is not dropped by decimal multiplication at 24 kHz",()=>{
  const values=[...Array(480).fill(20000),...Array(3360).fill(0),...Array(480).fill(20000)];
  const w=T.parse(input(values,16,1,24000)),index=T.analyze(w);
  a.deepEqual(T.gaps(w,index,-36,.14),[{start:480,end:3840,frame:2160}]);
  a.deepEqual(T.gaps(w,index,-36,.1400001),[]);
});
test("RMS uses the partial final window's real length",()=>{
  const w=T.parse(input([...Array(160).fill(0),16384]));
  a.deepEqual([...T.analyze(w).rms],[0,.5]);
});
test("RMS is amplitude-based rather than a count of zero samples",()=>{
  const w=T.parse(input([20000,320,20000].flatMap(v=>Array(160).fill(v))));
  a.equal(T.gaps(w,T.analyze(w),-36,.02).length,1);
  a.equal(T.gaps(w,T.analyze(w),-51,.02).length,0);
});
test("a one-sample impulse survives every overview zoom",()=>{
  const samples=Array(71011).fill(0);samples[71010]=-32768;
  const w=T.parse(input(samples)),ix=T.analyze(w);
  for(const width of [1,2,10,135,511,950,5000]){
    const [curve]=T.envelope(w,ix,0,w.frames,width);
    a.equal(curve.at(-1),1);a.ok(curve.every(Number.isFinite));
  }
  a.throws(()=>T.envelope(w,ix,0,1,0),/width/);
  a.throws(()=>T.envelope(w,ix,0,1,32769),/width/);
});
test("a sub-frame display expansion is finite and stable",()=>{
  const w=mono(),ix=T.analyze(w);
  a.ok(T.envelope(w,ix,1,2,320)[0].every(v=>v===2/32768));
});
test("cooperative indexing yields progress and its signature equals a single pass",()=>{
  const payload=Buffer.alloc(1200000,128),w=T.parse(riff(format(8),chunk("data",payload)));
  const steps=T.indexSteps(w),points=[];
  let r;do{r=steps.next();if(!r.done)points.push(r.value)}while(!r.done);
  a.equal(points.length,2);a.ok(points[0]<points[1]&&points[1]<1);
  a.equal(r.value.signature,T.signature(w));
});
test("clock formatting carries to the next minute, not sixty seconds",()=>{
  a.equal(T.time(599996,10000),"01:00.000");
  a.equal(T.time(4567000,1000),"76:07.000");
  a.equal(T.time(0,24000),"00:00.000");
});
test("decimal seconds, clock and sample-entry formats share one parser",()=>{
  a.equal(T.parseTime("01:02.500",24000),1500000);
  a.equal(T.parseTime(" 62.5 ",24000),1500000);
  a.equal(T.parseTime("#123456",96000),123456);
  for(const text of ["00:60","2:1.6","-1","#3.1","1e3","","0x20","NaN","-0",null])
    a.throws(()=>T.parseTime(text,8000),/time/);
});
test("half-frame ties round forward without losing decimals at minute boundaries",()=>{
  a.equal(T.parseTime("0:00.000562500",24000),14);
  a.equal(T.parseTime("0.000562499",24000),13);
  a.equal(T.parseTime("69:00.001312500",8000),33120011);
  a.equal(T.parseTime("99999:59.999999999",96000),576000000000);
});
test("insert, move and merge keep independent, contiguous half-open intervals",()=>{
  const w=mono(),list=base();
  const added=T.insert(w,list,1,"note");
  const moved=T.move(w,added,1,2);
  a.deepEqual(T.regions(w,moved).map(x=>[x.frame,x.end]),[[0,2],[2,3],[3,6],[6,8]]);
  a.deepEqual(T.remove(w,moved,1),base());
  a.deepEqual(list,base());
});
test("the first boundary is fixed; ordering errors are rejected without sorting",()=>{
  const w=mono(),list=base();
  a.throws(()=>T.move(w,list,0,1),/index/);
  a.throws(()=>T.remove(w,list,0),/index/);
  for(const f of [0,-1,6,7,1.5,NaN])a.throws(()=>T.move(w,list,1,f),/order/);
  a.throws(()=>T.insert(w,list,3),/order/);
  a.throws(()=>T.validate(w,list.slice(1)),/origin/);
  a.throws(()=>T.validate(w,[]),/tracks/);
});
test("256 cuts are bounded and the final one-frame region survives",()=>{
  const w=T.parse(input(Array(257).fill(0)));
  const tracks=Array.from({length:256},(_,i)=>track(i));
  a.equal(T.validate(w,tracks).length,256);
  a.throws(()=>T.insert(w,tracks,256),/tracks/);
  const result=T.move(w,tracks,255,256);
  a.equal(T.regions(w,result).at(-1).end,257);
});
test("labels support Unicode, commas and quotes; invalid control units are rejected",()=>{
  a.ok(T.validLabel('现场·"第一段", 🐚'));
  for(const name of ["A".repeat(81),"a\nb","\u0000","\ud800",null])a.equal(T.validLabel(name),false);
  a.throws(()=>T.validate(mono(),[track(0,"bad\r")]),/label/);
  a.equal(T.regions(mono(),[track()])[0].label,"Track 01");
});
test("new edits after undo discard redo, and invalid edits are atomic",()=>{
  const w=mono(),h=T.history(w,base());const old=h.tracks;
  a.equal(h.set(base()),false);a.equal(h.canUndo,false);
  h.set(T.remove(w,h.tracks,2));a.ok(h.undo());a.equal(h.tracks,old);
  a.ok(h.redo());a.ok(h.undo());a.ok(h.canRedo);
  a.throws(()=>h.set([track(0),track(0)]));a.ok(h.canRedo);
  h.set(T.insert(w,h.tracks,4));a.equal(h.redo(),false);
  a.throws(()=>h.tracks[0].label="mutated",TypeError);
});
test("history retains 64 edits even after more changes",()=>{
  const h=T.history(mono(),[track()]);
  for(let i=1;i<=80;i++)h.set([track(0,String(i))]);
  let n=0;while(h.undo())n++;a.equal(n,64);a.equal(h.tracks[0].label,"16");
});
test("sidecars do not depend on unrelated metadata, but reject different audio",()=>{
  const w=mono(),ix=T.analyze(w);
  const raw=T.session(w,ix,base());
  const withInfo=T.parse(riff(format(),chunk("LIST",Buffer.from("take")),chunk("data",w.data)));
  a.deepEqual(T.restore(withInfo,T.analyze(withInfo),"\uFEFF"+raw),base());
  const other=T.parse(input([1,2,3,4,5,6,7,9]));
  a.throws(()=>T.restore(other,T.analyze(other),raw),/mismatch/);
  a.throws(()=>T.restore(w,ix,"{"),/session/);
});
test("unknown sidecar keys, missing origin and surplus fields are rejected",()=>{
  const w=mono(),ix=T.analyze(w),raw=JSON.parse(T.session(w,ix,base()));
  a.throws(()=>T.restore(w,ix,JSON.stringify({...raw,foo:1})),/session/);
  a.throws(()=>T.restore(w,ix,JSON.stringify({...raw,tracks:[track(1)]})),/origin/);
  a.throws(()=>T.restore(w,ix,JSON.stringify({...raw,tracks:[{...track(),extra:true}]})),/label/);
});
test("CSV has exact end-exclusive offsets and quotes spreadsheet-looking labels",()=>{
  const text=T.csv(mono(),[track(0,'="A,B"'),track(2," @guest"),track(7,"风声")]);
  a.ok(text.startsWith("\uFEFFtrack,label,"));
  const rows=text.split("\r\n");
  a.ok(rows[1].startsWith('1,"\'=""A,B""",0,2,2,8000,'));
  a.ok(rows[2].startsWith('2,"\' @guest",2,7,5,8000,'));
  a.ok(rows[3].endsWith("0.001000000"));
});
test("CUE floors to 75 Hz and does not merge colliding timestamps",()=>{
  const w=T.parse(input(Array(16000).fill(0)));
  const text=T.cue(w,[track(0,'wind "A"'),track(7999,"B"),track(8000,"C")],"take.wav");
  a.match(text,/00:00:74/);a.match(text,/00:01:00/);
  a.ok(text.includes("wind 'A'"));
  a.throws(()=>T.cue(mono(),base(),"take.wav"),/cue/);
  a.throws(()=>T.cue(w,[track()],"a/b.wav"),/cue/);
  a.throws(()=>T.cue(w,Array.from({length:100},(_,i)=>track(i*120)),"take.wav"),/cue/);
});
test("ZIP integrity checksum matches a standard reference and supports continuation",()=>{
  const text=Buffer.from("123456789");
  a.equal(T.checksum(text),0xcbf43926);
  a.equal(T.checksum(text.subarray(3),T.checksum(text.subarray(0,3))),T.checksum(text));
});
test("stored ZIP directory offsets point to valid local headers and raw WAV segments",()=>{
  const w=mono(),ix=T.analyze(w);
  const bytes=buf(T.concat(T.archive(w,ix,base())));
  const end=bytes.length-22;
  a.equal(bytes.readUInt32LE(end),0x06054b50);a.equal(bytes.readUInt16LE(end+10),5);
  let p=bytes.readUInt32LE(end+16);
  const files=new Map();
  for(let i=0;i<5;i++){
    a.equal(bytes.readUInt32LE(p),0x02014b50);
    const n=bytes.readUInt16LE(p+28),name=bytes.toString("utf8",p+46,p+46+n);
    const local=bytes.readUInt32LE(p+42);
    a.equal(bytes.readUInt32LE(local),0x04034b50);
    const start=local+30+n,body=bytes.subarray(start,start+bytes.readUInt32LE(p+20));
    a.equal(T.checksum(body),bytes.readUInt32LE(p+16));
    files.set(name,body);p+=46+n;
  }
  a.equal(p,end);a.equal(files.get("tracks.csv").toString(),T.csv(w,base()));
  a.deepEqual(T.restore(w,ix,files.get("markers.tracklens.json").toString()),base());
  const pieces=[1,2,3].map(n=>T.parse(files.get("track-00"+n+".wav")).data);
  a.deepEqual(Buffer.concat(pieces),buf(w.data));
});
test("the original demo is deterministic and has four internal quiet gaps",()=>{
  const src=Demo.build(),w=T.parse(src),ix=T.analyze(w);
  a.deepEqual(src,Demo.build());
  a.equal(w.frames/w.rate,25);a.equal(T.gaps(w,ix).length,4);
  a.equal(T.gaps(w,ix,-36,.5,[track(),track(240000),track(480000)]).length,2);
  a.ok(Math.max(...ix.levels[0].peaks[0])<1);
});
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const render=require("../tools/render.cjs");
function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"tracklens-test-"));
  const file=path.join(dir,"take.wav"),out=path.join(dir,"segments.zip"),saved=path.join(dir,"marks.json");
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const src=input([1,0,1,0,1].flatMap(k=>Array(160).fill(k*12000)));
  fs.writeFileSync(file,src);
  const w=T.parse(src),index=T.analyze(w);
  fs.writeFileSync(saved,T.session(w,index,[track(0,"start"),track(241,"manual")]));
  const logs=[],errors=[];
  const run=(...args)=>render(args,{log:value=>logs.push(value),error:value=>errors.push(value)});
  return {run,file,out,saved,w,index,logs,errors};
}
test("CLI inspector defaults to reporting only",t=>{
  const j=fixture(t);
  a.equal(j.run(j.file),0);a.equal(fs.existsSync(j.out),false);
  const info=JSON.parse(j.logs[0]);
  a.equal(info.frames,800);a.equal(info.zipCreated,false);a.equal(info.applied,0);
});
test("CLI automatic markers complement manual cuts and reuse browser ZIP bytes",t=>{
  const j=fixture(t);
  a.equal(j.run(j.file,"--markers",j.saved,"--auto","-36","0.02","--zip",j.out),0);
  const report=JSON.parse(j.logs[0]);
  a.equal(report.applied,1);a.equal(report.zipCreated,true);
  a.deepEqual(report.segments.map(item=>item.frame),[0,241,560]);
  const expected=T.archive(j.w,j.index,[track(0,"start"),track(241,"manual"),track(560)]);
  a.deepEqual(fs.readFileSync(j.out),buf(T.concat(expected)));
});
test("CLI refuses an existing output without changing it or the source",t=>{
  const j=fixture(t),original=fs.readFileSync(j.file);
  fs.writeFileSync(j.out,"keep me");
  a.equal(j.run(j.file,"--zip",j.out),2);
  a.equal(fs.readFileSync(j.out,"utf8"),"keep me");
  a.deepEqual(fs.readFileSync(j.file),original);
});
test("CLI validates every option before creating a ZIP",t=>{
  const j=fixture(t);
  for(const flags of [["--invalid"],["--markers"],["--auto","1","0"],["--auto","NaN","0.1"],["--zip",j.out],["--auto","-30","1e-2"]]){
    a.equal(j.run(j.file,"--zip",j.out,...flags),2);
    a.equal(fs.existsSync(j.out),false);
  }
  a.equal(j.run(),2);a.equal(j.run("--help"),0);
  a.equal(j.run("--help-zh"),0);a.match(j.logs.at(-1),/WAV 离线分析与分段/);
  a.match(j.logs.at(-1),/--markers/);a.match(j.logs.at(-1),/退出码：0 成功/);
});
test("CLI blocks a mismatched sidecar with an otherwise valid project",t=>{
  const j=fixture(t);
  fs.writeFileSync(j.file,input([2,4,6]));
  a.equal(j.run(j.file,"--markers",j.saved,"--zip",j.out),2);
  a.equal(fs.existsSync(j.out),false);
  a.match(j.errors[0],/mismatch/);
});
test("CLI prevents runaway proposals instead of silently truncating the cut list",t=>{
  const j=fixture(t);
  const samples=Array.from({length:601},(_,i)=>Array(160).fill(i%2?0:10000)).flat();
  fs.writeFileSync(j.file,input(samples));
  a.equal(j.run(j.file,"--auto","-36","0.02","--zip",j.out),2);
  a.match(j.errors[0],/Too many/);a.equal(fs.existsSync(j.out),false);
});
test("portable build is deterministic, self-contained and includes its license",()=>{
  const html=build();a.equal(html,build());a.ok(html.includes("MIT License"));
  a.ok(!html.includes('src="src/'));a.ok(!html.includes('rel="stylesheet"'));
  a.equal(html.match(/<script>/g).length,5);
});
