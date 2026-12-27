import {createHmac,timingSafeEqual} from "node:crypto";
const NAME="__Host-ofy-access";
const PRIVATE_HEADERS={"Cache-Control":"private, no-store, max-age=0","Vercel-CDN-Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow, noarchive","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff"};
const answer=(message,status=200,extra={})=>new Response(message,{status,headers:{...PRIVATE_HEADERS,...extra}});
const publicPaths=new Set(["/login.html","/login.js","/supabase.js","/robots.txt"]);
const cookie=(value,seconds)=>NAME+"="+value+"; Path=/; Max-Age="+seconds+"; HttpOnly; Secure; SameSite=Lax";
const encode=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
const decode=x=>JSON.parse(Buffer.from(x,"base64url").toString("utf8"));
const signature=(x,key)=>createHmac("sha256",key).update(x).digest("base64url");
function allowed(env){return new Set((env.OFY_ALLOWED_EMAILS||"").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean))}
function ready(env){return typeof env.OFY_SESSION_SECRET==="string"&&env.OFY_SESSION_SECRET.length>=32&&allowed(env).size===2}
function fromCookie(header){const values=(header||"").split(";").map(x=>x.trim()).filter(x=>x.startsWith(NAME+"="));return values.length===1?values[0].slice(NAME.length+1):null}
function valid(value,env,now){
 if(!value||value.length>2048||!ready(env))return false;
 try{const [payload,mac,...rest]=value.split(".");if(rest.length||!payload||!mac)return false;
 const a=Buffer.from(mac),b=Buffer.from(signature(payload,env.OFY_SESSION_SECRET));if(a.length!==b.length||!timingSafeEqual(a,b))return false;
 const data=decode(payload);return data.v===1&&typeof data.sub==="string"&&Number.isSafeInteger(data.exp)&&data.exp>now&&allowed(env).has(data.email);
 }catch{return false}
}
export async function protect(request,{env=process.env,fetchUser,pass,now=Math.floor(Date.now()/1000)}){
 const url=new URL(request.url),path=url.pathname;
 if(publicPaths.has(path)&&(request.method==="GET"||request.method==="HEAD"))return pass();
 if(path==="/_ofy/logout"||path==="/_ofy/session"){
  if(request.method!=="POST")return answer("Method not allowed",405,{"Allow":"POST"});
  if(request.headers.get("origin")!==url.origin)return answer("Forbidden",403);
  if(path==="/_ofy/logout")return answer(null,204,{"Set-Cookie":cookie("",0)});
  if(!ready(env))return answer("Access is not configured",503);
  const authorization=request.headers.get("authorization")||"";
  if(!authorization.startsWith("Bearer ")||authorization.length>10000)return answer("Unauthorized",401);
  try{
   const token=authorization.slice(7),user=await fetchUser(token);
   if(!user?.id||!user.email_confirmed_at)return answer("Unauthorized",401);
   const email=String(user.email||"").trim().toLowerCase();
   if(!allowed(env).has(email)||!user.app_metadata?.providers?.includes("google"))return answer("Forbidden",403,{"Set-Cookie":cookie("",0)});
   // The JWT has already been checked by Supabase Auth. Its expiration limits the private session.
   const claims=decode(token.split(".")[1]);if(!Number.isSafeInteger(claims.exp)||claims.exp<=now||claims.sub!==user.id)return answer("Unauthorized",401);
   const exp=Math.min(claims.exp,now+900),payload=encode({v:1,sub:user.id,email,exp});
   return answer(null,204,{"Set-Cookie":cookie(payload+"."+signature(payload,env.OFY_SESSION_SECRET),exp-now)});
  }catch{return answer("Unable to verify identity",503)}
 }
 if(!ready(env))return answer("Access is not configured",503);
 if(valid(fromCookie(request.headers.get("cookie")),env,now)&&(request.method==="GET"||request.method==="HEAD"))return pass();
 if(request.method==="GET"&&((request.headers.get("accept")||"").includes("text/html")||request.headers.get("sec-fetch-dest")==="document"))return answer(null,302,{"Location":"/login.html"});
 return answer("Unauthorized",401);
}
