(function(root){
  "use strict";
  const T=root.TrackLens;
  const foam="#91d9d4",amber="#ffa265";
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  function ctx(canvas){
    const w=canvas.clientWidth,h=canvas.clientHeight,ratio=Math.min(3,devicePixelRatio||1);
    const cw=Math.round(w*ratio),ch=Math.round(h*ratio);
    if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch}
    const c=canvas.getContext("2d");c.setTransform(cw/w,0,0,ch/h,0,0);
    c.clearRect(0,0,w,h);
    return {c,w,h};
  }
  function range(s){return s.hi-s.lo}
  const xOf=(s,w,f)=>w*(f-s.lo)/range(s);
  function frameAt(event,el,lo,hi){
    const r=el.getBoundingClientRect();
    return Math.round(lo+(hi-lo)*clamp((event.clientX-r.left)/r.width,0,1));
  }
  function wave(c,w,data,h,y,selection){
    const count=data.length,step=w/count;
    for(let i=0;i<count;i++){
      const x=step*i;
      const inside=selection&&x>=selection[0]&&x<selection[1];
      const half=Math.max(.4,Math.min(1,data[i])*h/2);
      c.fillStyle=inside?amber:foam;
      c.fillRect(x,y-half,Math.max(1,step*.86),2*half);
    }
  }
  function ticks(s,w){
    const aim=(range(s)/s.audio.rate)/(w/90);
    const base=10**Math.floor(Math.log10(aim));
    const major=Math.max(1/s.audio.rate,[1,2,5,10].find(n=>n*base>=aim)*base);
    const big=Math.max(1,Math.round(major*s.audio.rate));
    const lo=Math.ceil(s.lo/big)*big;
    const marks=[];
    for(let frame=lo;frame<=s.hi;frame+=big)marks.push(frame);
    return {marks,big};
  }
  function paint(s){
    const {c,w,h}=ctx(document.getElementById("peaks"));
    if(!w||!h)return;
    const {audio,index,lo,hi,selection}=s;
    const x=f=>xOf(s,w,f);
    const band=selection?[x(selection[0]),x(selection[1])]:null;
    const top=30;
    c.fillStyle="#10171c";c.fillRect(0,0,w,h);
    c.fillStyle="#161e24";c.fillRect(0,0,w,top);
    if(band){c.fillStyle="#352c29";c.fillRect(band[0],top,band[1]-band[0],h-top)}
    const {marks,big}=ticks(s,w);
    const step=big/5;
    c.font="12px Consolas, monospace";c.textBaseline="middle";
    for(let i=-1;i<marks.length;i++){
      const f=i<0?(marks[0]??hi)-big:marks[i],xp=Math.round(x(f));
      if(xp>=0&&xp<w-42){
        const label=big<audio.rate/1000?"#"+f:
          (big%audio.rate?T.time(f,audio.rate):T.time(f,audio.rate).split(".")[0]);
        c.fillStyle="#a5b1b8";c.fillText(label,xp+7,14);
      }
      for(let j=0;j<5;j++){
        const xx=Math.round(x(f+j*step));
        c.fillStyle=j?"#34424b40":"#3f505a62";c.fillRect(xx,top,1,h-top);
        c.fillStyle="#455661";c.fillRect(xx,j?top-4:top-9,1,j?4:9);
      }
    }
    const ch=(h-top)/audio.channels;
    const data=T.envelope(audio,index,lo,hi,Math.min(w,14000));
    for(let i=0;i<audio.channels;i++){
      const y=top+ch*(i+.5);
      c.fillStyle="#32414a";c.fillRect(0,y,w,1);
      wave(c,w,data[i],ch*.97,y,band);
    }
    if(audio.channels===2){c.fillStyle="#64707848";c.fillRect(0,top+ch,w,1)}
    if(band){
      c.fillStyle=amber;
      for(const xx of band)c.fillRect(Math.round(xx),top,1.3,h-top);
    }
    c.strokeStyle=amber;c.setLineDash([4,5]);c.lineWidth=1.3;
    let lastX=-1e9;
    for(const g of s.gaps){
      const xx=Math.round(x(g.frame));
      if(xx<0||xx>w||xx-lastX<5)continue;
      lastX=xx;
      c.beginPath();c.moveTo(xx,top);c.lineTo(xx,h);c.stroke();
      c.fillStyle=amber;c.beginPath();c.moveTo(xx-4,top);c.lineTo(xx+4,top);c.lineTo(xx,top+7);c.fill();
    }
    c.setLineDash([]);
    overlay(s);overview(s);
  }
  function overview(s){
    const {c,w,h}=ctx(document.getElementById("overview"));
    if(!w||!h)return;
    if(s.mini?.length!==w){
      const all=T.envelope(s.audio,s.index,0,s.audio.frames,w);
      s.mini=all[0];
      if(all[1])for(let i=0;i<w;i++)s.mini[i]=Math.max(s.mini[i],all[1][i]);
    }
    c.fillStyle="#1a2026";c.fillRect(0,0,w,h);
    const px=w/s.audio.frames;
    wave(c,w,s.mini,h*.73,h*.5,s.selection?.map(f=>f*px));
    if(s.lo||s.hi<s.audio.frames){
      const a=s.lo*px,b=s.hi*px;
      c.fillStyle="#0a0e14ad";c.fillRect(0,0,a,h);c.fillRect(b,0,w-b,h);
      c.strokeStyle=foam;c.lineWidth=1.4;c.strokeRect(a,2,Math.max(2,b-a),h-4);
    }
  }
  // Numbered handles must stay individually targetable, even on dense long
  // recordings. Always reserve room for the playhead's current segment.
  function flags(s,width){
    const tracks=s.preview||s.history.tracks;
    const visible=[];
    let current=null;
    for(let i=1;i<tracks.length;i++){
      const x=Math.round(xOf(s,width,tracks[i].frame));
      if(x<0||x>width)continue;
      const size=i>=99?36:28,left=x+size>width?x-size:x;
      const item={i,x,size,left};
      visible.push(item);
      if(tracks[i].frame<=s.cursor&&s.cursor<(tracks[i+1]?.frame??s.audio.frames+1))current=item;
    }
    const selected=new Set();
    if(current)selected.add(current.i);
    let next=0;
    for(const item of visible){
      if(item.left<next)continue;
      const right=item.left+item.size;
      if(current&&item!==current&&right+6>current.left&&item.left<current.left+current.size+6)continue;
      selected.add(item.i);next=right+6;
    }
    return {visible,selected};
  }
  function overlay(s){
    const el=document.getElementById("surface");
    const {c,w,h}=ctx(el);
    if(!w||!h)return;
    const {visible,selected}=flags(s,w);
    c.font="bold 12px Consolas, monospace";c.textBaseline="middle";
    c.fillStyle="#91d9d443";
    for(const item of visible)if(!selected.has(item.i))c.fillRect(item.x,30,1,h-30);
    for(const {i,x,size,left} of visible){
      if(!selected.has(i))continue;
      c.fillStyle=foam;c.fillRect(x,30,1.6,h-30);
      c.fillRect(left,30,size,21);c.fillStyle="#101b20";c.fillText(String(i+1).padStart(2,"0"),left+6,41);
    }
    const x=Math.round(xOf(s,w,s.cursor));
    if(x>=0&&x<=w){
      c.fillStyle="#ffddb7";c.fillRect(Math.min(w-1,x),0,1.5,h);
      c.beginPath();c.moveTo(x-5,0);c.lineTo(x+5,0);c.lineTo(x+5,6);
      c.lineTo(x,12);c.lineTo(x-5,6);c.fill();
    }
    el.setAttribute("aria-valuemax",s.audio.frames);
    el.setAttribute("aria-valuenow",s.cursor);
    el.setAttribute("aria-valuetext",T.time(s.cursor,s.audio.rate));
  }
  function connect(get,actions){
    const el=document.getElementById("surface"),strip=document.getElementById("overview");
    let drag=null,overviewId=null;
    const hit=(s,e)=>{
      const r=el.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
      if(y<26||y>57)return -1;
      const {visible,selected}=flags(s,el.clientWidth);
      for(const {i,left,size} of visible){
        if(selected.has(i)&&x>=left-3&&x<=left+size+3)return i;
      }
      return -1;
    };
    el.addEventListener("pointerdown",e=>{
      const s=get();if(!s||e.button!==0||drag||!e.isPrimary)return;
      actions.pause();
      const frame=frameAt(e,el,s.lo,s.hi),mark=hit(s,e);
      drag={id:e.pointerId,x:e.clientX,frame,mark,s,old:s.cursor,selection:s.selection,moved:false};
      el.setPointerCapture(e.pointerId);el.focus({preventScroll:true});
      if(mark<0)actions.seek(frame,null);
    });
    function update(e){
      const s=get();if(!s)return;
      if(!drag){el.style.cursor=hit(s,e)>0?"ew-resize":"crosshair";return}
      if(e.pointerId!==drag.id||s!==drag.s)return;
      if(!drag.moved && Math.abs(e.clientX-drag.x)<3)return;
      drag.moved=true;
      const frame=frameAt(e,el,s.lo,s.hi);
      if(drag.mark>0){
        const i=drag.mark,tracks=s.history.tracks;
        const f=clamp(frame,tracks[i-1].frame+1,(tracks[i+1]?.frame??s.audio.frames)-1);
        s.preview=T.move(s.audio,tracks,i,f);
        s.cursor=f;overlay(s);actions.time();
      }else{
        const a=Math.min(drag.frame,frame),b=Math.max(drag.frame,frame);
        actions.seek(a,a===b?null:[a,b]);
      }
    }
    el.addEventListener("pointermove",update);
    function finish(e,cancel){
      if(!drag||drag.id!==e.pointerId)return;
      const d=drag,s=get();drag=null;
      if(!s||s!==d.s)return;
      const preview=s.preview;s.preview=null;
      if(cancel)actions.seek(d.old,d.selection);
      else if(preview)actions.commit(preview);
      else if(d.mark>0)actions.choose(d.mark);
      else paint(s);
    }
    el.addEventListener("pointerup",e=>{update(e);finish(e,false)});
    el.addEventListener("pointercancel",e=>finish(e,true));
    el.addEventListener("lostpointercapture",e=>finish(e,true));
    el.addEventListener("keydown",e=>{
      const s=get();if(!s)return;
      let frame=s.cursor;
      if(e.key==="ArrowLeft"||e.key==="ArrowRight"){
        frame+=(e.key==="ArrowLeft"?-1:1)*(e.altKey?1:Math.round(s.audio.rate*(e.shiftKey?1:.1)));
      }else if(e.key==="Home")frame=0;
      else if(e.key==="End")frame=s.audio.frames;
      else return;
      e.preventDefault();actions.pause();actions.seek(clamp(frame,0,s.audio.frames),null,true);
    });
    function pan(e){
      const s=get();if(!s||overviewId!==e.pointerId)return;
      const at=frameAt(e,strip,0,s.audio.frames),n=range(s);
      if(n===s.audio.frames){actions.pause();actions.seek(at,null);return}
      s.lo=clamp(Math.round(at-n*.5),0,s.audio.frames-n);s.hi=s.lo+n;paint(s);
    }
    strip.addEventListener("pointerdown",e=>{
      if(!get()||e.button!==0||!e.isPrimary)return;
      overviewId=e.pointerId;strip.setPointerCapture(overviewId);pan(e);
    });
    strip.addEventListener("pointermove",pan);
    strip.addEventListener("lostpointercapture",()=>{overviewId=null});
    new ResizeObserver(()=>{const s=get();if(s)paint(s)}).observe(el);
  }
  function zoom(s,factor,anchor=s.cursor){
    const full=s.audio.frames,old=range(s);
    const n=clamp(Math.round(old*factor),Math.min(full,128),full);
    if(anchor<s.lo||anchor>s.hi)anchor=(s.lo+s.hi)/2;
    const pos=(anchor-s.lo)/old;
    s.lo=clamp(Math.round(anchor-pos*n),0,full-n);s.hi=s.lo+n;
  }
  function reveal(s){
    if(s.cursor>=s.lo&&s.cursor<=s.hi)return false;
    const n=range(s);
    s.lo=clamp(Math.round(s.cursor-.32*n),0,s.audio.frames-n);s.hi=s.lo+n;return true;
  }
  root.TrackLensPlot=Object.freeze({paint,overlay,connect,zoom,reveal});
})(globalThis);
