/* File-only application. All authored labels are inserted as text, never markup. */
(function(){
  "use strict";
  const T=globalThis.TrackLens,P=globalThis.TrackLensPlot;
  const $=id=>document.getElementById(id);
  const el=(name,cls="",value="")=>{const node=document.createElement(name);node.className=cls;node.textContent=value;return node};
  const pad=n=>String(n).padStart(2,"0");
  const words={
    help:["使用说明","Help"],open:["打开 WAV","Open WAV"],export:["导出","Export"],selection:["选区","Range"],
    undo:["撤销标记编辑","Undo marker edit"],redo:["重做标记编辑","Redo marker edit"],minus:["缩小","Zoom out"],
    plus:["放大","Zoom in"],fit:["缩放至选区","Zoom to selection"],zoom:["显示全部","Show all"],
    home:["回到开头","Go to start"],play:["播放 / 空格","Play / Space"],pause:["暂停 / 空格","Pause / Space"],
    stop:["停止并回到选区起点","Stop and rewind"],add:["在此切分","Split here"],time:["定位播放头","Set playhead"],
    tracks:["分段","Segments"],label:["分段名称","Label"],start:["起点","Start"],length:["时长","Length"],
    actions:["操作","Actions"],restore:["导入标记","Load marks"],save:["保存标记","Save marks"],
    silence:["静音切分","Quiet gaps"],threshold:["阈值","Threshold"],quiet:["最短静音","Minimum gap"],
    hint:["拖动波形选区，拖动编号调整切点。空格播放，M 切分，Esc 取消选区。","Drag to select. Drag numbered flags to move cuts. Space plays, M splits, Esc clears."],
    demo:["载入示例","Load demo"],demoName:["原创示例","Original demo"],drop:["松开以载入 WAV 文件","Drop one WAV to open"],
    close:["关闭","Close"],cancel:["取消","Cancel"],confirm:["确定","Apply"],
    single:["单声道","Mono"],stereo:["立体声","Stereo"],surface:["波形播放头，左右键移动","Waveform playhead, use arrow keys to seek"],
    title:["TrackLens · WAV 分段工作台","TrackLens · WAV workbench"],
    reading:["正在分析波形…","Analyzing waveform…"],working:["正在准备文件…","Preparing file…"],
    selectHint:["拖动波形选择片段","Drag on waveform"],
    end:["终点（不包含）","End (exclusive)"],position:["时间或帧号","Time or frame"],
    precise:["输入 分:秒.毫秒、秒数或 #帧号。第一帧为 #0。","Enter minutes:seconds.milliseconds, seconds or #frame. The first frame is #0."],
    clear:["取消选区","Clear range"],seek:["选择这一段","Select segment"],listen:["试听这一段","Play segment"],
    download:["下载这一段","Download segment"],remove:["移除起点并合并到前段","Remove cut and merge into previous"],
    labels:["首段起点固定。其余起点可输入 #帧号 精确移动。","The first start is fixed. Enter #frame for precise changes to other starts."],
    played:["示例","Demo"],empty:["没有新切点","No new cuts"],preview:["试听静音交界","Audition quiet gaps"],
    gapNote:["橙色虚线是候选切点。每行显示切点时间和静音长度。点播放试听前后各 1 秒，点 + 添加这个切点。","Dashed orange lines are proposals. Rows show cut time and gap length. Play one second either side, or press + to add just that cut."],
    clips:["全部分段","All segments"],clipNote:["每段一个 WAV，附带 CSV 与 JSON 标记。","One WAV per segment plus a CSV and editable markers."],
    rangeClip:["选区音频","Selection"],source:["完整音频","Full audio"],labelsFile:["分段清单","Segment sheet"],
    cueFile:["曲目索引","Cue sheet"],cueNote:["引用原文件，向下取整到 1/75 秒。","References the original name. Rounded down to 1/75 s."],
    cueOff:["该文件名、切点数量或间隔不适用 CUE，请用 CSV。","Source name, track count or cut spacing cannot be represented. Use CSV."],
    labelsNote:["UTF-8，含精确帧号和秒数。","UTF-8 with exact frame offsets and seconds."],
    saveNote:["仅含切点和名称，不保存音频。","Labels and cuts only. Audio is not included."],
    exact:["分段保留原始音频帧，不做重采样或淡入淡出，移除源文件的元数据。","Segments preserve the original audio frames. No resampling, fades or source metadata."],
    replace:["当前标记尚未保存。继续将替换它们。","Your markers are unsaved. Continuing replaces them."],
    proceed:["继续替换","Replace"],loadMarks:["从标记文件恢复切点","Restore a marker file"],
    helpText:[
      ["拖入或打开 WAV。支持 8–96 kHz 的单声道或立体声，整数 PCM 8、16、24、32 位及 32 位浮点。上限 256 MiB。文件在本机处理。","Drop or open a WAV up to 256 MiB. Mono/stereo, 8–96 kHz, integer PCM 8/16/24/32-bit or 32-bit float. Files stay local."],
      ["点波形定位，拖动选区。点击时间码输入精确帧号。点击倍率重置缩放，拖动底部缩略图平移。","Click to seek, drag to select. Click a timecode for exact frame entry. Click the zoom factor to reset. Drag the overview to pan."],
      ["M 在播放头切分。点击编号选择整段，拖动波形上方的编号标记可微调。删除切点后与前段合并，不会丢弃音频。","M splits at the playhead. Select a segment by number. Drag a numbered flag to move a cut. Removing a cut merges into the previous segment without dropping audio."],
      ["静音以约 20 毫秒窗口中较响声道的 RMS 为准。忽略首尾和已有切点的静音。点击候选数量逐个试听。可撤销最近 64 次编辑。","Quiet gaps use the louder channel’s RMS in ~20 ms windows. Leading, trailing and already marked gaps are skipped. Click the proposal count to audition each. Undo up to 64 edits."],
      ["空格播放或暂停。波形聚焦时左右键移动 0.1 秒，加 Shift 移动 1 秒，加 Alt 移动 1 帧。Ctrl / ⌘ + S 保存标记，Z 撤销，Shift + Z 重做（均需修饰键）。","Space toggles playback. Focus the waveform and use arrows for 0.1 s, Shift for 1 s, Alt for one frame. Ctrl / ⌘ + S saves markers; use the modifier with Z or Shift + Z for undo or redo."],
      ["没有自动存档。导出标记 JSON，下次需打开同一音频再导入。浏览器试听可能重采样，导出的 WAV 使用原始音频帧。","No autosave. Export markers as JSON and reload them against the same audio. Preview may be resampled by the browser; WAV splits use the original frames."]
    ]
  };
  const errors={
    large:["文件超过 256 MiB。","This file exceeds 256 MiB."],
    container:["请选择一个 RIFF/WAVE 音频文件。","Choose a RIFF/WAVE file."],
    codec:["仅支持整数 PCM 或 Float32 WAV。请先转换压缩或扩展格式。","Use PCM or Float32 WAV. Convert compressed or extensible formats first."],
    channels:["仅支持单声道或立体声。","Only mono and stereo are supported."],
    rate:["采样率应为 8000–96000 Hz。","Use a sample rate from 8,000 to 96,000 Hz."],
    invalid:["WAV 结构无效、音频为空或文件不完整。","Invalid, empty or truncated WAV file."],
    float:["音频含无效浮点数。","The recording contains non-finite float samples."],
    cut:["请选择段内位置，不能与现有切点重叠。","Choose a position inside a segment, not an existing cut."],
    tracks:["分段数量不能超过 256。","A project can contain at most 256 segments."],
    order:["起点必须在相邻切点之间。","The new start must be between adjacent cuts."],
    label:["名称限 80 个字符，不可含控制符。","Use up to 80 units without control characters."],
    time:["时间超出范围，或终点早于起点。","Invalid time or range. The end must follow the start."],
    session:["标记文件格式不正确，现有编辑未变。","Invalid markers. No edits were applied."],
    mismatch:["标记与当前音频不匹配。请先打开对应的 WAV。","Markers do not match this audio. Load the matching WAV first."],
    playError:["无法开始或保持播放。请检查浏览器音频权限。","Playback could not start or keep up. Check browser audio access."],
    write:["无法准备下载。请尝试较小的选区。","Could not prepare the download. Try a smaller range."]
  };
  const paths={
    help:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9a3 3 0 1 1 4 3q-1 0-1 2M12 17h.1",
    open:"M12 16V4M6 10l6-6 6 6M4 16v4h16v-4",download:"M12 3v12M6 9l6 6 6-6M4 16v4h16v-4",
    undo:"M9 4l-6 6 6 6M3 10h10q8 0 8 9",redo:"M15 4l6 6-6 6M21 10h-10q-8 0-8 9",
    minus:"M5 12h14",plus:"M12 5v14M5 12h14",fit:"M9 4H4v5M15 4h5v5M4 15v5h5M20 15v5h-5",
    home:"M5 5v14M19 5L8 12l11 7z",play:"M7 4v16l13-8Z",pause:"M6 5h4v14H6zM14 5h4v14h-4z",
    stop:"M6 6h12v12H6z",split:"M12 3v18M4 7l4 5-4 5M20 7l-4 5 4 5",
    folder:"M3 19V5h7l3 3h8v11ZM3 11h18",save:"M4 4h13l3 3v13H4ZM8 4v5h7V4M8 20v-6h8v6",
    reset:"M4 10a8 8 0 1 1 1 6M4 4v6h6",close:"M6 6l12 12M6 18 18 6"
  };
  const linkedLocale = new URLSearchParams(location.search).get("lang")?.toLowerCase();
  const linkedLanguage = ["zh", "zh-cn", "zh-hans"].includes(linkedLocale) ? "zh"
    : linkedLocale === "en" ? "en" : null;
  let lang=linkedLanguage==="en"?1:0;
  let s=null,busy=false,toastTimer,opening=0;
  const t=k=>words[k][lang];
  function icon(key){
    const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
    const filled=["play","pause","stop","home"].includes(key);
    svg.setAttribute("class","icon");svg.setAttribute("aria-hidden","true");svg.setAttribute("viewBox","0 0 24 24");
    const p=document.createElementNS(svg.namespaceURI,"path");
    Object.entries({d:paths[key],stroke:"currentColor","stroke-width":1.75,"stroke-linecap":"round",
      "stroke-linejoin":"round",fill:filled?"currentColor":"none"}).forEach(([k,v])=>p.setAttribute(k,v));
    svg.append(p);return svg;
  }
  function label(node,value){node.setAttribute("aria-label",value);node.title=value}
  function localize(){
    $("notice").hidden=true;clearTimeout(toastTimer);
    document.documentElement.lang=lang?"en":"zh-CN";document.title=t("title");
    document.querySelectorAll("[data-icon],[data-text]").forEach(node=>{
      node.replaceChildren();
      if(node.dataset.icon)node.append(icon(node.dataset.icon));
      if(node.dataset.text)node.append(el("span","",t(node.dataset.text)));
      if(node.id&&words[node.id])label(node,t(node.id));
    });
    $("lang").textContent=lang?"中文":"EN";
    label($("lang"),lang?"切换至中文":"Switch to English");
    for(const key of ["time","surface","selection"])label($(key),t(key));
    if(s)render();
  }
  const modal=$("modal"),contents=$("contents");
  function dialog(title,locked=false){
    modal.dataset.locked=String(locked);
    $("close").hidden=locked;
    $("modalTitle").textContent=title;
    contents.replaceChildren();
    if(!modal.open)modal.showModal();
    modal.scrollTop=0;
  }
  const line=(value,cls="")=>contents.appendChild(el("p",cls,value));
  function btn(value,fn,cls="outline"){
    const b=el("button",cls,value);b.onclick=fn;return b;
  }
  function action(name,description,kind,fn,disabled=false){
    const b=btn("",()=>{modal.close();fn()},"file");
    const text=el("span","",name);
    if(description)text.append(el("small","",description));
    b.append(text,el("b","",kind));b.disabled=disabled;contents.append(b);return b;
  }
  function notify(message){
    clearTimeout(toastTimer);$("notice").textContent=message;$("notice").hidden=false;
    toastTimer=setTimeout(()=>$("notice").hidden=true,4200);
  }
  function fail(key){notify((errors[key]||errors.invalid)[lang])}
  const fmt=f=>T.time(f,s.audio.rate);
  const dirty=()=>s&&s.history.tracks!==s.saved;
  const tracks=()=>s.history.tracks;
  const regions=()=>T.regions(s.audio,tracks());
  function dismiss(){modal.close()}
  function replace(next){
    if(!dirty()){next();return}
    dialog(t("replace"));
    action(t("save"),t("saveNote"),"JSON",save);
    action(t("proceed"),"","→",next);
  }
  function demoTracks(){
    const names=lang?["Lanterns","Passing feet","Last bus"]:["巷口灯光","人群与风","最后一班车"];
    return names.map((label,i)=>({frame:i*240000,label}));
  }
  function setup(audio,index,name,demo=false){
    $("notice").hidden=true;clearTimeout(toastTimer);
    const history=T.history(audio,demo?demoTracks():[{frame:0,label:""}]);
    s={audio,index,name,history,saved:history.tracks,demo,
      cursor:demo?120000:0,selection:demo?[120000,240000]:null,
      lo:0,hi:audio.frames,gaps:[],preview:null,mini:null};
    render();
  }
  function sample(){
    pause();const audio=T.parse(globalThis.TrackLensDemo.build());
    setup(audio,T.analyze(audio),"Night Market.wav",true);
  }
  async function load(file){
    if(!file||busy)return;
    if(file.size>T.limits.bytes){fail("large");return}
    pause();busy=true;dialog(t("reading"),true);
    const progress=line(file.name);
    let issue="";
    try{
      const audio=T.parse(await file.arrayBuffer());
      const steps=T.indexSteps(audio);let step;
      do{
        step=steps.next();
        if(!step.done){
          progress.textContent=file.name+" · "+Math.floor(step.value*100)+"%";
          await new Promise(resolve=>setTimeout(resolve,0));
        }
      }while(!step.done);
      setup(audio,step.value,file.name);
    }catch(error){issue=error.message||"invalid"}
    finally{busy=false;modal.close()}
    if(issue)fail(issue);
  }
  async function restore(file){
    if(!file||busy)return;
    const source=s,id=++opening;
    try{
      if(file.size>T.limits.session)throw Error("session");
      const text=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
      if(source!==s||id!==opening)return;
      const marks=T.restore(s.audio,s.index,text);
      replace(()=>{pause();commit(marks);s.saved=tracks()});
    }catch(err){fail(err.message==="mismatch"?"mismatch":"session")}
  }
  function transport(){
    $("play").replaceChildren(icon(player.active?"pause":"play"));
    label($("play"),t(player.active?"pause":"play"));
    $("play").setAttribute("aria-pressed",String(player.active));
  }
  const player=globalThis.TrackLensPlayer(
    f=>{s.cursor=f;updateTime();if(P.reveal(s))P.paint(s);else P.overlay(s);transportIfNeeded()},
    f=>{if(f!==null){s.cursor=f;updateTime();P.overlay(s)}transport()},
    fail
  );
  function transportIfNeeded(){
    if($("play").getAttribute("aria-pressed")!==String(player.active))transport();
  }
  const pause=()=>player.stop(true);
  function seek(frame,selection=null,reveal=false){
    s.cursor=frame;s.selection=selection;
    if(reveal)P.reveal(s);
    updateTime();P.paint(s);
  }
  function toggle(){
    if(player.active){pause();return}
    const [start,end]=s.selection||[0,s.audio.frames];
    const from=s.cursor<start||s.cursor>=end?start:s.cursor;
    player.start(s.audio,from,end);
  }
  function choose(i,listen=false){
    pause();const r=regions()[i];
    seek(r.frame,[r.frame,r.end],true);if(listen)toggle();
  }
  function updateTime(){
    $("time").textContent=fmt(s.cursor);
    $("time").title=t("time")+" · #"+s.cursor;
    const selection=s.selection;
    $("span").textContent=selection?selection.map(fmt).join(" → "):t("selectHint");
    $("selection").title=t("selection")+(selection?" · #"+selection.join(" → #"):"");
    const scale=s.audio.frames/(s.hi-s.lo);
    $("zoom").textContent=(scale>100?Math.round(scale):Number(scale.toFixed(1)))+"×";
    $("minus").disabled=s.hi-s.lo>=s.audio.frames;
    $("plus").disabled=s.hi-s.lo<=128;
    $("fit").disabled=!selection;
    $("add").disabled=s.cursor===0||s.cursor>=s.audio.frames||
      tracks().length>=T.limits.tracks||tracks().some(r=>r.frame===s.cursor);
    const i=tracks().findLastIndex(r=>r.frame<=s.cursor);
    if($("rows").dataset.current!==String(i)){
      $("rows").querySelector(".current")?.classList.remove("current");
      $("rows").children[i]?.classList.add("current");$("rows").dataset.current=i;
    }
  }
  function updateGaps(){
    const db=Number($("threshold").value),secs=Number($("quiet").value);
    for(const node of [$("threshold"),$("quiet")]){
      const pos=100*(node.value-node.min)/(node.max-node.min);
      node.style.setProperty("--pos",pos+"%");
    }
    $("db").textContent=db+" dB";$("seconds").textContent=secs.toFixed(2)+" s";
    s.gaps=T.gaps(s.audio,s.index,db,secs,tracks());
    const n=s.gaps.length,tooMany=n+tracks().length>T.limits.tracks;
    $("inspect").textContent=lang?n+" proposed":n+" 个候选";
    $("inspect").disabled=!n;
    $("apply").textContent=!n?t("empty"):tooMany?(lang?"Too many cuts · adjust settings":"候选过多，请调整条件"):
      lang?"Add "+n+(n===1?" cut":" cuts"):"采用 "+n+" 个切点";
    $("apply").disabled=!n||tooMany;
  }
  function commit(list,rebuild=true){
    if(s.history.set(list)){
      if(rebuild)render();
      else refresh();
    }
  }
  function add(){
    if($("add").disabled){fail("cut");return}
    pause();
    if(s.cursor>0&&s.cursor<s.audio.frames&&!tracks().some(t=>t.frame===s.cursor))
      commit(T.insert(s.audio,tracks(),s.cursor));
    else fail("cut");
  }
  function refresh(){
    $("undo").disabled=!s.history.canUndo;$("redo").disabled=!s.history.canRedo;
    updateTime();updateGaps();transport();P.paint(s);
  }
  function render(){
    const w=s.audio;
    $("filename").textContent=s.name;
    $("meta").textContent=(s.demo?t("demoName")+"   /   ":"")+
      w.rate/1000+" kHz  ·  "+w.bits+"-bit "+(w.code===1?"PCM":"Float")+"  ·  "+
      t(w.channels===1?"single":"stereo")+"  /  "+fmt(w.frames);
    $("duration").textContent="/ "+fmt(w.frames);
    $("count").textContent=pad(tracks().length);$("rows").title=t("labels");
    const old=$("rows").scrollTop;
    const rowList=document.createDocumentFragment();
    for(const [i,r] of regions().entries()){
      const row=el("div","row"),n=pad(i+1);
      const idx=btn(n,()=>choose(i),"idx");label(idx,t("seek")+" "+n);
      const name=el("input","label");name.type="text";name.maxLength=T.limits.label;
      name.value=tracks()[i].label;name.placeholder="Track "+n;
      label(name,t("label")+" "+n);name.title=name.value||name.placeholder;
      name.onchange=()=>{
        if(!T.validLabel(name.value)){name.value=tracks()[i].label;fail("label");return}
        name.title=name.value||name.placeholder;
        commit(tracks().map((t,j)=>i===j?{...t,label:name.value}:t),false);
      };
      const start=el("input","start");
      start.type="text";start.value=fmt(r.frame);start.readOnly=i===0;
      label(start,t("start")+" "+n+" · #"+r.frame);
      start.onchange=()=>{
        if(!i)return;
        try{
          const frame=T.parseTime(start.value,w.rate);
          const fresh=T.move(s.audio,tracks(),i,frame);
          pause();s.cursor=frame;s.selection=null;P.reveal(s);
          commit(fresh,false);start.value=fmt(frame);
          label(start,t("start")+" "+n+" · #"+frame);
          const lengths=regions();
          for(const j of [i-1,i]){
            const item=$("rows").children[j].querySelector(".length");
            const value=lengths[j].end-lengths[j].frame;
            item.textContent=fmt(value);item.title="#"+value;
          }
        }catch(e){start.value=fmt(tracks()[i].frame);fail(e.message)}
      };
      for(const field of [name,start])field.addEventListener("keydown",event=>{
        if(event.isComposing)return;
        if(event.key==="Escape"){
          field.value=field===name?tracks()[i].label:fmt(tracks()[i].frame);
          field.blur();
        }else if(event.key==="Enter"){event.preventDefault();field.blur()}
      });
      const length=el("span","length",fmt(r.end-r.frame));length.title="#"+(r.end-r.frame);
      const group=el("div","actions");
      for(const [key,keyIcon,fn] of [
        ["listen","play",()=>choose(i,true)],
        ["download","download",()=>{const segment=regions()[i];split(segment.frame,segment.end,"track-"+String(i+1).padStart(3,"0")+".wav")}],
        ["remove","close",()=>{pause();commit(T.remove(w,tracks(),i))}]
      ]){
        const button=btn("",fn,key);button.append(icon(keyIcon));label(button,t(key)+" "+n);
        if(key==="remove"&&i===0)button.disabled=true;
        group.append(button);
      }
      row.append(idx,name,start,length,group);rowList.append(row);
    }
    $("rows").replaceChildren(rowList);$("rows").scrollTop=old;
    $("rows").dataset.current="-1";refresh();
  }
  function browseGaps(){
    pause();dialog(t("preview"));line(t("gapNote"));
    const list=el("div","gapList");
    let offset=0;
    modal.addEventListener("close",()=>pause(),{once:true});
    const more=btn(lang?"Show more":"显示更多",nextPage,"outline");
    function nextPage(){
      const until=Math.min(offset+40,s.gaps.length);
      for(;offset<until;offset++){
        const g=s.gaps[offset];
        const row=el("div","gapRow"),time=fmt(g.frame);
        const preview=btn("",()=>{
          pause();
          const a=Math.max(0,g.frame-s.audio.rate),b=Math.min(s.audio.frames,g.frame+s.audio.rate);
          seek(g.frame,[a,b],true);
          player.start(s.audio,a,b);
        },"gapPlay");
        preview.append(icon("play"),el("span","",time+" · "+fmt(g.end-g.start)));
        label(preview,t("preview")+" "+time);
        const accept=btn("",()=>{
          pause();dismiss();s.cursor=g.frame;s.selection=null;P.reveal(s);
          commit(T.insert(s.audio,tracks(),g.frame));
        },"gapAdd");
        accept.append(icon("plus"));label(accept,t("add")+" "+time);
        accept.disabled=tracks().length>=T.limits.tracks;
        row.append(preview,accept);list.append(row);
      }
      more.hidden=offset===s.gaps.length;
    }
    contents.append(list,more);nextPage();
  }
  function precision(selection){
    pause();dialog(t(selection?"selection":"time"));line(t("precise"));
    const fields=[];
    function field(key,value){
      const name=el("label","",t(key)+" · "+fmt(value));
      const input=el("input");input.type="text";input.id="exact"+fields.length;name.htmlFor=input.id;
      input.value="#"+value;input.maxLength=28;
      contents.append(name,input);fields.push(input);
    }
    if(selection){
      field("start",s.selection?.[0]??Math.min(s.cursor,s.audio.frames-1));
      field("end",s.selection?.[1]??s.audio.frames);
    }else field("position",s.cursor);
    const status=line("","error"),buttons=el("div","dialogBtns");
    function apply(){
      try{
        const values=fields.map(f=>T.parseTime(f.value,s.audio.rate)),a=values[0],b=values[1];
        if(a>s.audio.frames||(selection&&(a>=b||b>s.audio.frames)))throw Error("time");
        dismiss();seek(a,selection?values:null,true);
      }catch{status.textContent=errors.time[lang]}
    }
    if(selection&&s.selection)buttons.append(btn(t("clear"),()=>{dismiss();seek(s.cursor)}));
    buttons.append(btn(t("confirm"),apply,"primary"));contents.append(buttons);
    fields[0].focus();fields[0].select();
    for(const input of fields)input.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();apply()}};
  }
  function download(name,parts,type){
    try{
      const href=URL.createObjectURL(new Blob(parts,{type}));
      const a=el("a");a.href=href;a.download=name;document.body.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(href),30000);return true;
    }catch{fail("write");return false}
  }
  function save(){
    const data=T.session(s.audio,s.index,tracks());
    if(download("markers.tracklens.json",[data],"application/json"))s.saved=tracks();
  }
  const split=(a,b,name)=>download(name,T.splitParts(s.audio,a,b),"audio/wav");
  async function zip(){
    pause();busy=true;dialog(t("working"),true);line(t("clips"));
    await new Promise(resolve=>setTimeout(resolve,30));
    try{
      const parts=T.archive(s.audio,s.index,tracks());
      if(download("tracklens.zip",parts,"application/zip"))s.saved=tracks();
    }catch{fail("write")}
    finally{busy=false;dismiss()}
  }
  function exportPanel(){
    pause();dialog(t("export"));
    action(t("clips")+" · "+tracks().length,t("clipNote"),"ZIP",zip);
    action(t("rangeClip"),s.selection?s.selection.map(fmt).join(" → "):t("selectHint"),"WAV",
      ()=>split(...s.selection,"selection.wav"),!s.selection);
    action(t("source"),s.name,"WAV",()=>split(0,s.audio.frames,/\.wave?$/i.test(s.name)?s.name:s.name+".wav"));
    action(t("labelsFile"),t("labelsNote"),"CSV",()=>download("tracks.csv",[T.csv(s.audio,tracks())],"text/csv;charset=utf-8"));
    let cue=null;
    try{cue=T.cue(s.audio,tracks(),s.name)}catch{}
    action(t("cueFile"),t(cue?"cueNote":"cueOff"),"CUE",
      ()=>download("tracks.cue",[cue],"text/plain;charset=utf-8"),!cue);
    action(t("save"),t("saveNote"),"JSON",save);
    line(t("exact"));
  }
  function zoom(factor){
    if(!factor){s.lo=0;s.hi=s.audio.frames}
    else P.zoom(s,factor);
    P.paint(s);updateTime();
  }
  function navigate(redo){
    if(redo?s.history.redo():s.history.undo()){pause();render()}
  }
  function attach(id,fn){$(id).onclick=fn}
  attach("play",toggle);
  attach("stop",()=>{player.stop();seek(s.selection?.[0]??0,s.selection,true)});
  attach("home",()=>{player.stop();seek(0,null,true)});
  attach("open",()=>$("audioFile").click());
  attach("restore",()=>$("projectFile").click());
  attach("export",exportPanel);attach("save",save);
  attach("add",add);attach("inspect",browseGaps);attach("close",dismiss);
  attach("time",()=>precision(false));attach("selection",()=>precision(true));
  attach("demo",()=>replace(sample));
  attach("apply",()=>{
    if($("apply").disabled)return;
    const list=tracks().concat(s.gaps.map(g=>({frame:g.frame,label:""}))).sort((a,b)=>a.frame-b.frame);
    pause();commit(list);
  });
  attach("help",()=>{pause();dialog(t("help"));for(const value of words.helpText)line(value[lang])});
  attach("undo",()=>navigate(false));attach("redo",()=>navigate(true));
  attach("lang",()=>{
    lang=1-lang;
    if(s.demo&&!s.history.canUndo&&!s.history.canRedo&&!dirty()){
      s.history=T.history(s.audio,demoTracks());s.saved=tracks();
    }
    localize();
  });
  attach("minus",()=>zoom(2));attach("plus",()=>zoom(.5));attach("zoom",()=>zoom(0));
  attach("fit",()=>{
    if(!s.selection)return;
    [s.lo,s.hi]=s.selection;
    P.paint(s);updateTime();
  });
  for(const key of ["threshold","quiet"])$(key).oninput=()=>{updateGaps();P.paint(s)};
  $("audioFile").onchange=()=>{
    const file=$("audioFile").files[0];$("audioFile").value="";
    if(file)replace(()=>load(file));
  };
  $("projectFile").onchange=()=>{
    const file=$("projectFile").files[0];$("projectFile").value="";restore(file);
  };
  modal.addEventListener("cancel",e=>{if(modal.dataset.locked==="true")e.preventDefault()});
  document.addEventListener("dragover",e=>{
    if(!e.dataTransfer.types.includes("Files"))return;
    e.preventDefault();if(!modal.open)$("drop").hidden=false;
  });
  document.addEventListener("dragleave",e=>{if(!e.relatedTarget)$("drop").hidden=true});
  document.addEventListener("drop",e=>{
    e.preventDefault();$("drop").hidden=true;
    if(busy||modal.open)return;
    const files=e.dataTransfer.files;
    if(files.length===1){const file=files[0];replace(()=>load(file))}
    else fail("container");
  });
  document.addEventListener("keydown",e=>{
    if(!s||busy||modal.open||e.repeat||e.isComposing)return;
    const key=e.key.toLowerCase(),modifier=e.ctrlKey||e.metaKey;
    if(modifier&&key==="s"){
      e.preventDefault();if(e.target.tagName==="INPUT")e.target.blur();save();return;
    }
    if(e.target.tagName==="INPUT"||e.altKey)return;
    if(modifier&&(key==="z"||key==="y")){
      e.preventDefault();navigate(e.shiftKey||key==="y");return;
    }
    if(modifier)return;
    if(e.code==="Space"&&e.target.tagName!=="BUTTON"){e.preventDefault();toggle()}
    else if(key==="m")add();
    else if(key==="escape"){pause();seek(s.cursor)}
    else if(key==="+"||key==="=")zoom(.5);
    else if(key==="-")zoom(2);
  });
  document.addEventListener("visibilitychange",()=>{if(document.hidden)pause()});
  P.connect(()=>busy?null:s,{pause,seek,choose,commit,time:updateTime});
  localize();sample();
})();
