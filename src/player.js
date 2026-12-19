/* Scheduling never converts the entire file to float samples. */
(function(root){
  "use strict";
  const T=root.TrackLens;
  root.TrackLensPlayer=function(onTick,onStop,onError){
    let context,busy=false,id=0,base=0,last=0,rate=1,origin=0,interval,raf;
    const sources=new Set();
    function position(){
      return Math.max(base,Math.min(last,base+Math.floor((context.currentTime-origin)*rate)));
    }
    function stop(keep=false){
      ++id;
      if(!busy)return;
      const frame=keep?position():null;busy=false;
      clearInterval(interval);cancelAnimationFrame(raf);
      for(const src of sources){try{src.stop()}catch{}src.disconnect()}
      sources.clear();onStop(frame);
    }
    function fail(){
      stop();onError("playError");
    }
    async function start(w,start,end){
      stop();
      const session=++id;
      try{
        if(!context)context=new AudioContext();
        if(context.state!=="running")await context.resume();
        if(session!==id)return;
        rate=w.rate;base=start;last=end;busy=true;
        origin=context.currentTime+.04;
        let next=start;
        function feed(){
          if(!busy||session!==id)return;
          try{
            while(next<last && origin+(next-base)/rate<context.currentTime+2.5){
              const until=Math.min(last,next+rate*2);
              const block=T.decode(w,next,until);
              const buffer=context.createBuffer(w.channels,until-next,rate);
              block.forEach((data,c)=>buffer.copyToChannel(data,c));
              const src=context.createBufferSource();
              src.buffer=buffer;src.connect(context.destination);
              src.onended=()=>{sources.delete(src);src.disconnect()};
              const when=origin+(next-base)/rate;
              if(when<context.currentTime-.05)throw Error("underrun");
              sources.add(src);src.start(when);
              next=until;
            }
          }catch{fail()}
        }
        function tick(){
          if(!busy||session!==id)return;
          const frame=position();
          onTick(frame);
          if(frame>=last){stop(true);return}
          raf=requestAnimationFrame(tick);
        }
        interval=setInterval(feed,180);feed();tick();
      }catch{if(session===id)fail()}
    }
    return {start,stop,get active(){return busy}};
  };
})(globalThis);
