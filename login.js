(()=>{"use strict";
const db=window.giftCloud,button=document.getElementById("login"),status=document.getElementById("status");
let busy=false;
const say=x=>status.textContent=x;
async function enter(session){
 if(busy||!session?.access_token)return;busy=true;button.disabled=true;say("Проверяем доступ…");
 try{const res=await fetch("/_ofy/session",{method:"POST",headers:{Authorization:"Bearer "+session.access_token},credentials:"same-origin",cache:"no-store"});
 if(res.ok){location.replace("/");return}
 if(res.status===403||res.status===401){await db.auth.signOut({scope:"local"});say("У этого аккаунта нет доступа. Выбери другой аккаунт Google.");}
 else say("Вход пока недоступен. Попробуй немного позже.");
 }catch{say("Не удалось проверить доступ. Попробуй снова.");}
 finally{busy=false;button.disabled=false}
}
if(!db){button.disabled=true;say("Не удалось загрузить вход. Обнови страницу.");return}
button.addEventListener("click",async()=>{if(busy)return;button.disabled=true;say("Открываем Google…");
 try{const {error}=await db.auth.signInWithOAuth({provider:"google",options:{redirectTo:location.origin+"/login.html",queryParams:{prompt:"select_account"}}});if(error)throw error;}
 catch{button.disabled=false;say("Не удалось открыть вход Google.");}
});
const params=new URLSearchParams(location.search);
if(params.has("error")||location.hash.includes("error=")){say("Вход отклонён. Выбери разрешённый аккаунт.");history.replaceState(null,"","/login.html");return}
if(params.get("signedout")==="1"){history.replaceState(null,"","/login.html");return}
db.auth.getSession().then(({data,error})=>{if(error){say("Войди через Google.");return}if(data.session)enter(data.session);}).catch(()=>say("Войди через Google."));
})();
