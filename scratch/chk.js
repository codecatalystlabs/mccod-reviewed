const fs=require("fs");
const src=fs.readFileSync("src/forms/pendingDataElements.ts","utf8")+fs.readFileSync("src/forms/retestDataElements.ts","utf8");
const map={}; for(const m of src.matchAll(/(NEW_\w+):\s*"([A-Za-z][A-Za-z0-9]{10})"/g)) map[m[1]]=m[2];
const cat={}; for(const m of src.matchAll(/placeholder:\s*"(NEW_\w+)"[\s\S]*?valueType:\s*"(\w+)"(,\s*options:)?/g)) cat[m[1]]={vt:m[2],opts:!!m[3]};
(async()=>{const ids=Object.values(map);const live={};
for(let i=0;i<ids.length;i+=40){const r=await (await fetch("http://localhost:3000/api/dataElements.json?paging=false&fields=id,valueType,optionSet[id]&filter=id:in:["+ids.slice(i,i+40).join(",")+"]")).json();(r.dataElements||[]).forEach(d=>live[d.id]=d)}
for(const [k,u] of Object.entries(map)){const l=live[u];const c=cat[k]; if(!l){console.log("MISSING",k,u);continue} if(c&&(c.vt!==l.valueType||(c.opts&&!l.optionSet)))console.log(k,u,"catalog",c.vt,c.opts?"opts":"","live",l.valueType,l.optionSet?"optset":"noset")}})()
