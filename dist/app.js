'use strict';
const ohapkaInboundAuth={search:location.search,hash:location.hash};
const $=id=>document.getElementById(id);
const defs=[['music','Музыка','♫','#a969eb',/музык|fl studio|serum|синтезатор|бит|трек|bpm|вокал|хук|припев|spotify|soundcloud/i],['study','Учеба','◇','#5b9cf2',/мирэа|mirea|диссертац|вкр|реферат|arxiv|практик|сессия|зачет|научрук|лекци|семестр/i],['work','Работа','▣','#de866e',/филиал|маршрут|cisco|mikrotik|совещан|задача в jira|продакт|собеседован|резюме|ваканс|протокол|сетев/i],['ideas','Идеи','✺','#579d8e',/иде[яию]|хочу сделать|придум|прототип|концепц/i],['links','Ссылки','↗','#a18bb5'],['images','Изображения','▧','#bb729d']];
const palette=['#a969eb','#5b9cf2','#de866e','#579d8e','#bb729d','#9196dd'];
const defaults=[{id:'inbox',name:'Входящие',mark:'○',color:'#777397'},...defs.slice(0,4).map(([id,name,mark,color])=>({id,name,mark,color}))];
let state={spaces:structuredClone(defaults),entries:[]}, tab='map',type='',toastTimer,urls=[], busy=false;
const uuid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const dbp=new Promise((res,rej)=>{const a=indexedDB.open('ohapka',1);a.onupgradeneeded=()=>a.result.createObjectStore('vault');a.onsuccess=()=>res(a.result);a.onerror=()=>rej(a.error)});
function element(tag,txt='',cls){const node=document.createElement(tag);if(txt)node.textContent=txt;if(cls)node.className=cls;return node}
function button(txt,fn,cls){const node=element('button',txt,cls);node.type='button';node.onclick=fn;return node}
function message(txt){$('toast').textContent=txt;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').textContent='',3800)}
async function db(mode,next){const base=await dbp;return new Promise((res,rej)=>{const t=base.transaction('vault',mode), req=next(t.objectStore('vault'));t.oncomplete=()=>res(req.result);t.onerror=t.onabort=()=>rej(t.error||req.error)})}
const write=next=>window.ohapkaPersist?window.ohapkaPersist(next):db('readwrite',o=>o.put(next,'state'));
const topicFor=(id,list=state.spaces)=>list.find(s=>s.id===id)||list[0];
function classify(text,file,spaces){const all=text+' '+(file?.name||'');const low=all.toLocaleLowerCase('ru');const custom=spaces.find(s=>!defaults.some(d=>d.id===s.id)&&!defs.some(d=>d[0]===s.id)&&low.includes(s.name.toLocaleLowerCase('ru')));if(custom)return custom.id;const hit=defs.find(d=>d[4]?.test(all));return hit?.[0]||(file?.type?.startsWith('image/')?'images':/https?:\/\//i.test(text)?'links':'inbox')}
function withTopic(id,spaces){if(spaces.some(s=>s.id===id))return spaces;const d=defs.find(x=>x[0]===id);return d?[...spaces,{id,name:d[1],mark:d[2],color:d[3]}]:spaces}
const safeURL=x=>{try{const u=new URL(x);return /^https?:$/.test(u.protocol)?u.href:null}catch{return null}};
const imageFile=f=>/^image\/(png|jpeg|gif|webp|avif|bmp)$/i.test(f?.type||'');
function viewImage(f,label){const img=element('img');img.alt=label;img.loading='lazy';const u=URL.createObjectURL(f);urls.push(u);img.src=u;return img}
function options(sel,first,id=''){sel.replaceChildren();if(first)sel.add(new Option(first,''));state.spaces.forEach(s=>sel.add(new Option(s.name,s.id)));sel.value=id}
const date=new Intl.DateTimeFormat('ru',{day:'numeric',month:'long'}),time=new Intl.DateTimeFormat('ru',{hour:'2-digit',minute:'2-digit'});
const types=[['','Все'],['note','Заметки'],['link','Ссылки'],['image','Фото'],['file','Файлы'],['pin','Важное']];
const basePos=[[20,32],[77,28],[22,68],[80,63],[49,18],[54,79]];
function show(t,scroll=true){tab=t;const id=t==='feed'?'feed':'map';history.replaceState(null,'','#'+id);$('map').hidden=false;$('feed').hidden=false;render();if(scroll){if(t==='feed')$('feed').scrollIntoView({block:'start'});else window.scrollTo({top:0});}}
function render(){options($('captureTopic'),'Определить автоматически',$('captureTopic').value);renderFeed();}
const kind=e=>e.file?imageFile(e.file)?'image':'file':e.link?'link':'note';
const kindName={note:'Заметка',link:'Ссылка',image:'Фото',file:'Файл'};
function renderFeed(){
 urls.forEach(u=>URL.revokeObjectURL(u));urls=[];
 const es=[...state.entries].sort((a,b)=>b.at-a.at),root=$('entries');root.replaceChildren();
 const n=es.length;$('entryCount').textContent=n?String(n):'';
 if(!n){root.append(element('p','Пока тихо.','empty'));return}let last='';
 for(const e of es){
 const d=date.format(e.at);if(last!==d){root.append(element('p',d,'group'));last=d}
 const b=button('',()=>details(e.id),'card');
 b.append(element('small',time.format(e.at)));
 if(imageFile(e.file))b.append(viewImage(e.file,e.name||'Вложение'));
 b.append(element('strong',e.text?.slice(0,320)||e.name||e.link||'Запись'));
 const card=element('article','','entry-wrap'), actions=element('div','','card-actions');
 if(e.text||e.link)actions.append(button('Копировать',()=>copyText(e.text||e.link)));
 actions.append(button('Править',()=>editEntry(e.id)),button('Удалить',()=>deleteEntry(e.id),'remove'));
 card.append(b,actions);root.append(card)
 }
}
let deleting=null;
function deleteEntry(id){deleting=id;if($('details').open)$('details').close();$('deleteDialog').showModal();}
$('deleteConfirm').onclick=async()=>{if(deleting&&await modify(deleting,null)){$('deleteDialog').close();deleting=null;message('Запись удалена.')}};
async function copyText(value){try{await navigator.clipboard.writeText(value);message('Скопировано.');return}catch{}const backup=element('textarea');backup.value=value;backup.style.cssText='position:fixed;left:0;top:0;opacity:0';document.body.append(backup);backup.focus();backup.select();let ok=false;try{ok=document.execCommand('copy')}catch{}backup.remove();message(ok?'Скопировано.':'Не удалось скопировать. Открой запись и выдели текст.')}
let editing=null;
function editEntry(id){const e=state.entries.find(x=>x.id===id);if(!e)return;editing=id;$('editText').value=e.text||'';if($('details').open)$('details').close();$('editDialog').showModal()}
$('editForm').onsubmit=async ev=>{ev.preventDefault();const e=state.entries.find(x=>x.id===editing);if(!e)return;const text=$('editText').value.trim();if(!text&&!e.file){message('Текст не может быть пустым.');return}const link=safeURL(text.match(/https?:\/\/[^\s<>"']+/i)?.[0]?.replace(/[.,!?;]+$/,'')||'');if(await modify(e.id,{text,link})){$('editDialog').close();message('Изменения сохранены.')}};
function openCapture(){if($('capture').open)return;$('captureForm').reset();options($('captureTopic'),'Определить автоматически');$('capture').showModal()}
function moveAnim(text){const island=$('island'),blob=island.querySelector('.organic');island.classList.remove('gulp');blob.classList.remove('gulp');void island.offsetWidth;island.classList.add('gulp');blob.classList.add('gulp');const particle=element('span',text.slice(0,42)||'Сохранено','snippet-particle');particle.setAttribute('aria-hidden','true');island.append(particle);setTimeout(()=>{island.classList.remove('gulp');blob.classList.remove('gulp');particle.remove()},700);}
async function save(e){e.preventDefault();if(busy)return;let text=$('payload').value.trim();const file=$('file').files[0]||null;if(!text&&!file){message('Добавь текст, ссылку или файл.');return}if(file?.size>20*1024*1024){message('Выбери файл до 20 МБ.');return}
 busy=true;$('save').disabled=true;$('quickSave').disabled=true;try{const id=$('captureTopic').value||classify(text,file,state.spaces);const link=safeURL(text.match(/https?:\/\/[^\s<>"']+/i)?.[0]?.replace(/[.,!?;]+$/,'')||'');const entry={id:uuid(),text,link,file,name:file?.name||'',topic:id,at:Date.now(),pin:false};const next={spaces:withTopic(id,state.spaces),entries:[...state.entries,entry]};await write(next);state=next;$('capture').close();if(e.quick){$('quickText').value='';$('quickText').blur();updateComposer();moveAnim(text);signalArrow();}render();$('savedStatus').textContent='Запись сохранена.'}catch{message('Не удалось сохранить. Проверь свободное место и доступ к хранилищу.')}finally{busy=false;$('save').disabled=false;updateComposer()}}
function download(blob,name){const u=URL.createObjectURL(blob);const a=element('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),120000)}
async function modify(id,patch){if(busy)return false;busy=true;try{const next={spaces:state.spaces,entries:state.entries.flatMap(e=>e.id===id?(patch?[{...e,...patch}]:[]):[e])};await write(next);state=next;render();return true}catch{message('Не удалось сохранить изменение.');return false}finally{busy=false}}
function details(id){const e=state.entries.find(x=>x.id===id);if(!e)return;const root=$('detailBody');root.replaceChildren();const head=element('div','','section');head.append(element('h2','Запись'),button('Закрыть',()=>$('details').close(),'quiet'));root.append(head);if(imageFile(e.file))root.append(viewImage(e.file,e.name||'Вложение'));if(e.text)root.append(element('p',e.text,'detail-text'));
 if(e.link){const a=element('a','Открыть ссылку');a.href=e.link;a.target='_blank';a.rel='noopener noreferrer';root.append(a)}
 if(e.file)root.append(button('Скачать '+e.name,()=>download(e.file,e.name),'outline'));
 if(e.text)root.append(button('Копировать',()=>copyText(e.text)));root.append(button('Править',()=>editEntry(id)),button('Удалить',()=>deleteEntry(id),'quiet danger'));if(!$('details').open)$('details').showModal();
}
async function createSpace(e){e.preventDefault();const name=$('spaceName').value.trim();if(!name||busy)return;if(state.spaces.some(s=>s.name.toLocaleLowerCase('ru')===name.toLocaleLowerCase('ru'))){message('Такое пространство уже есть.');return}
 busy=true;try{const next={...state,spaces:[...state.spaces,{id:uuid(),name,mark:'◈',color:palette[state.spaces.length%palette.length]}]};await write(next);state=next;$('spaceDialog').close();render();message('Создано · '+name)}catch{message('Не удалось создать пространство.')}finally{busy=false}}
const dataUrl=b=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>rej(r.error);r.readAsDataURL(b)});
async function backup(){try{const entries=[];for(const e of state.entries)entries.push({...e,file:e.file?await dataUrl(e.file):null});download(new Blob([JSON.stringify({version:1,spaces:state.spaces,entries})],{type:'application/json'}),'ohapka-backup.json');message('Копия подготовлена.')}catch{message('Не удалось сделать копию.')}}
async function restore(f){if(!f||busy)return;busy=true;try{if(f.size>100*1024*1024)throw Error();const v=JSON.parse(await f.text());if(v.version!==1||!Array.isArray(v.spaces)||!Array.isArray(v.entries))throw Error();let spaces=[...state.spaces];const aliases=new Map();for(const s of v.spaces){if(typeof s.id!=='string'||typeof s.name!=='string'||!s.name.trim())throw Error();const found=spaces.find(x=>x.id===s.id||x.name.toLowerCase()===s.name.toLowerCase());if(found)aliases.set(s.id,found.id);else{spaces.push({id:s.id,name:s.name.slice(0,35),mark:'◈',color:palette[spaces.length%palette.length]});aliases.set(s.id,s.id)}}
 const entries=[...state.entries],seen=new Set(entries.map(e=>e.id));for(const e of v.entries){if(typeof e.id!=='string'||seen.has(e.id))continue;let file=null;if(e.file){if(typeof e.file!=='string'||!/^data:[^,]*;base64,/i.test(e.file))throw Error();file=await (await fetch(e.file)).blob();if(file.size>20*1024*1024)throw Error()}entries.push({id:e.id,text:String(e.text||'').slice(0,16000),link:safeURL(e.link),file,name:String(e.name||'').slice(0,255),topic:aliases.get(e.topic)||'inbox',at:Number.isFinite(e.at)&&e.at>0&&e.at<8.64e15?e.at:Date.now(),pin:!!e.pin});seen.add(e.id)}const next={spaces,entries};await write(next);state=next;render();message('Копия добавлена без дубликатов.')}catch{message('Не удалось прочитать копию. Данные не изменены.')}finally{busy=false;$('import').value=''}}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>show(b.dataset.tab));document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());$('extraCapture').onclick=()=>{$('prefs').close();openCapture()};$('quickForm').onsubmit=e=>{e.preventDefault();if(busy)return;const value=$('quickText').value.trim();if(!value){$('quickText').focus();return}$('captureForm').reset();$('payload').value=value;save({preventDefault(){},quick:true});};function updateComposer(pulse=false){const input=$('quickText'),orb=$('island'),typed=input.value.trim().length;orb.classList.toggle('has-content',!!typed);$('quickSave').disabled=busy||!typed;if(typed){orb.style.setProperty('--shift',((typed%11)-5)+'deg');orb.style.setProperty('--hue',(32+typed%60)+'deg');}if(pulse&&typed&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){orb.animate([{scale:'1'},{scale:'1.018'},{scale:'1'}],{duration:380,easing:'ease-out'});}}
function signalArrow(){const a=$('scrollFeed');a.classList.remove('signal');void a.offsetWidth;a.classList.add('signal');setTimeout(()=>a.classList.remove('signal'),850);}
$('quickText').addEventListener('input',()=>updateComposer(true));$('quickText').addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();$('quickForm').requestSubmit();}});updateComposer();
$('captureForm').onsubmit=save;$('settings').onclick=()=>$('prefs').showModal();$('export').onclick=backup;$('import').onchange=e=>restore(e.target.files[0]);const cue=$('scrollFeed');let cueFrame=0;
function trackCue(){if(cueFrame)return;cueFrame=requestAnimationFrame(()=>{cueFrame=0;const y=Math.max(0,window.scrollY),p=Math.min(1,y/140);cue.style.setProperty('--cue-offset',Math.round(p*19)+'px');cue.style.setProperty('--cue-alpha',String(1-p));cue.classList.toggle('depart',p>.025);});}
window.addEventListener('scroll',trackCue,{passive:true});window.addEventListener('resize',trackCue,{passive:true});trackCue();
cue.onclick=()=>{cue.classList.add('depart');show('feed');};$('welcomeDone').onclick=()=>$('welcome').close();$('welcome').addEventListener('close',()=>{try{localStorage.setItem('ohapka-onboard-v3','yes')}catch{}});window.addEventListener('hashchange',()=>show(location.hash==='#feed'?'feed':'map'));
const ohapkaReady=(async()=>{try{state=(await db('readonly',o=>o.get('state')))||state}catch{message('Браузер заблокировал локальное хранилище.')}show(location.hash==='#feed'?'feed':'map',location.hash==='#feed');try{if(!localStorage.getItem('ohapka-onboard-v3'))$('welcome').showModal()}catch{}if('serviceWorker'in navigator&&/^https?:$/.test(location.protocol))navigator.serviceWorker.register('./sw.js').catch(()=>{})})();
