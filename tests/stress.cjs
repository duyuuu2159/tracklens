/* Optional 114-minute fixture. Generate under a unique temporary directory. */
"use strict";
const path=require("node:path"),fs=require("node:fs"),a=require("node:assert/strict");
const {chromium}=require("playwright-core"),{pathToFileURL}=require("node:url");
const T=require("../src/wave.js");
const os=require("node:os");
(async()=>{
 const dir=path.resolve(process.env.QA_OUT||"dist/qa");
 fs.mkdirSync(dir,{recursive:true});
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),"tracklens-stress-"));
 const src=path.join(temp,"long.wav");
 let b;
 try {
 const frames=114*60*8000+1;
 let before=Date.now();
 const data=Buffer.alloc(frames,148);
 for(let i=1;i<114;i++)data.fill(128,i*60*8000-2400,i*60*8000+2400);
 const w={code:1,channels:1,rate:8000,bits:8,stride:1,frames,data};
 const bits=T.wav(w);
 fs.writeFileSync(src,bits,{flag:"wx"});
 const index=T.analyze(T.parse(bits));
 const ms=Date.now()-before;
 const cuts=Array.from({length:256},(_,i)=>({label:"晚间电台".repeat(20),frame:Math.floor(i*frames/256)}));
 const sidecar=T.session(w,index,cuts);a.equal(T.gaps(w,index).length,113);
 b=await chromium.launch({executablePath:process.env.BROWSER_EXE,headless:true});
 const bad=[];
  const p=await b.newPage({viewport:{width:1360,height:890}});
  p.setDefaultTimeout(60000);
  p.on("pageerror",e=>bad.push(e.message));
  await p.context().setOffline(true);
  await p.goto(pathToFileURL(path.resolve(process.env.STUDIO_PATH||"index.html")).href);
  before=Date.now();await p.setInputFiles("#audioFile",src);
  await p.waitForFunction(()=>document.getElementById("filename").textContent==="long.wav");
  const browserMs=Date.now()-before;
  a.match(await p.innerText("#inspect"),/^113/);
  await p.setInputFiles("#projectFile",{name:"marks.json",mimeType:"application/json",buffer:Buffer.from(sidecar)});
  await p.waitForFunction(()=>document.getElementById("count").textContent==="256");
  a.equal(await p.isDisabled("#apply"),true);
  await p.locator("#rows .idx").last().click();
  a.match(await p.innerText("#span"),/^113:/);
  await p.click("#lang");
  for(const width of [320,360,375,390,412,436,500,756,768,961,1024,1360]){
    await p.setViewportSize({width,height:820});
    const issues=await p.evaluate(async()=>{
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const errors=[];
      for(const node of document.querySelectorAll("header,nav,main,.transport,.clock,.row,.summary,.caption,.lower,button")){
        if(!node.clientWidth)continue;
        const r=node.getBoundingClientRect();
        if(r.left< -1||r.right>innerWidth+1||node.scrollWidth>node.clientWidth+2)
         errors.push([node.id||node.className,node.scrollWidth,node.clientWidth]);
      }
      return errors;
    });
    if(issues.length)bad.push([width,issues.slice(0,6)]);
    if([320,756,1024].includes(width))await p.screenshot({path:path.join(dir,"long"+width+".png"),fullPage:true});
  }
  const result={frames,bytes:bits.length,seconds:frames/8000,gaps:113,tracks:256,ms,browserMs,bad};
  fs.writeFileSync(path.join(dir,"stress.json"),JSON.stringify(result,null,2));
  console.log(result);
  a.deepEqual(bad,[]);
 }finally{
  if(b)await b.close();
  if(fs.existsSync(src))fs.unlinkSync(src);
  fs.rmdirSync(temp);
 }
})().catch(err=>{console.error(err);process.exitCode=1});
