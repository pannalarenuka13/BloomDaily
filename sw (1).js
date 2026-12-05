/* BloomDaily service worker.
   v17: fixes two bugs that could break the PDF reader.
   1) A failed request for ANY file used to be answered with index.html. A module/worker request then received HTML instead of JavaScript,
      which the browser reports as "Failed to fetch dynamically imported module". index.html is now only a fallback for page navigations.
   2) Error responses (404 etc.) were stored in the cache. Only successful (200) responses are cached now.
   Old caches are deleted on activate, so a stale or broken pdf.min.mjs can no longer persist. */
const C='bloomdaily-v17',A=['./','index.html','bloom-plus.js','bloom-content.js','bloom-money.js','manifest.webmanifest','./icon-192.png','./icon-512.png'],
 V=['vendor/pdf.min.mjs','vendor/pdf.worker.min.mjs'];/* PDF reader, cached best-effort so PDFs also open offline */
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(A).then(()=>Promise.all(V.map(u=>c.add(u).catch(()=>{}))))));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!=C).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener('fetch',e=>{const q=e.request;if(q.method!=='GET')return;if(q.url.indexOf('/vendor/tesseract/')>-1)return;/* the 13 MB OCR engine is fetched on demand and not kept in the cache */
 if(q.headers.has('range'))return;
 e.respondWith(fetch(q).then(r=>{if(r&&r.status===200&&r.type==='basic'){const cp=r.clone();caches.open(C).then(c=>c.put(q,cp)).catch(()=>{})}return r}).catch(()=>caches.match(q,{ignoreSearch:true}).then(m=>m||(q.mode==='navigate'?caches.match('index.html'):Response.error()))))});
