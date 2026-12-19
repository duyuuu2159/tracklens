/* Optional integration suite. Run with playwright-core and an installed browser. */
"use strict";
const path=require("node:path"),fs=require("node:fs"),a=require("node:assert/strict");
const {pathToFileURL}=require("node:url"),{chromium}=require("playwright-core");
const T=require("../src/wave.js"),Demo=require("../src/demo.js");
const url=pathToFileURL(path.resolve(process.env.STUDIO_PATH||"index.html")).href;
const out=path.resolve(process.env.QA_OUT||"dist/qa");
fs.mkdirSync(out,{recursive:true});
const destination=file=>path.join(out,file);
const widths=[320,350,375,390,412,436,480,580,581,660,700,755,756,768,900,960,961,1024,1180,1181,1280,1360,1440,1600];
const desktop={width:1360,height:890};
const buffer=v=>Buffer.from(v);
const inspect=(p,name)=>p.screenshot({path:destination(name+".png"),fullPage:true});
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.BROWSER_EXE,headless:true});
  const requests=[],exceptions=[];
  try{
    async function open(opts={},disableAudio=false){
      const p=await browser.newPage({viewport:desktop,locale:"zh-CN",acceptDownloads:true,...opts});
      p.setDefaultTimeout(7500);
      p.on("request",r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
      p.on("pageerror",err=>exceptions.push(err.message));
      await p.context().setOffline(true);
      await p.addInitScript(disable=>{
        for(const name of ["localStorage","sessionStorage"])Object.defineProperty(window,name,{get(){throw Error("storage disabled")}});
        if(disable){Object.defineProperty(window,"AudioContext",{value:undefined});return}
        // Insert an analyser in the audio path; do not mock playback or the clock.
        const original=AudioBufferSourceNode.prototype.connect;
        window.meters=[];
        AudioBufferSourceNode.prototype.connect=function(destination,...args){
          const meter=this.context.createAnalyser();
          original.call(this,meter);meter.connect(destination,...args);
          window.meters.push(meter);return destination;
        };
        window.highest=0;
        function read(){
          const values=new Float32Array(2048);
          for(const meter of window.meters){
            meter.getFloatTimeDomainData(values);
            for(const x of values)window.highest=Math.max(window.highest,Math.abs(x));
          }
          requestAnimationFrame(read);
        }
        requestAnimationFrame(read);
      },disableAudio);
      await p.goto(url);await p.waitForSelector("#rows .row");
      return p;
    }
    const p=await open();
    const click=id=>p.locator("#"+id).click();
    const text=id=>p.locator("#"+id).innerText();
    const row=(n,field)=>p.locator("#rows .row").nth(n).locator("."+field);
    const menu=i=>p.locator("#contents .file").nth(i).click();
    async function download(file,fn){
      const wait=p.waitForEvent("download");
      await fn();
      const dl=await wait;
      await dl.saveAs(destination(file));
      return fs.readFileSync(destination(file));
    }
    async function exportFile(file,idx){await click("export");return download(file,()=>menu(idx))}
    async function setFile(id,name,content,mimeType="audio/wav"){
      await p.setInputFiles("#"+id,{name,buffer:buffer(content),mimeType});
    }
    const demo=Demo.build(),w=T.parse(demo),ix=T.analyze(w);
    const tracks=["巷口灯光","人群与风","最后一班车"].map((label,i)=>({label,frame:240000*i}));
    a.equal(await text("count"),"03");
    a.equal(await text("inspect"),"2 个候选");
    a.equal(await text("span"),"00:05.000 → 00:10.000");
    await inspect(p,"desktop-zh");
    await click("play");
    await p.waitForFunction(()=>window.highest>.05);
    const peak=await p.evaluate(()=>window.highest);
    a.ok(peak>.05);
    await click("play");a.equal(await p.getAttribute("#play","aria-pressed"),"false");
    a.notEqual(await text("time"),"00:05.000");
    await click("stop");a.equal(await text("time"),"00:05.000");
    await click("export");await inspect(p,"export");await click("close");
    const full=await exportFile("Night Market.wav",2);
    a.deepEqual(full,buffer(demo));
    const selected=await exportFile("selection.wav",1);
    a.deepEqual(selected,buffer(T.wav(w,120000,240000)));
    const region=await download("track-002.wav",()=>row(1,"download").click());
    a.deepEqual(region,buffer(T.wav(w,240000,480000)));
    const csv=await exportFile("tracks.csv",3);
    a.equal(csv.toString(),T.csv(w,tracks));
    const cue=await exportFile("tracks.cue",4);
    a.equal(cue.toString(),T.cue(w,tracks,"Night Market.wav"));
    const sidecar=await exportFile("markers.tracklens.json",5);
    a.deepEqual(T.restore(w,ix,sidecar.toString()),tracks);
    const zip=await exportFile("tracklens.zip",0);
    a.deepEqual(zip,buffer(T.concat(T.archive(w,ix,T.restore(w,ix,sidecar.toString())))));
    await click("inspect");await p.locator(".gapAdd").first().click();
    a.equal(await text("count"),"04");a.equal(await text("inspect"),"1 个候选");
    await click("undo");a.equal(await text("count"),"03");
    await click("apply");a.equal(await text("count"),"05");a.equal(await p.isDisabled("#apply"),true);
    await click("undo");await click("redo");a.equal(await text("count"),"05");
    await click("undo");
    await p.locator("#quiet").fill("1.45");a.equal(await text("inspect"),"0 个候选");
    await p.locator("#quiet").fill("0.5");a.equal(await text("inspect"),"2 个候选");
    await p.locator("#threshold").fill("-60");a.equal(await text("db"),"-60 dB");
    await p.locator("#threshold").fill("-36");
    const r=await p.locator("#surface").boundingBox();
    async function drag(from,to,y){
      await p.mouse.move(r.x+r.width*from,r.y+y);
      await p.mouse.down();await p.mouse.move(r.x+r.width*to,r.y+y,{steps:10});await p.mouse.up();
    }
    await drag(.31,.17,90);
    const selectedRange=await text("span");a.match(selectedRange,/00:04\.2\d\d → 00:07\.7\d\d/);
    await click("fit");a.match(await text("zoom"),/^7/);
    await click("plus");a.match(await text("zoom"),/^14/);
    await click("minus");await click("zoom");a.equal(await text("zoom"),"1×");
    await drag(.403,.47,40);
    a.match(await row(1,"start").inputValue(),/00:11\.7/);
    await click("undo");a.equal(await row(1,"start").inputValue(),"00:10.000");
    await row(1,"start").fill("#239999");await row(1,"start").press("Enter");
    a.ok((await row(1,"start").getAttribute("title")).includes("#239999"));
    await row(1,"start").fill("#0");await row(1,"start").press("Enter");
    a.match(await text("notice"),/相邻/);
    await row(1,"label").fill("新标签 & 晨光");await row(1,"label").press("Enter");
    const edited=await download("edits.json",()=>click("save"));
    a.deepEqual(T.restore(w,ix,edited.toString())[1],{frame:239999,label:"新标签 & 晨光"});
    await row(1,"remove").click();a.equal(await text("count"),"02");
    await p.setInputFiles("#projectFile",destination("markers.tracklens.json"));await menu(1);
    a.equal(await text("count"),"03");
    await click("selection");await p.fill("#exact0","#10");await p.fill("#exact1","#5");
    await p.press("#exact1","Enter");a.ok(await p.isVisible("#contents .error"));
    await p.fill("#exact1","#11");await p.press("#exact1","Enter");
    const one=await exportFile("single-frame.wav",1);
    a.equal(T.parse(one).frames,1);a.deepEqual(one,buffer(T.wav(w,10,11)));
    await click("fit");await click("zoom");
    await p.locator("#surface").focus();await p.keyboard.press("Alt+ArrowRight");
    a.equal(await p.getAttribute("#surface","aria-valuenow"),"11");
    await p.keyboard.press("m");a.equal(await text("count"),"04");
    await click("export");a.ok(await p.locator("#contents .file").nth(4).isDisabled());await click("close");
    await click("undo");
    await click("time");await p.fill("#exact0","00:03.250");await p.press("#exact0","Enter");
    a.equal(await text("time"),"00:03.250");
    await click("add");a.equal(await text("count"),"04");await click("undo");
    await click("home");a.equal(await text("time"),"00:00.000");
    await click("stop");
    await setFile("audioFile","broken.wav",Buffer.from("not audio"));
    await p.waitForFunction(()=>document.getElementById("notice").textContent.includes("RIFF"));
    a.equal(await text("filename"),"Night Market.wav");a.equal(await text("count"),"03");
    await setFile("projectFile","invalid.json",Buffer.from("{}"),"application/json");
    await p.waitForFunction(()=>document.getElementById("notice").textContent.includes("不正确"));
    a.equal(await text("count"),"03");
    const channels=1,frames=8015;
    const raw=Uint8Array.from({length:frames*3},(_,i)=>(i*31+17)&255);
    const imported=T.wav({channels,frames,rate:8000,code:1,bits:24,stride:3,data:raw});
    fs.writeFileSync(destination("input24.wav"),imported);
    await setFile("audioFile","现场录音.wav",imported);
    await p.waitForFunction(()=>document.getElementById("filename").textContent==="现场录音.wav");
    a.equal(await text("count"),"01");a.match(await text("meta"),/24-bit/);
    await p.setInputFiles("#projectFile",destination("markers.tracklens.json"));
    await p.waitForFunction(()=>document.getElementById("notice").textContent.includes("不匹配"));
    a.equal(await text("count"),"01");
    await click("time");await p.fill("#exact0","#4001");await p.press("#exact0","Enter");
    await click("add");
    const archive24=await exportFile("split24.zip",0);
    a.ok(archive24.length>raw.length);
    await row(1,"listen").click();
    await p.waitForFunction(()=>document.getElementById("play").getAttribute("aria-pressed")==="true");
    await p.waitForFunction(()=>document.getElementById("play").getAttribute("aria-pressed")==="false");
    a.equal(await p.getAttribute("#surface","aria-valuenow"),String(frames));
    await p.evaluate(()=>{
      const old=document.getElementById("filename").textContent;
      const dt=new DataTransfer();
      dt.items.add(new File([TrackLensDemo.build()],"dropped.wav",{type:"audio/wav"}));
      document.dispatchEvent(new DragEvent("drop",{dataTransfer:dt,bubbles:true,cancelable:true}));
      return old;
    });
    await p.waitForFunction(()=>document.getElementById("filename").textContent==="dropped.wav");
    a.equal(await text("count"),"01");
    await click("demo");
    for(const language of ["zh","en"]){
      if(language==="en"){await click("lang");await inspect(p,"desktop-en")}
      for(const width of widths){
        await p.setViewportSize({width,height:width<580?844:890});
        const issues=await p.evaluate(async()=>{
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
          const failures=[];
          if(document.documentElement.scrollWidth>innerWidth)failures.push("page");
          for(const node of document.querySelectorAll("header,nav,main,.transport,.clock,.row,.summary,.caption,.lower,button")){
            if(!node.clientWidth)continue;
            const r=node.getBoundingClientRect();
            if(r.left< -1||r.right>innerWidth+1||node.scrollWidth>node.clientWidth+2)
              failures.push([node.id||node.className,node.scrollWidth,node.clientWidth]);
          }
          return failures;
        });
        a.deepEqual(issues,[],language+" "+width+" "+JSON.stringify(issues));
      }
      await p.setViewportSize(desktop);
    }
    const m=await open({viewport:{width:390,height:844},hasTouch:true,deviceScaleFactor:1});
    await inspect(m,"mobile");
    await m.tap("#surface",{position:{x:120,y:113}});
    await m.tap("#add");a.equal(await m.innerText("#count"),"04");
    await m.tap("#undo");a.equal(await m.innerText("#count"),"03");
    await m.tap("#help");a.match(await m.innerText("#contents"),/256 MiB/);await m.tap("#close");
    const blocked=await open({viewport:{width:320,height:680}},true);
    await blocked.click("#play");a.match(await blocked.innerText("#notice"),/播放/);
    await blocked.click("#apply");a.equal(await blocked.innerText("#count"),"05");
    a.deepEqual(requests,[]);a.deepEqual(exceptions,[]);
    const result={browser:browser.version(),widths,languages:["zh","en"],peak,errors:exceptions,http:requests,
      checks:["real playback and end","drag selection and cut","frame-precise input","24-bit odd mono","file drop","marker mismatch","round trip","ZIP, CSV, CUE and WAV","touch","disabled storage and audio"]};
    fs.writeFileSync(destination("browser.json"),JSON.stringify(result,null,2)+"\n");
    console.log(JSON.stringify(result));
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
