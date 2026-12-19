/* Night Market — original, deterministic five-phrase demo. No samples or network. */
(function(root,make){
  if(typeof module==="object"&&module.exports)module.exports=make(require("./wave.js"));
  else root.TrackLensDemo=make(root.TrackLens);
})(globalThis,function(T){
  "use strict";
  function build(){
    const rate=24000,frames=25*rate,data=new Uint8Array(frames*4),dv=new DataView(data.buffer);
    let seed=34127;
    const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1};
    const rad=Math.PI*2;
    const measures=[
      [60,64,67,74,71,67,64,67,74,76,71,67],
      [57,60,67,72,76,72,69,67,64,60,64,67],
      [53,60,64,69,72,76,74,72,69,65,64,60],
      [55,62,69,74,77,74,71,74,72,69,67,62],
      [60,67,71,74,76,79,74,71,67,64,62,60]
    ];
    const hz=n=>440*2**((n-69)/12);
    for(let i=0;i<frames;i++){
      const section=Math.floor(i/rate/5),t=i/rate-section*5-.34;
      if(t<0||t>=4.32)continue;
      const tones=measures[section],k=Math.min(11,Math.floor(t/.36)),note=t-k*.36;
      const step=Math.floor(k/3)*3,stroke=t-step*.36;
      const pitch=hz(tones[k]),bass=hz(tones[0]-12);
      const tail=Math.min(1,(4.32-t)*5,t*80);
      const key=rad*note*pitch;
      const pluck=(Math.sin(key)+.28*Math.sin(2.01*key)+.17*Math.sin(3.003*key))*
        Math.exp(-note*(4+k%3))*Math.min(1,note*270,(.36-note)*75);
      const sub=Math.sin(rad*stroke*bass)*Math.min(1,stroke*22,(1.08-stroke)*33)*Math.exp(-stroke*1.35);
      const tick=random()*Math.exp(-note*49)*Math.min(1,note*600);
      const end=Math.min(1,(1.08-stroke)*42,stroke*34);
      const pan=Math.sin(k*1.23+section);
      for(let c=0;c<2;c++){
        const side=c?1:-1;
        const bell=Math.sin(rad*stroke*hz(tones[step+2]+12)*(1+side*.002))*Math.exp(-stroke*2.35)*end;
        const value=(.39*pluck*(1+.27*pan*side)+.18*sub+.08*bell+.09*tick)*tail;
        dv.setInt16(i*4+c*2,Math.max(-32768,Math.min(32767,Math.round(value*32767))),true);
      }
    }
    return T.wav({frames,rate,channels:2,stride:4,code:1,bits:16,data});
  }
  return Object.freeze({build});
});
