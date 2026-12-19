#!/usr/bin/env node
"use strict";
const path=require("node:path"),fs=require("node:fs");
const root=path.resolve(__dirname,"..");
const read=name=>fs.readFileSync(path.join(root,name),"utf8").replace(/\r\n/g,"\n");
function build(){
  const scripts=[];
  const html=read("index.html")
    .replace(/<script defer src="(src\/\w+\.js)"><\/script>/g,(_,src)=>{
      scripts.push("<script>\n"+read(src).replace(/<\/script/gi,"<\\/script")+"</script>");
      return "";
    })
    .replace('<link rel="stylesheet" href="src/style.css">',()=>"<style>\n"+read("src/style.css")+"</style>")
    .replace("</body>",()=>scripts.join("\n")+"\n<!--\n"+read("LICENSE")+"\n-->\n</body>");
  if(scripts.length!==5||html.includes('="src/'))throw Error("Check standalone assets");
  return html;
}
if(require.main===module){
  const out=process.argv[2]||"tracklens.html";
  if(path.extname(out).toLowerCase()!==".html")throw Error("Choose a new HTML file");
  const content=build();
  fs.writeFileSync(out,content,{flag:"wx"});
  console.log("Created",out,Buffer.byteLength(content),"bytes");
}
module.exports=build;
