'use strict';
(() => {
const cfg={"url":"https://nmqlxmycpmpeqktdhhpv.supabase.co","key":"sb_publishable_U_o89NmjuJPLdfqwl8MILQ_LYY5vgWp"};
const sk='ohapka-cloud-session-v1', blank=()=>({spaces:structuredClone(defaults),entries:[],pending:{},spacePending:{},lastSync:0});
let session=null,rec=null,running=false,transitioning=false,timer,refreshing=null;
const el=id=>document.getElementById(id), key=uid=>'account:'+uid;
const read=k=>db('readonly',o=>o.get(k)),put=(k,v)=>db('readwrite',o=>o.put(v,k));
function showCloud(msg){el('cloudStatus').textContent=msg;}
let authMode='login',recovery=null;const flowKey='ohapka-email-flow-v1',returnURL=location.origin+'/ohapka/';
function mode(){
 el('profileMode').textContent=session?'Облачный профиль':'На этом устройстве';
 el('cloudLogin').hidden=!!session||!!recovery;el('cloudActions').hidden=!session||!!recovery;el('cloudNewPassword').hidden=!recovery;
 el('authTitle').textContent=recovery?'Новый пароль':session?'Профиль':authMode==='register'?'Создать аккаунт':authMode==='recover'?'Восстановить пароль':'Профиль';
 const p=el('authPassword');el('authPassLabel').hidden=authMode==='recover';p.disabled=authMode==='recover';p.required=authMode!=='recover';
 p.minLength=authMode==='register'?10:0;p.autocomplete=authMode==='register'?'new-password':'current-password';
 el('authSubmit').textContent=authMode==='register'?'Зарегистрироваться':authMode==='recover'?'Отправить ссылку':'Войти';
 el('authRegister').hidden=authMode!=='login';el('authForgot').hidden=authMode!=='login';el('authBack').hidden=authMode==='login';
}
function selectAuth(which){authMode=which;el('authPassword').value='';mode();showCloud(which==='register'?'Введи почту и пароль. Подтверждение придет письмом.':which==='recover'?'Отправим ссылку для смены пароля.':'Войди или создай аккаунт. Без входа записи остаются на устройстве.');}
el('authRegister').onclick=()=>selectAuth('register');el('authForgot').onclick=()=>selectAuth('recover');el('authBack').onclick=()=>selectAuth('login');
const encode=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/[+]/g,'-').replace(/[/]/g,'_').replace(/=+$/g,'');
async function newFlow(type,email){
 const verifier=encode(crypto.getRandomValues(new Uint8Array(48)));
 const challenge=encode(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)));
 localStorage.setItem(flowKey,JSON.stringify({type,verifier,at:Date.now(),email}));
 return {code_challenge:challenge,code_challenge_method:'s256'};
}
async function emailIssue(type,email,password){
 const path=type==='register'?'signup':'recover';
 const r=await request('/auth/v1/'+path+'?redirect_to='+encodeURIComponent(returnURL),{method:'POST',body:{email,...(path==='signup'?{password}:{}),...await newFlow(type,email)}});
 const d=await r.json().catch(()=>({}));
 if(!r.ok){
  if(r.status===429)throw Error('Слишком много попыток. Попробуй позже.');
  if(d.error_code==='email_address_not_authorized'||/not authorized|sending.*restricted/i.test(d.msg||d.message||''))throw Error('Отправка писем на этот адрес пока не настроена.');
  if(d.error_code==='weak_password')throw Error('Выбери более надежный пароль.');
  if(d.error_code==='signup_disabled')throw Error('Регистрация пока отключена в настройках.');
  if(r.status>=500)throw Error('Почтовый сервис не ответил. Попробуй позже.');
  throw Error('Не удалось отправить письмо. Проверь почту и попробуй позже.');
 }
 if(d.access_token){throw Error('Регистрация без проверки почты отключена в приложении.');}
 showCloud(type==='register'?'Проверь почту и папку «Спам». Открой ссылку в этом же браузере.':'Если аккаунт существует, придет письмо. Открой ссылку в этом же браузере.');
}
async function emailCallback(code,hadError){
 el('cloudProfile').showModal();showCloud('Проверяем ссылку…');
 let flow;try{flow=JSON.parse(localStorage.getItem(flowKey)||'null')}catch{}
 if(!code||hadError||!flow?.verifier||Date.now()-flow.at>86400000){showCloud('Открой письмо в том же браузере, где запрашивал ссылку, или запроси новую.');return;}
 try{
  const res=await request('/auth/v1/token?grant_type=pkce',{method:'POST',body:{auth_code:code,code_verifier:flow.verifier}});
  if(!res.ok)throw Error('invalid code');
  const next=parseSession(await res.json());
  if(!next.email||String(next.email).toLowerCase()!==String(flow.email).toLowerCase())throw Error('email mismatch');
  localStorage.removeItem(flowKey);
  if(flow.type==='recover'){recovery=next;mode();showCloud('Придумай новый пароль.');}
  else {await activate(next);showCloud('Почта подтверждена. Ты вошел.');}
 }catch{showCloud('Ссылка недействительна или уже использована. Запроси новую.');}
}
el('cloudNewPassword').onsubmit=async ev=>{ev.preventDefault();if(!recovery||busy)return;const form=ev.currentTarget,fields=new FormData(form),value=String(fields.get('password'));if(value!==fields.get('confirm')){showCloud('Пароли не совпадают.');return;}busy=true;const b=form.querySelector('button');b.disabled=true;try{const res=await request('/auth/v1/user',{method:'PUT',token:recovery.access,body:{password:value}});if(!res.ok)throw Error();const next=recovery;recovery=null;authMode='login';form.reset();await activate(next);showCloud('Пароль обновлен. Ты вошел.');}catch{showCloud('Не удалось сменить пароль. Попробуй другой или запроси новую ссылку.');}finally{busy=false;b.disabled=false;}};
function remembered(s){try{s?localStorage.setItem(sk,JSON.stringify(s)):localStorage.removeItem(sk)}catch{}}
function parseSession(d){if(!d?.access_token||!d?.refresh_token||!d.user?.id)throw Error('Не удалось получить сеанс.');return {id:d.user.id,email:d.user.email||'',access:d.access_token,refresh:d.refresh_token,until:Date.now()+1000*(d.expires_in||3000)}}
async function request(path,{method='GET',body,token,headers={}}={}){
 const data=body===undefined||body instanceof Blob?body:JSON.stringify(body);
 const res=await fetch(cfg.url+path,{method,headers:{apikey:cfg.key,...(token?{Authorization:'Bearer '+token}:{}),...(data!==undefined?{'Content-Type':body instanceof Blob?(body.type||'application/octet-stream'):'application/json'}:{}),...headers},body:data,signal:AbortSignal.timeout(14000)});
 return res;
}
async function auth(path,body){const r=await request('/auth/v1/token?grant_type='+path,{method:'POST',body});if(!r.ok){const e=Error(r.status===400||r.status===401?'Проверь почту и пароль. Нужен уже созданный аккаунт.':'Сервис входа пока не отвечает.');e.status=r.status;throw e;}return parseSession(await r.json());}
async function access(){if(!session)throw Error('Сначала войди.');if(session.until-Date.now()>60000)return session.access;if(refreshing)return refreshing;const uid=session.id;refreshing=auth('refresh_token',{refresh_token:session.refresh}).then(s=>{if(session?.id!==uid||s.id!==uid)throw Error('Сеанс изменился.');session=s;remembered(s);return s.access}).finally(()=>refreshing=null);return refreshing;}
async function rest(path,opts={}){const r=await request(path,{...opts,token:await access()});if(!r.ok){const x=Error('Облако не приняло запрос ('+r.status+').');x.status=r.status;throw x;}return r;}
function queue(ms=900){clearTimeout(timer);timer=setTimeout(()=>{if(session)sync()},ms);}
function pendingCount(){return Object.keys(rec?.pending||{}).length+Object.keys(rec?.spacePending||{}).length;}
function fullState(a){return {spaces:a.spaces,entries:a.entries};}
const norm=v=>v??null;
function changed(a,b){return !b||['text','link','topic','pin','name','at'].some(k=>norm(a[k])!==norm(b[k]))||a.file!==b.file;}
async function persist(next){
 if(!session)return put('state',next);
 if(transitioning||!rec)throw Error('Профиль загружается.');
 const uid=session.id, p={...rec.pending}, sp={...rec.spacePending}, old=new Map(rec.entries.map(e=>[e.id,e])), nn=new Map(next.entries.map(e=>[e.id,e])), ss=new Map(rec.spaces.map(s=>[s.id,s]));
 for(const e of next.entries){if(changed(e,old.get(e.id)))p[e.id]={id:e.id,stamp:uuid(),deleted:false,item:e,base:old.get(e.id)?.cloudVersion||null};}
 for(const e of rec.entries){if(!nn.has(e.id))p[e.id]={id:e.id,stamp:uuid(),deleted:true,item:e,base:e.cloudVersion||null};}
 for(const s of next.spaces){if(ss.get(s.id)?.name!==s.name)sp[s.id]={...s,stamp:uuid()};}
 const data={...rec,...next,pending:p,spacePending:sp};await put(key(uid),data);rec=data;queue();
}
window.ohapkaPersist=persist;
const filter=(id,version)=>'?id=eq.'+encodeURIComponent(id)+(version?'&changed_at=eq.'+encodeURIComponent(version):'');
const objectURL=(path)=>'/storage/v1/object/ohapka-attachments/'+path.split('/').map(encodeURIComponent).join('/');
const typical=(row)=>({id:row.id,text:row.text_body,link:safeURL(row.link),name:row.attachment_name||'',topic:row.space_id||'inbox',at:Date.parse(row.captured_at)||Date.now(),pin:!!row.pinned,cloudVersion:row.changed_at,cloudPath:row.attachment_path,file:null});
async function pages(table){let rows=[];for(let offset=0;;offset+=100){const res=await rest('/rest/v1/'+table+'?select=*&order=id.asc&limit=100&offset='+offset);const part=await res.json();rows.push(...part);if(part.length<100)return rows;}}
async function fileFor(row,prior){if(!row.attachment_path)return null;if(prior?.cloudPath===row.attachment_path&&prior.file)return prior.file;try{return await (await rest(objectURL(row.attachment_path).replace('/object/','/object/authenticated/'))).blob()}catch{return null}}
async function push(op,uid,existing){
 const path='/rest/v1/ohapka_entries', old=op.item;
 if(op.deleted){
  if(!existing||existing.deleted_at)return;
  // Do not delete a newer edit made on another device.
  if(!op.base||existing.changed_at!==op.base){showCloud('Запись менялась на другом устройстве; удаление отменено.');return;}
  const deleted=await (await rest(path+filter(op.id,op.base),{method:'PATCH',body:{deleted_at:new Date().toISOString(),text_body:'',link:null,attachment_name:null,attachment_path:null},headers:{Prefer:'return=representation'}})).json();if(deleted.length&&existing.attachment_path){try{await rest('/storage/v1/object/ohapka-attachments',{method:'DELETE',body:{prefixes:[existing.attachment_path]}})}catch{}}
  return;
 }
 const canUpdate=existing&&!existing.deleted_at&&op.base===existing.changed_at;
 const sameRetry=existing&&!existing.deleted_at&&existing.text_body===String(old.text||'')&&existing.link===(old.link||null)&&existing.space_id===(old.topic||'inbox')&&existing.pinned===!!old.pin&&existing.attachment_name===(old.name||null)&&(!old.file||existing.attachment_path===old.cloudPath||existing.attachment_path?.endsWith('/'+op.stamp));
 if(sameRetry)return;
 const target=existing&&!canUpdate?uuid():op.id;
 let ap=old.cloudPath||null;if(old.file&&(!ap||target!==op.id)){ap=uid+'/'+target+'/'+op.stamp;await rest(objectURL(ap),{method:'POST',body:old.file,headers:{'x-upsert':'true'}});}
 const row={text_body:String(old.text||''),link:old.link||null,space_id:old.topic||'inbox',attachment_name:old.name||null,attachment_path:ap,pinned:!!old.pin,captured_at:new Date(old.at).toISOString()};
 if(canUpdate){
  const rs=await (await rest(path+filter(op.id,op.base),{method:'PATCH',body:row,headers:{Prefer:'return=representation'}})).json();
  if(rs.length===0)await rest(path,{method:'POST',body:{id:uuid(),...row},headers:{Prefer:'return=minimal'}});
 }else await rest(path,{method:'POST',body:{id:target,...row},headers:{Prefer:'return=minimal'}});
 if(target!==op.id)showCloud('Сохранил отдельную копию: запись уже изменилась на другом устройстве.');
}
async function sync(){
 if(!session||!rec)return;if(busy||running||transitioning){queue(1200);return;}
 const uid=session.id;running=true;busy=true;const snapshot=rec;
 try{
  showCloud('Синхронизация…');const prior=new Map(snapshot.entries.map(e=>[e.id,e]));
  const cloudBefore=await pages('ohapka_entries'), map=new Map(cloudBefore.map(r=>[r.id,r]));
  for(const s of Object.values(snapshot.spacePending||{}))await rest('/rest/v1/ohapka_spaces?on_conflict=owner_id,id',{method:'POST',body:{id:s.id,name:s.name},headers:{Prefer:'resolution=merge-duplicates,return=minimal'}});
  const pending={...snapshot.pending};
  for(const op of Object.values(pending)){await push(op,uid,map.get(op.id));delete pending[op.id];}
  const [rows,custom]=await Promise.all([Object.keys(snapshot.pending).length?pages('ohapka_entries'):Promise.resolve(cloudBefore),pages('ohapka_spaces')]);
  const next=blank();next.lastSync=Date.now();next.spaces=[...defaults,...custom.filter(s=>!defaults.some(x=>x.id===s.id)).map((s,i)=>({id:s.id,name:s.name,mark:'◈',color:palette[i%palette.length]}))];
  for(const row of rows.filter(r=>!r.deleted_at)){const e=typical(row);e.file=await fileFor(row,prior.get(e.id));if(e.cloudPath&&!e.file){const prev=prior.get(e.id);if(prev?.file&&prev.cloudPath===e.cloudPath)e.file=prev.file;}next.entries.push(e);}
  if(session?.id!==uid)return;
  await put(key(uid),next);rec=next;state=fullState(next);render();showCloud('Последняя синхронизация: '+time.format(next.lastSync));
 }catch(e){if(session?.id===uid)showCloud(e?.status===400||e?.status===401?'Сеанс истек. Выйди и войди снова; локальные изменения сохранены.':'Облако недоступно. Записи остались на этом устройстве.');}
 finally{running=false;busy=false;}
}
async function activate(s){transitioning=true;try{const next=await read(key(s.id))||blank();session=s;rec=next;state=fullState(next);remembered(s);mode();render();showCloud(s.email||'Вход выполнен.');}finally{transitioning=false}queue(30);}
el('openProfile').onclick=()=>{el('prefs').close();if(!session&&!recovery)authMode='login';mode();showCloud(recovery?'Придумай новый пароль.':session?(pendingCount()?'Есть изменения на устройстве':rec?.lastSync?'Последняя синхронизация: '+time.format(rec.lastSync):session.email):'Войди или создай аккаунт. Без входа записи остаются на устройстве.');el('cloudProfile').showModal();};
el('cloudLogin').onsubmit=async e=>{e.preventDefault();if(transitioning||busy)return;transitioning=true;const form=e.currentTarget,fields=new FormData(form);const submit=form.querySelector('button');submit.disabled=true;busy=true;try{const email=String(fields.get('email')).trim(),password=String(fields.get('password')||'');if(authMode!=='login'){showCloud('Отправляем запрос…');await emailIssue(authMode,email,password);el('authPassword').value='';}else{showCloud('Входим…');const s=await auth('password',{email,password});form.reset();await activate(s);}}catch(err){showCloud(err.message||'Не удалось войти.');}finally{transitioning=false;busy=false;submit.disabled=false}};
el('cloudSync').onclick=()=>sync();
el('cloudLogout').onclick=async()=>{if(!session||busy||running||transitioning){showCloud('Дождись завершения текущего действия.');return;}busy=true;transitioning=true;try{const guest=await read('state')||blank();const previous=session;try{await request('/auth/v1/logout?scope=local',{method:'POST',token:previous.access});}catch{}session=null;rec=null;clearTimeout(timer);remembered(null);state=fullState(guest);mode();render();showCloud('Ты вышел. Показаны записи с этого устройства.');}catch{showCloud('Не удалось переключиться на локальные записи.');}finally{transitioning=false;busy=false}};
el('cloudImport').onclick=async()=>{if(!session||busy||running||transitioning)return;busy=true;try{const guest=await read('state');if(!guest?.entries?.length){showCloud('На устройстве пока нечего переносить.');return;}if(!confirm('Скопировать локальные записи в этот аккаунт? Копия на устройстве останется.'))return;const seen=new Set(state.entries.map(e=>e.id));const entries=[...state.entries,...guest.entries.filter(e=>!seen.has(e.id))];const ids=new Set(state.spaces.map(s=>s.id));const next={spaces:[...state.spaces,...guest.spaces.filter(s=>!ids.has(s.id))],entries};await persist(next);state=next;render();showCloud('Записи скопированы. Начинается синхронизация.');}catch{showCloud('Не удалось скопировать записи. Исходные данные не изменены.');}finally{busy=false}};
window.addEventListener('online',()=>{if(session)queue(100);});window.addEventListener('focus',()=>{if(session)queue(500);});
const query=new URLSearchParams(ohapkaInboundAuth.search),frag=new URLSearchParams(ohapkaInboundAuth.hash.slice(1));const emailCode=query.get('code'),emailError=query.has('error')||frag.has('error');if(emailCode||emailError){history.replaceState(null,'',returnURL);}
ohapkaReady.then(async()=>{try{if(emailCode||emailError){await emailCallback(emailCode,emailError);return;}const s=JSON.parse(localStorage.getItem(sk)||'null');if(s?.id&&s.access&&s.refresh&&s.until)await activate(s);else mode();}catch{mode();}});
})();
