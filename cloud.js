(() => {
"use strict";
const api=window.giftJourney, db=window.giftCloud, $=id=>document.getElementById(id);
if(!api)return;
const guestKey="only-for-you-v1", accountKey=id=>"only-for-you-account-v1:"+id, table="only_for_you_progress";
const copy=x=>JSON.parse(JSON.stringify(x)), equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))||fallback}catch{return fallback}}
function write(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}}
const defaults=()=>({...api.empty(),letterRead:false,currentNote:0,quizIndex:0,quizAnswers:[],puzzle:[],puzzleSize:3});
const normalize=value=>{let out=defaults();if(value&&typeof value==="object")for(const k of Object.keys(out))if(value[k]!==undefined)out[k]=copy(value[k]);return out};
const unions=new Set(["notes","stars","symbols","letters","visited"]), flags=new Set(["opened","letterRead","box","secret","weddingOpened","bonus"]);
function merge(base,changes,reset){
 const result=reset?defaults():normalize(base);
 for(const [k,v] of Object.entries(changes)){
  if(!(k in result))continue;
  if(!reset&&unions.has(k)&&Array.isArray(v))result[k]=[...new Set([...(Array.isArray(result[k])?result[k]:[]),...v])];
  else if(!reset&&flags.has(k))result[k]=!!(result[k]||v);
  else result[k]=copy(v);
 }
 return result;
}
let uid=null,email="",cache=null,last=null,epoch=0,timer=null,busy=false,resetting=false,applying=false,guest=normalize(api.get()),status="Проверяем вход…";
const dialog=$("accountDialog"), toggle=$("accountToggle"), login=$("accountLogin"), logout=$("accountLogout"), syncButton=$("accountSync"), imp=$("accountImport");
function paint(){
 $("accountIdentity").textContent=uid?email:"Локальный прогресс";
 $("accountStatus").textContent=status;
 toggle.classList.toggle("signed-in",!!uid);toggle.textContent=uid?"Профиль":"Вход";toggle.setAttribute("aria-label",uid?"Профиль и сохранение":"Войти через Google");toggle.title=uid?"Профиль и сохранение":"Войти через Google";
 login.hidden=!!uid;login.disabled=!db;logout.hidden=!uid;logout.disabled=busy;
 syncButton.hidden=!uid;syncButton.disabled=busy;
 imp.hidden=!uid||equal(guest,defaults());imp.disabled=busy;
}
function say(text){status=text;paint()}
function persist(){if(cache&&!write(accountKey(uid),cache))say("Не хватает памяти устройства. Оставь страницу открытой для синхронизации.")}
function schedule(delay=400){clearTimeout(timer);if(uid)timer=setTimeout(sync,delay)}
function apply(value){
 const normalized=normalize(value);
 last=copy(normalized);applying=true;
 try{api.apply(normalized)}finally{applying=false}
}
function switchAccount(session){
 const next=session?.user?.id||null;
 if(next===uid){email=session?.user?.email||"";paint();return}
 clearTimeout(timer);epoch++;busy=false;
 if(!uid)guest=normalize(api.get());else persist();
 uid=next;email=session?.user?.email||"";
 if(!uid){cache=null;apply(guest);say("Прогресс сохраняется на этом устройстве.");return}
 cache=read(accountKey(uid),null)||{state:defaults(),dirty:{},reset:false,serial:0};
 cache.state=normalize(cache.state);cache.dirty=cache.dirty||{};cache.serial=Number(cache.serial)||0;
 apply(cache.state);say("Загружаем облачный прогресс…");schedule(0);
}
window.giftProgress={
 capture(raw){
  if(!uid)return false;
  if(applying)return true;
  const next=normalize(raw);
  if(!cache||equal(last,next)&&!resetting)return true;
  for(const k of Object.keys(next))if(resetting||!equal(last?.[k],next[k]))cache.dirty[k]=copy(next[k]);
  if(resetting){cache.reset=true;cache.resetTag=(cache.resetTag||0)+1;resetting=false}
  last=copy(next);cache.state=next;cache.serial++;persist();say("Сохраняем изменения…");schedule();return true;
 },
 beginReset(){if(uid)resetting=true}
};
async function sync(){
 if(!uid||!db||busy)return;
 const e=epoch,id=uid,serial=cache.serial,dirty=copy(cache.dirty),reset=!!cache.reset,resetTag=cache.resetTag||0;
 busy=true;say("Синхронизация…");
 try{
  let saved=null;
  for(let attempt=0;attempt<4;attempt++){
   if(e!==epoch)return;
   const {data:row,error}=await db.from(table).select("progress,revision").eq("user_id",id).maybeSingle();
   if(error)throw error;
   if(e!==epoch)return;
   const candidate=merge(row?.progress,dirty,reset);
   if(row&&!reset&&!Object.keys(dirty).length){saved=normalize(row.progress);break}
   const updated_at=new Date().toISOString();
   if(!row){
    const res=await db.from(table).insert({user_id:id,progress:candidate,revision:0,updated_at}).select("revision").single();
    if(res.error?.code==="23505")continue;
    if(res.error)throw res.error;
    saved=candidate;break;
   }
   const res=await db.from(table).update({progress:candidate,revision:Number(row.revision)+1,updated_at}).eq("user_id",id).eq("revision",row.revision).select("revision").maybeSingle();
   if(res.error)throw res.error;
   if(res.data){saved=candidate;break}
  }
  if(!saved)throw Error("conflict");
  if(e!==epoch)return;
  if(cache.serial===serial){cache.dirty={};cache.reset=false;cache.state=saved}
  else{
   // Keep edits made while the network was busy; don't resurrect a just-reset journey.
   if((cache.resetTag||0)===resetTag){
    for(const k of Object.keys(dirty))if(equal(cache.dirty[k],dirty[k]))delete cache.dirty[k];
    if(reset)cache.reset=false;
   }
   cache.state=merge(saved,cache.dirty,cache.reset);
  }
  persist();
  if(!equal(normalize(api.get()),cache.state))apply(cache.state);
  say(Object.keys(cache.dirty).length?"Есть новые изменения…":"Прогресс сохранён в облаке.");
 }catch(err){
  if(e===epoch){console.warn("Only for you sync:",err?.code||err?.message);
   say(err?.code==="42501"?"Этот аккаунт не имеет доступа к облачному сохранению.":err?.code==="42P01"||err?.code==="PGRST205"?"Таблица прогресса ещё не настроена в Supabase.":navigator.onLine?"Не удалось синхронизировать. Прогресс сохранён локально, попробуй снова.":"Нет сети. Прогресс сохранён на устройстве.");}
 }finally{
  if(e===epoch){busy=false;paint();if(cache.serial!==serial) schedule(600)}
 }
}
function open(){const menu=$("menu");if(menu?.open)menu.close();if(!dialog.open)dialog.showModal();paint()}
toggle.addEventListener("click",open);$("accountMenu").addEventListener("click",open);
syncButton.addEventListener("click",()=>sync());
login.addEventListener("click",async()=>{
 if(!db)return;login.disabled=true;say("Открываем Google…");
 try{
  if(window.giftAuthReady&&!(await window.giftAuthReady()))throw Error("Google provider disabled");
  const {error}=await db.auth.signInWithOAuth({provider:"google",options:{redirectTo:location.origin+"/login.html",queryParams:{prompt:"select_account"}}});
  if(error)throw error;
 }catch(err){console.warn("Only for you login:",err?.message);say("Не удалось открыть вход Google. Проверь настройки Supabase.");login.disabled=false}
});
logout.addEventListener("click",async()=>{
 if(!db||!uid)return;
 if(Object.keys(cache.dirty).length){await sync();if(Object.keys(cache.dirty).length&&!confirm("Синхронизация не завершена. Выйти? Изменения останутся на этом устройстве."))return}
 try{const response=await fetch("/_ofy/logout",{method:"POST",credentials:"same-origin",cache:"no-store"});if(!response.ok)throw Error("logout");await db.auth.signOut({scope:"local"});location.replace("/login.html?signedout=1");}catch{say("Не удалось выйти. Попробуй снова.");}
});
imp.addEventListener("click",()=>{
 if(!uid||!confirm("Перенести локальный прогресс в этот аккаунт? Текущая глава и игровые данные локального прохождения заменят облачные."))return;
 const imported=merge(cache.state,guest,false);
 for(const k of Object.keys(imported))cache.dirty[k]=copy(imported[k]);cache.serial++;
 cache.state=imported;persist();apply(imported);schedule(0);
});
window.addEventListener("online",()=>schedule(0));
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&uid&&Object.keys(cache.dirty).length)schedule(0)});
if(!db){location.replace("/login.html");return}
let gateBusy=false;
async function renewGate(session){
 if(gateBusy)return;
 if(!session?.access_token){location.replace("/login.html");return}
 gateBusy=true;
 try{const response=await fetch("/_ofy/session",{method:"POST",headers:{Authorization:"Bearer "+session.access_token},credentials:"same-origin",cache:"no-store"});
 if(response.status===401||response.status===403){await db.auth.signOut({scope:"local"});location.replace("/login.html?signedout=1");}
 }catch{}finally{gateBusy=false}
}
db.auth.onAuthStateChange((event,session)=>{if(event!=="SIGNED_OUT")setTimeout(()=>renewGate(session),0);else setTimeout(async()=>{try{await fetch("/_ofy/logout",{method:"POST",credentials:"same-origin",cache:"no-store"})}finally{location.replace("/login.html?signedout=1")}},0)});
async function renew(){const {data}=await db.auth.getSession();await renewGate(data.session)}
setInterval(()=>renew().catch(()=>{}),240000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)renew().catch(()=>{})});
db.auth.onAuthStateChange((event,session)=>{setTimeout(()=>{switchAccount(session);if(!uid&&status==="Проверяем вход…")say("Войди через Google, чтобы сохранять прогресс.");},0)});
db.auth.getSession().then(({data,error})=>{
 if(error){say("Не удалось восстановить вход. Войди снова.");return}
 switchAccount(data.session);if(!uid)say("Войди через Google, чтобы сохранять прогресс.");
}).catch(()=>say("Не удалось восстановить вход."));
setInterval(()=>{if(uid&&!document.hidden&&Object.keys(cache.dirty).length)schedule(0)},30000);
})();
