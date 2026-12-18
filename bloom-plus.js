/* BloomDaily accounts + cloud sync (Supabase REST, RLS-protected). Loaded after the main script. */
(()=>{
const C=window.BLOOM_CFG||{},CLOUD=!!(C.url&&C.key),q=s=>document.querySelector(s),B=window.BP={};
/* ================= ACCOUNTS + CLOUD SYNC (Supabase REST, RLS-protected) ================= */
const AK='bloom_auth';let A=null,sync='';try{A=JSON.parse(localStorage.getItem(AK))}catch(e){}
const hd=t=>({apikey:C.key,Authorization:'Bearer '+(t||C.key),'Content-Type':'application/json'});
async function au(p,b){const r=await fetch(C.url+'/auth/v1/'+p,{method:'POST',headers:hd(),body:JSON.stringify(b)}),j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.msg||j.error_description||j.message||'Request failed');return j}
function setA(j){if(!j||!j.access_token)return false;const u=j.user||{};A={t:j.access_token,r:j.refresh_token,uid:u.id||(A&&A.uid),email:u.email||(A&&A.email),exp:Date.now()+(j.expires_in||3600)*1e3-6e4};localStorage.setItem(AK,JSON.stringify(A));return true}
async function tok(){if(!A)return null;if(Date.now()>A.exp){try{setA(await au('token?grant_type=refresh_token',{refresh_token:A.r}))}catch(e){return null}}return A&&A.t}
async function rq(m,tb,qs,b,x){const t=await tok();if(!t)throw new Error('Signed out');const r=await fetch(C.url+'/rest/v1/'+tb+qs,{method:m,headers:{...hd(t),...x},body:b&&JSON.stringify(b)});if(!r.ok){let tx='';try{tx=await r.text()}catch(e){}throw new Error('Sync failed ('+r.status+') '+tx.slice(0,100))}return r.status==204?null:r.json()}
window.BPC={on:()=>!!(CLOUD&&A),uid:()=>A&&A.uid,q:rq};
async function rest(m,qs,b,x){const t=await tok();if(!t)throw new Error('Signed out');const r=await fetch(C.url+'/rest/v1/bloom_state'+qs,{method:m,headers:{...hd(t),...x},body:b&&JSON.stringify(b)});if(!r.ok)throw new Error('Sync failed ('+r.status+')');return r.status==204?null:r.json()}
/* Health and Comfort Corner screens were removed, but their saved data is still carried through sync so it is never wiped. */
const HL='bloomdaily_health_v1',CCL='bloomdaily_comfort_v1';
const ls=k=>{try{return JSON.parse(localStorage.getItem(k))||undefined}catch(e){return undefined}};
/* combine two copies without dropping entries: lists join by id, this device wins on plain values */
const join=(a,b)=>{if(a===undefined)return b;if(b===undefined)return a;if(Array.isArray(a)&&Array.isArray(b)){const key=x=>x&&typeof x=='object'&&x.id!=null?x.id:JSON.stringify(x),m=new Map(a.map(x=>[key(x),x]));b.forEach(x=>m.set(key(x),x));return[...m.values()]}if(a&&b&&typeof a=='object'&&typeof b=='object'){const o={...a};for(const k in b)o[k]=join(a[k],b[k]);return o}return b};
const keepLocal=(k,idb,v)=>{if(v===undefined)return;const s=JSON.stringify(v);try{localStorage.setItem(k,s)}catch(e){}kvs(idb,s)};
const getRow=()=>rest('GET','?select=data,updated_at&user_id=eq.'+A.uid);
async function blob(){let h=ls(HL)||ls2(await kvg('health')),c=ls(CCL)||ls2(await kvg('comfort'));
 if(h===undefined||c===undefined){const r=await getRow(),o=r[0]&&r[0].data||{};h=h===undefined?o.h:h;c=c===undefined?o.c:c}
 return{d:D,h,c}}
const ls2=s=>{try{return JSON.parse(s)||undefined}catch(e){return undefined}};
const say2=m=>{sync=m;const s=q('#sv');if(s)s.textContent=m};
async function push(){if(!A)return;say2('Syncing…');try{const ts=new Date().toISOString(),data=await blob();await rest('POST','?on_conflict=user_id',{user_id:A.uid,data,updated_at:ts},{Prefer:'resolution=merge-duplicates,return=minimal'});localStorage.setItem('bloom_sync',ts);localStorage.removeItem('bloom_dirty');say2('Synced ✓')}catch(e){say2('⚠ Saved here, not synced yet: '+e.message)}return sync[0]=='S'}
let pt;const pushSoon=()=>{if(!A)return;localStorage.setItem('bloom_dirty','1');clearTimeout(pt);pt=setTimeout(push,1500)};
const fresh=()=>({set:{start:today(),target:80,rid:'r1',cs:[]},routines:[{id:'r1',name:'My daily routine',tasks:[]}],days:{},periods:[]});
function apply(s){const tx=D.tx;D=s.d;norm();if(tx&&tx.length)D.tx=join(D.tx||[],tx);keepLocal(HL,'health',join(ls(HL),s.h));keepLocal(CCL,'comfort',join(ls(CCL),s.c));syncT();persist()}
const hasData=()=>Object.keys(D.days).length||Object.keys(D.sl).length||D.routines.some(r=>r.tasks.some(t=>!isExample(t)));
async function pull(){try{await pull0()}catch(e){say2('⚠ Couldn’t reach your account. Using this device’s copy.')}}
async function pull0(){const r=await getRow();if(!r.length){if(!localStorage.getItem('bloom_first')&&hasData()&&!confirm('Upload the data on this device to your new account? Choose Cancel if it belongs to someone else.')){localStorage.setItem('bloom_legacy_backup',JSON.stringify(D));D=fresh();norm();seed();persist()}localStorage.setItem('bloom_first','1');return push()}
 if(localStorage.getItem('bloom_dirty'))return push();if(r[0].updated_at>(localStorage.getItem('bloom_sync')||'')){apply(r[0].data);localStorage.setItem('bloom_sync',r[0].updated_at)}if(sync.indexOf('⚠')==0)say2('Synced ✓')}
B.in=async up=>{try{const e=q('#ae').value.trim(),p=q('#ap').value;if(up){const j=await au('signup',{email:e,password:p});if(!setA(j))return alert('Account created. Please confirm your email, then sign in.')}else setA(await au('token?grant_type=password',{email:e,password:p}));await pull();render()}catch(x){alert(x.message)}};
B.out=async()=>{if(!(await push())&&!confirm('Your latest changes could not be synced. Sign out anyway? (Export a backup first.)'))return;['bloomdaily_v1','bloomdaily_health_v1','bloomdaily_comfort_v1',AK,'bloom_sync','bloom_dirty','bloom_first','bm_sp','bm_pl'].forEach(k=>localStorage.removeItem(k));await Promise.all([kvs('backup-v3',null),kvs('data',null),kvs('health',null),kvs('comfort',null)]);location.reload()};
const acct=()=>`<div class="card"><h3>Your account</h3>${!CLOUD?'<small>Cloud sync is off, so your data stays on this device only. To turn on private accounts, add your Supabase URL and anon key in index.html (BLOOM_CFG) and run supabase_setup.sql.</small>':A?`<p>Signed in as <b>${esc(A.email||'')}</b><br><small>${esc(sync||'Your data syncs privately to your account.')}</small></p><div class="row"><button onclick="BP.sync()">Sync now</button><button onclick="BP.out()">Sign out</button></div>`:'<small>Sign in to keep your data private and use it on any device. Each account only ever sees its own data.</small><div class="row"><input id="ae" type="email" placeholder="Email" autocomplete="email"><input id="ap" type="password" placeholder="Password (8+ characters)" autocomplete="current-password"></div><div class="row"><button class="pr" onclick="BP.in(false)">Sign in</button><button onclick="BP.in(true)">Create account</button></div>'}</div>`;
B.sync=async()=>{await push();render()};
V.acct=()=>acct();

/* ================= wiring ================= */
const _save=save;save=function(){_save();pushSoon()};
const refresh=async()=>{if(!CLOUD||!A)return;const before=JSON.stringify(D);await pull();if(JSON.stringify(D)!=before)render()};
ready.then(()=>{if(!CLOUD)return;q('#ac').hidden=false;refresh()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
addEventListener('online',refresh);
})();
