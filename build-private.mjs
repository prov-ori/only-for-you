import {cpSync,existsSync,mkdirSync,rmSync} from "node:fs";
const entries=["index.html","style.css","app.js","config.js","cloud.js","supabase.js","login.html","login.js","manifest.webmanifest","robots.txt","assets","audio","images","letters","videos"];
rmSync("dist",{force:true,recursive:true});mkdirSync("dist");
for(const path of entries){if(!existsSync(path)){throw Error("Missing required site file: "+path)}cpSync(path,"dist/"+path,{recursive:true});}
