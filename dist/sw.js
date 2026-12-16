const CACHE='ohapka-shell-v7';
const ASSETS=['./','./index.html','./style.css?v=7','./app.js?v=7','./cloud.js?v=7','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('ohapka-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==location.origin)return;
 if(e.request.mode==='navigate'){e.respondWith(fetch(e.request).catch(()=>caches.match('./index.html')));return}
 if(ASSETS.slice(1).some(a=>new URL(a,self.registration.scope).href===u.href))e.respondWith(caches.match(e.request).then(x=>x||fetch(e.request)));
});
