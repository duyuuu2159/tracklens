/* TrackLens math and interchange. Frames (not seconds) are the sole edit unit. */
(function(root, create) {
  "use strict";
  if(typeof module==="object" && module.exports)module.exports=create();
  else root.TrackLens=create();
})(globalThis,function(){
  "use strict";
  const limits=Object.freeze({bytes:256*1024*1024,tracks:256,label:80,session:256*1024});
  const ok=(condition,message)=>{if(!condition)throw new Error(message)};
  const integer=Number.isSafeInteger;
  const encoder=new TextEncoder();
  const bytesOf=input=>{
    if(input instanceof Uint8Array)return input;
    if(input instanceof ArrayBuffer)return new Uint8Array(input);
    throw new TypeError("bytes");
  };
  const idAt=(v,n)=>String.fromCharCode(v[n],v[n+1],v[n+2],v[n+3]);
  const viewOf=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
  const two=n=>String(n).padStart(2,"0");
  const point=(n,decimals=3)=>Number(n).toFixed(decimals);

  // Strict RIFF reader. Unknown metadata chunks are skipped, not copied to splits.
  function parse(input){
    const src=bytesOf(input),dv=viewOf(src);
    ok(src.length<=limits.bytes,"large");
    ok(src.length>=12&&idAt(src,0)==="RIFF"&&idAt(src,8)==="WAVE","container");
    ok(dv.getUint32(4,true)+8===src.length,"size");
    let fmt=null,payload=null,offset=12,chunks=0;
    while(offset<src.length){
      ok(++chunks<=65536 && src.length-offset>=8,"chunk");
      const tag=idAt(src,offset),n=dv.getUint32(offset+4,true);
      offset+=8;
      const end=offset+n;
      // Some PCM writers omit the last padding byte (e.g. odd-length mono U8).
      const pad=(n&1)&&!(tag==="data"&&end===src.length)?1:0;
      ok(end+pad<=src.length,"chunk");
      if(tag==="fmt "){
        ok(!fmt&&n>=16,"fmt");
        const code=dv.getUint16(offset,true),channels=dv.getUint16(offset+2,true);
        const rate=dv.getUint32(offset+4,true),byteRate=dv.getUint32(offset+8,true);
        const stride=dv.getUint16(offset+12,true),bits=dv.getUint16(offset+14,true);
        ok((code===1&&[8,16,24,32].includes(bits))||(code===3&&bits===32),"codec");
        ok(n===16||(n===18&&dv.getUint16(offset+16,true)===0),"fmt");
        ok(channels===1||channels===2,"channels");
        ok(rate>=8000&&rate<=96000,"rate");
        ok(stride===channels*bits/8 && byteRate===rate*stride,"align");
        fmt={code,channels,rate,bits,stride};
      }
      if(tag==="data"){
        ok(payload===null,"multiple");
        payload=src.subarray(offset,end);
      }
      offset=end+pad;
    }
    ok(fmt!==null,"fmt");
    ok(payload!==null&&payload.length>0&&payload.length%fmt.stride===0,"data");
    return {...fmt,frames:payload.length/fmt.stride,data:payload};
  }
  function reader(w) {
    const dv=viewOf(w.data);
    if(w.code===3)return i=>{
      const value=dv.getFloat32(i*4,true);
      ok(Number.isFinite(value),"float");
      return value;
    };
    if(w.bits===8)return i=>(dv.getUint8(i)-128)/128;
    if(w.bits===16)return i=>dv.getInt16(i*2,true)/32768;
    if(w.bits===24)return i=>{
      const p=i*3;
      return ((dv.getInt8(p+2)<<16)|dv.getUint16(p,true))/8388608;
    };
    return i=>dv.getInt32(i*4,true)/2147483648;
  }
  function checkSpan(w,start,end){
    ok(integer(start)&&integer(end)&&0<=start&&start<end&&end<=w.frames,"span");
  }
  // Playback is independent of export. Clamp float overs only on this path.
  function decode(w,start=0,end=w.frames){
    checkSpan(w,start,end);
    const read=reader(w),out=Array.from({length:w.channels},()=>new Float32Array(end-start));
    let i=start*w.channels;
    for(let f=0;f<end-start;f++){
      for(let c=0;c<w.channels;c++)out[c][f]=Math.max(-1,Math.min(1,read(i++)));
    }
    return out;
  }

  // The format-defined CRC is also useful to catch accidentally restored sidecars.
  const table=Uint32Array.from({length:256},(_,x)=>{
    for(let k=0;k<8;k++)x=(x&1)?0xedb88320^(x>>>1):x>>>1;
    return x>>>0;
  });
  function checksum(bytes,previous=0){
    const data=bytesOf(bytes);
    let v=(previous^0xffffffff)>>>0;
    for(let i=0;i<data.length;i++)v=table[(v^data[i])&255]^(v>>>8);
    return (v^0xffffffff)>>>0;
  }
  function signature(w,crc=checksum(w.data)){
    return [w.code,w.channels,w.bits,w.rate,w.frames,crc.toString(16).padStart(8,"0")].join("/");
  }

  // Build one channel-peak pyramid and a 20 ms RMS lane. The loudest channel
  // decides whether a window is quiet. A partial final window uses its own length.
  function* indexSteps(w){
    const read=reader(w),n=w.frames,ch=w.channels,unit=Math.round(w.rate*.02),block=128;
    const base=Array.from({length:ch},()=>new Float32Array(Math.ceil(n/block)));
    const rms=new Float32Array(Math.ceil(n/unit));
    const squares=new Float64Array(ch);
    let sample=0,bin=0,window=0,nextBlock=block,crc=0,last=0;
    for(let f=0;f<n;){
      const end=Math.min(n,f+unit);squares.fill(0);
      const size=end-f;
      for(;f<end;f++){
        if(f===nextBlock){bin++;nextBlock+=block}
        for(let c=0;c<ch;c++){
          const v=read(sample++),a=Math.abs(v);
          squares[c]+=v*v;
          if(a>base[c][bin])base[c][bin]=a;
        }
      }
      rms[window++]=Math.sqrt(Math.max(squares[0],squares[1]||0)/size);
      if(f-last>=524288||f===n){
        crc=checksum(w.data.subarray(last*w.stride,f*w.stride),crc);
        last=f;
        if(f<n)yield f/n;
      }
    }
    const levels=[{block,peaks:base}];
    while(levels.at(-1).peaks[0].length>1){
      const prev=levels.at(-1);
      const peaks=prev.peaks.map(row=>{
        const half=new Float32Array(Math.ceil(row.length/2));
        for(let i=0;i<half.length;i++)half[i]=Math.max(row[i*2],row[i*2+1]||0);
        return half;
      });
      levels.push({block:prev.block*2,peaks});
    }
    return {levels,rms,unit,signature:signature(w,crc)};
  }
  function analyze(w){
    const steps=indexSteps(w);let step;
    do{step=steps.next()}while(!step.done);
    return step.value;
  }
  // At overview resolution, include every intersecting pyramid block. At high
  // zoom, use raw frames. No single-frame peak disappears between pixels.
  function envelope(w,index,start,end,width){
    checkSpan(w,start,end);
    ok(integer(width)&&width>0&&width<=32768,"width");
    const span=(end-start)/width;
    const level=index.levels.filter(l=>l.block<=span/2).at(-1);
    const read=reader(w),block=level?.block||1;
    const out=Array.from({length:w.channels},()=>new Float32Array(width));
    for(let x=0;x<width;x++){
      const left=Math.floor((start+x*span)/block);
      const right=Math.ceil(Math.min(end,start+(x+1)*span)/block);
      for(let c=0;c<w.channels;c++){
        let peak=0;
        for(let f=left;f<right;f++){
          peak=Math.max(peak,level?level.peaks[c][f]:Math.abs(read(f*w.channels+c)));
        }
        out[c][x]=peak;
      }
    }
    return out;
  }
  function gaps(w,index,db=-36,seconds=.5,tracks=[]){
    ok(Number.isFinite(db)&&db>=-96&&db<=0&&Number.isFinite(seconds)&&seconds>0&&seconds<=60,"threshold");
    const threshold=10**(db/20);
    const marks=tracks.map(t=>t.frame).sort((a,b)=>a-b);
    const result=[];
    let cursor=0,start=null;
    for(let i=0;i<index.rms.length;i++){
      const frame=i*index.unit;
      if(index.rms[i]<=threshold){
        if(start===null)start=frame;
      }else if(start!==null){
        while(cursor<marks.length&&marks[cursor]<start)cursor++;
        // Leading and trailing silence would only create empty parts.
        // Compare in seconds: ceil(0.14 * 24000) would miss a 3360-frame gap.
        if(start>0&&(frame-start)/w.rate>=seconds&&!(marks[cursor]<=frame)){
          result.push({start,end:frame,frame:Math.floor((start+frame)/2)});
        }
        start=null;
      }
    }
    return result;
  }

  function header(w,frames) {
    const float=w.code===3, dataSize=frames*w.stride,head=float?58:44;
    const bytes=new Uint8Array(head),v=viewOf(bytes);
    const tag=(i,s)=>bytes.set(encoder.encode(s),i);
    const u16=(i,n)=>v.setUint16(i,n,true),u32=(i,n)=>v.setUint32(i,n,true);
    tag(0,"RIFF");u32(4,head+dataSize+(dataSize&1)-8);tag(8,"WAVE");
    tag(12,"fmt ");u32(16,float?18:16);u16(20,w.code);u16(22,w.channels);
    u32(24,w.rate);u32(28,w.rate*w.stride);u16(32,w.stride);u16(34,w.bits);
    if(float){u16(36,0);tag(38,"fact");u32(42,4);u32(46,frames)}
    tag(head-8,"data");u32(head-4,dataSize);
    return bytes;
  }
  function splitParts(w,start=0,end=w.frames){
    checkSpan(w,start,end);
    const bytes=w.data.subarray(start*w.stride,end*w.stride);
    const parts=[header(w,end-start),bytes];
    if(bytes.length&1)parts.push(new Uint8Array(1));
    return parts;
  }
  function concat(parts){
    const out=new Uint8Array(parts.reduce((n,b)=>n+b.length,0));
    let pos=0;
    for(const b of parts){out.set(b,pos);pos+=b.length}
    return out;
  }
  const wav=(w,start,end)=>concat(splitParts(w,start,end));

  function time(frame,rate){
    ok(integer(frame)&&frame>=0&&integer(rate)&&rate>0,"time");
    const ms=Math.round(frame*1000/rate);
    return two(Math.floor(ms/60000))+":"+two(Math.floor(ms/1000)%60)+"."+String(ms%1000).padStart(3,"0");
  }
  function parseTime(raw,rate){
    ok(typeof raw==="string"&&integer(rate)&&rate>0,"time");
    const value=raw.trim();
    if(/^#\d{1,10}$/.test(value))return Number(value.slice(1));
    const match=/^(?:(\d{1,5}):(\d{2}(?:\.\d{1,9})?)|(\d{1,7}(?:\.\d{1,9})?))$/.exec(value);
    ok(match&&(match[2]===undefined||Number(match[2])<60),"time");
    // Split whole seconds from fractional nanoseconds before multiplying. The
    // <=9-digit fraction and supported sample rates keep all products exact.
    const [whole,fraction=""]=(match[3]??match[2]).split(".");
    const seconds=Number(match[1]||0)*60+Number(whole);
    const nanos=Number(fraction.padEnd(9,"0"));
    return seconds*rate+Math.floor((nanos*rate+500000000)/1000000000);
  }
  function validLabel(label){
    return typeof label==="string"&&label.length<=limits.label&&!/[\u0000-\u001f\u007f]/.test(label)&&
      !/[\ud800-\udfff]/u.test(label);
  }
  function validate(w,tracks){
    ok(Array.isArray(tracks)&&tracks.length>=1&&tracks.length<=limits.tracks,"tracks");
    let last=-1;
    for(const t of tracks){
      ok(t&&typeof t==="object"&&Object.keys(t).length===2&&validLabel(t.label),"label");
      ok(integer(t.frame)&&t.frame>last&&t.frame<w.frames,"order");
      if(last===-1)ok(t.frame===0,"origin");
      last=t.frame;
    }
    return tracks;
  }
  const labelFor=(label,i)=>label.trim()?label:"Track "+two(i+1);
  function regions(w,tracks){
    validate(w,tracks);
    return tracks.map((track,i)=>({
      label:labelFor(track.label,i),frame:track.frame,end:tracks[i+1]?.frame??w.frames
    }));
  }
  function insert(w,tracks,frame,label=""){
    return validate(w,[...tracks,{frame,label}].sort((a,b)=>a.frame-b.frame));
  }
  function move(w,tracks,i,frame){
    ok(integer(i)&&i>0&&i<tracks.length,"index");
    return validate(w,tracks.map((t,j)=>i===j?{...t,frame}:t));
  }
  function remove(w,tracks,i){
    ok(integer(i)&&i>0&&i<tracks.length,"index");
    return validate(w,tracks.filter((_,j)=>i!==j));
  }
  function session(w,index,tracks){
    return JSON.stringify({format:"tracklens/1",audio:index.signature,tracks:validate(w,tracks)},null,2)+"\n";
  }
  function restore(w,index,text){
    ok(typeof text==="string"&&text.length<=limits.session,"session");
    let data;
    try{data=JSON.parse(text.replace(/^\uFEFF/,""))}catch{throw new Error("session")}
    ok(data&&data.format==="tracklens/1"&&Object.keys(data).length===3,"session");
    ok(data.audio===index.signature,"mismatch");
    return validate(w,data.tracks);
  }
  function history(w,initial){
    const copy=tracks=>Object.freeze(validate(w,tracks).map(t=>Object.freeze({...t})));
    let current=copy(initial);
    const past=[],future=[];
    return {
      get tracks(){return current},
      get canUndo(){return !!past.length},
      get canRedo(){return !!future.length},
      set(tracks){
        const fresh=copy(tracks);
        if(fresh.length===current.length&&fresh.every((t,i)=>t.frame===current[i].frame&&t.label===current[i].label))return false;
        past.push(current);if(past.length>64)past.shift();
        future.length=0;current=fresh;return true;
      },
      undo(){if(!past.length)return false;future.push(current);current=past.pop();return true},
      redo(){if(!future.length)return false;past.push(current);current=future.pop();return true}
    };
  }
  function quoted(text){
    const safe=/^[\s\uFEFF]*[=+\-@＝＋－＠]/.test(text)?"'"+text:text;
    return '"'+safe.replaceAll('"','""')+'"';
  }
  function csv(w,tracks){
    const lines=["track,label,start_frame,end_frame,duration_frames,sample_rate,start_seconds,end_seconds"];
    for(const [i,t] of regions(w,tracks).entries()){
      lines.push([i+1,quoted(t.label),t.frame,t.end,t.end-t.frame,w.rate,point(t.frame/w.rate,9),point(t.end/w.rate,9)].join(","));
    }
    return "\uFEFF"+lines.join("\r\n")+"\r\n";
  }
  function cue(w,tracks,source){
    const entries=regions(w,tracks);
    ok(entries.length<=99&&typeof source==="string"&&source.length>0&&
      !/[\\/"\u0000-\u001f\u007f]/.test(source),"cue");
    const lines=['FILE "'+source+'" WAVE'];
    let last=-1;
    for(const [i,t] of entries.entries()){
      const sector=Math.floor(t.frame*75/w.rate);
      ok(sector>last&&sector<100*60*75,"cue");last=sector;
      lines.push("  TRACK "+two(i+1)+" AUDIO",
        '    TITLE "'+t.label.replaceAll('"',"'")+'"',
        "    INDEX 01 "+[Math.floor(sector/4500),Math.floor(sector/75)%60,sector%75].map(two).join(":"));
    }
    return lines.join("\r\n")+"\r\n";
  }

  // Classic ZIP, stored (method 0). Audio payloads remain views into the source.
  // Stable file names work across platforms; the UTF-8 CSV contains human labels.
  function archive(w,index,tracks){
    const entries=regions(w,tracks).map((t,i)=>({
      file:"track-"+String(i+1).padStart(3,"0")+".wav",
      parts:splitParts(w,t.frame,t.end)
    }));
    entries.push({file:"tracks.csv",parts:[encoder.encode(csv(w,tracks))]},
      {file:"markers.tracklens.json",parts:[encoder.encode(session(w,index,tracks))]});
    let offset=0,centralSize=0;
    const local=[],central=[];
    for(const item of entries){
      const name=encoder.encode(item.file);
      const size=item.parts.reduce((n,p)=>n+p.length,0);
      const crc=item.parts.reduce((n,p)=>checksum(p,n),0);
      const head=new Uint8Array(30),v=viewOf(head);
      v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);
      v.setUint16(6,0x800,true);v.setUint16(12,33,true); // 1980-01-01
      v.setUint32(14,crc,true);v.setUint32(18,size,true);v.setUint32(22,size,true);
      v.setUint16(26,name.length,true);
      const directory=new Uint8Array(46),d=viewOf(directory);
      d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);
      directory.set(head.subarray(4),6);d.setUint32(42,offset,true);
      local.push(head,name,...item.parts);central.push(directory,name);
      offset+=head.length+name.length+size;
      centralSize+=directory.length+name.length;
    }
    const footer=new Uint8Array(22),d=viewOf(footer);
    d.setUint32(0,0x06054b50,true);d.setUint16(8,entries.length,true);
    d.setUint16(10,entries.length,true);d.setUint32(12,centralSize,true);d.setUint32(16,offset,true);
    return [...local,...central,footer];
  }

  return Object.freeze({limits,parse,decode,analyze,indexSteps,envelope,gaps,wav,splitParts,
    checksum,signature,time,parseTime,validLabel,validate,regions,insert,move,remove,
    history,session,restore,csv,cue,archive,concat});
});
