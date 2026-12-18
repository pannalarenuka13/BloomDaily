const C='bloomdaily-v18',A=['./','index.html','bloom-plus.js','manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(A)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('bloomdaily-')&&x!=C).map(x=>caches.delete(x)))));self.clients.claim()});
/* network first; only good responses are cached; index.html is the fallback for page loads only */
self.addEventListener('fetch',e=>{const q=e.request;if(q.method!=='GET')return;e.respondWith(fetch(q).then(r=>{if(r&&r.status===200&&r.type==='basic'){const cp=r.clone();caches.open(C).then(c=>c.put(q,cp)).catch(()=>{})}return r}).catch(()=>caches.match(q,{ignoreSearch:true}).then(m=>m||(q.mode==='navigate'?caches.match('index.html'):Response.error()))))});
