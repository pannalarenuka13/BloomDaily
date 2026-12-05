/* BloomDaily+ : transactions, per-user accounts (Supabase REST + RLS), onboarding, village game.
   Loaded after the main script; works on top of its globals (D, save, V, GR ...). */
(()=>{
const C=window.BLOOM_CFG||{},CLOUD=!!(C.url&&C.key),q=s=>document.querySelector(s),B=window.BP={};
const CATS=['Food & Dining','Groceries','Shopping','Transportation','Education','Healthcare','Bills & Utilities','Entertainment','Travel','Housing','Personal Care','Transfers','Income','Other'];
const TX=()=>D.tx||(D.tx=[]),allCats=()=>[...CATS,...(D.txc||[])];
const nc=c=>allCats().find(x=>x.toLowerCase()==String(c||'').trim().toLowerCase())||String(c||'').trim()||'Uncategorised';
const say=m=>{try{ccToast(m)}catch(e){}};
const css=document.createElement('style');css.textContent=`
#txm{position:fixed;inset:0;z-index:150;background:#35293a99;display:grid;place-items:center;padding:14px;overflow:auto}
.txb{background:var(--card);border-radius:22px;padding:18px;max-width:440px;width:100%;box-shadow:0 20px 60px #35293a66;animation:f .3s}
.vsc{width:100%;display:block;border-radius:16px;background:#eaf5e1}
.vnew{transform-box:fill-box;transform-origin:50% 100%;animation:vpop 1s cubic-bezier(.2,1.4,.4,1) both}
@keyframes vpop{0%{transform:scale(0);opacity:0}100%{transform:scale(1);opacity:1}}
.vcl{animation:drift 30s linear infinite alternate}.vlock{opacity:.55}
@media(prefers-reduced-motion:reduce){.vnew,.vcl{animation:none}}`;document.head.appendChild(css);

/* ================= MONEY: import / paste / manual / confirm ================= */
const hk=(d,a,s)=>d+'|'+(+a).toFixed(2)+'|'+String(s).toLowerCase().replace(/\s+/g,' ').trim();
function addTx(rows,src){let n=0,dup=0;const t0=today();rows.forEach(r=>{const h=hk(r.d,r.amt,r.desc+(r.ref||''));if(TX().some(x=>x.h==h)){dup++;return}
 TX().push({id:uid(),h,d:r.d,amt:+r.amt,desc:r.desc,src,st:r.st||(r.d==t0?'pending':'later'),type:r.type||'sp',cat:r.cat||'',note:r.note||''});n++});save();return{n,dup}}
const MON='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
function pd(s){s=String(s).trim();let m,y;if(m=s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/))return m[1]+'-'+pad(m[2])+'-'+pad(m[3]);
 if(m=s.match(/^(\d{1,2})[-\/ ](\d{1,2})[-\/ ](\d{2,4})/)){y=m[3].length==2?'20'+m[3]:m[3];return y+'-'+pad(m[2])+'-'+pad(m[1])}
 if(m=s.match(/^(\d{1,2})[-\/ ]([A-Za-z]{3})[a-z]*[-\/ ,]*(\d{2,4})/)){const i=MON.indexOf(m[2].toLowerCase());if(i<0)return null;y=m[3].length==2?'20'+m[3]:m[3];return y+'-'+pad(i+1)+'-'+pad(m[1])}return null}
function csv(t){const R=[];let r=[],c='',qt=false;for(let i=0;i<t.length;i++){const h=t[i];if(qt){if(h=='"'){if(t[i+1]=='"'){c+='"';i++}else qt=false}else c+=h}else if(h=='"')qt=true;else if(h==',')r.push(c),c='';else if(h=='\n'||h=='\r'){if(h=='\r'&&t[i+1]=='\n')i++;r.push(c);c='';if(r.some(x=>x.trim()))R.push(r);r=[]}else c+=h}r.push(c);if(r.some(x=>x.trim()))R.push(r);return R}
function stmt(t){const R=csv(t),hi=R.findIndex(r=>r.some(c=>/date/i.test(c))&&r.some(c=>/debit|withdraw|amount|\bdr\b/i.test(c)));if(hi<0)return null;
 const H0=R[hi].map(x=>x.toLowerCase()),f=re=>H0.findIndex(x=>re.test(x)),dI=f(/date/),sI=f(/desc|narrat|particular|detail|remark/),db=f(/debit|withdraw|\bdr\b/),cr=f(/credit|deposit|\bcr\b/),am=f(/amount/),rf=f(/ref|chq|cheque|utr/),num=s=>+String(s||'').replace(/[^0-9.\-]/g,'')||0,rows=[];let skip=0;
 R.slice(hi+1).forEach(r=>{const d=pd(r[dI]||'');if(!d)return;let a=db>=0?num(r[db]):0;if(!a&&am>=0&&cr<0)a=Math.abs(num(r[am]));if(!(a>0)){skip++;return}rows.push({d,amt:a,desc:(r[sI]||'Payment').trim(),ref:rf>=0?(r[rf]||'').trim():''})});return{rows,skip}}
function sms(t){const m=t.match(/(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d+)?)/i);if(!m||!/debit|spent|paid|sent|purchase|withdrawn/i.test(t))return null;
 const dm=t.match(/(\d{1,2}[-\/][A-Za-z0-9]{1,3}[-\/]\d{2,4})/),to=t.match(/(?:to|at|towards)\s+([A-Za-z0-9@.&'_ -]{3,40}?)(?:\s+on\s|\s+ref|\.|,|$)/i);
 return{d:(dm&&pd(dm[1]))||today(),amt:+m[1].replace(/,/g,''),desc:to?to[1].trim():'Payment (pasted SMS)'}}
const rep=(r,w)=>{say(`${w}: ${r.n} new${r.dup?`, ${r.dup} duplicate${r.dup>1?'s':''} skipped`:''}`);render();txCheck()};
B.sms=()=>{const t=q('#tsms').value.trim(),r=t&&sms(t);if(!r)return say('Couldn’t find a debit amount in that message.');rep(addTx([r],'sms'),'Message read')};
B.imp=async f=>{if(!f)return;const r=stmt(await f.text());if(!r||!r.rows.length)return say('No payment rows found. Use a CSV with Date, Description and Debit/Amount columns.');const x=addTx(r.rows,'csv');say(`Imported ${x.n} payments, ${x.dup} duplicates skipped, ${r.skip} credits/blank rows ignored`);render();txCheck()};
B.man=()=>{const a=+q('#ma').value,d=q('#md').value||today(),ds=q('#mds').value.trim()||'Manual entry',c=q('#mc').value,ty=q('#mt').value;if(!(a>0))return say('Enter an amount.');
 const r=addTx([{d,amt:a,desc:ds,type:ty,cat:ty=='sv'?'Savings':c,st:'done'}],'manual');if(!r.n)return say('That exact transaction already exists.');say('Saved ✓');render()};
/* confirmation popup: only TODAY's unclassified imported/pasted payments, once each */
let qm=null;
function txCheck(){if(q('#txm'))return;const p=TX().filter(x=>x.st=='pending'&&x.d==today());if(p.length)openM(p[0].id,false)}
function openM(id,edit){const t=TX().find(x=>x.id==id);if(!t)return;qm={id,edit,type:t.type||'sp',cat:t.cat||'',note:t.note||''};drawM()}
function drawM(){const t=TX().find(x=>x.id==qm.id);let m=q('#txm');if(!m){m=document.createElement('div');m.id='txm';m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');document.body.appendChild(m)}
 const n=q('#txn');if(n)qm.note=n.value;
 m.innerHTML=`<div class="txb"><h3>${qm.edit?'Edit transaction':'Hey hottie! 💗'}</h3><p>${qm.edit?'':'We found a new transaction. What was this payment for?'}</p><div class="tile"><b style="font-size:1.4rem">${fa(t.amt)}</b><br><small>${fD(t.d,1)} · from ${t.src=='csv'?'imported statement':t.src=='sms'?'pasted message':'manual entry'}</small><br>${esc(t.desc)}</div>
 <div class="row"><button class="${qm.type=='sp'?'on':''}" onclick="BP.ty('sp')">Spending</button><button class="${qm.type=='sv'?'on':''}" onclick="BP.ty('sv')">Savings</button></div>
 ${qm.type=='sp'?`<div class="chips">${allCats().map((c,i)=>`<button class="chip ${qm.cat==c?'on':''}" onclick="BP.ct(${i})">${esc(c)}</button>`).join('')}</div><div class="row"><input id="txc" placeholder="Add your own category" style="flex:1"><button onclick="BP.ac()">Add</button></div>`:''}
 <textarea id="txn" placeholder="Notes (optional)" style="min-height:60px">${esc(qm.note)}</textarea><div class="row"><button class="pr" onclick="BP.ok()">Save</button><button onclick="BP.later()">${qm.edit?'Cancel':'Decide later'}</button></div></div>`}
B.ty=t=>{qm.type=t;drawM()};B.ct=i=>{qm.cat=allCats()[i];drawM()};
B.ac=()=>{const v=q('#txc').value.trim();if(!v)return;if(!allCats().some(c=>c.toLowerCase()==v.toLowerCase()))(D.txc=D.txc||[]).push(v);qm.cat=nc(v);save();drawM()};
const closeM=()=>{const m=q('#txm');m&&m.remove();qm=null;render();txCheck()};
B.ok=()=>{const t=TX().find(x=>x.id==qm.id),n=q('#txn').value;if(qm.type=='sp'&&!qm.cat)return say('Pick a category first 🌸');Object.assign(t,{st:'done',type:qm.type,cat:qm.type=='sv'?'Savings':qm.cat,note:n,why:n||t.why||'',cs:'user',u:new Date().toISOString()});save();say('Saved ✓');closeM()};
B.later=()=>{const t=TX().find(x=>x.id==qm.id);if(!qm.edit&&t.st=='pending'){t.st='auto';t.u=new Date().toISOString();save()}closeM()};
B.edit=id=>openM(id,true);B.del=id=>{D.tx=TX().filter(x=>x.id!=id);save();render()};
window.txSp=d=>TX().reduce((a,x)=>a+(x.st=='done'&&x.type=='sp'&&x.d==d?x.amt:0),0);
window.txDays=()=>[...new Set(TX().filter(x=>x.st=='done'&&x.type=='sp').map(x=>x.d))];
window.txSvM=m=>TX().reduce((a,x)=>a+(x.st=='done'&&x.type=='sv'&&x.d.startsWith(m)?x.amt:0),0);
function catSum(m){const o={};Object.keys(D.days).filter(d=>d.startsWith(m)).forEach(d=>(D.days[d].sp||[]).forEach(z=>{const k=nc(z.cat);o[k]=(o[k]||0)+(+z.amt||0)}));
 TX().filter(x=>x.st=='done'&&x.type=='sp'&&x.d.startsWith(m)).forEach(x=>{const k=nc(x.cat);o[k]=(o[k]||0)+x.amt});return Object.entries(o).sort((a,b)=>b[1]-a[1])}
V.tx=()=>{const m=cur.slice(0,7),sp=spM(m),sv=svM(m),cs=catSum(m),mx=Math.max(1,...cs.map(c=>c[1])),
 allSp=[...new Set([...Object.keys(D.days),...txDays()])].reduce((a,d)=>a+(spOf(d)||0),0),allSv=SV().en.reduce((a,e)=>a+e.amt,0)+txSvM(''),
 ms=Array.from({length:6},(_,i)=>iso(new Date(+m.slice(0,4),+m.slice(5)-1-(5-i),1)).slice(0,7)),later=TX().filter(x=>x.st=='later'),
 rows=[...TX().filter(x=>x.st=='done'&&x.d.startsWith(m)).map(x=>({...x,own:1})),...Object.keys(D.days).filter(d=>d.startsWith(m)).flatMap(d=>(D.days[d].sp||[]).map(z=>({d,amt:+z.amt,desc:z.why||'',cat:nc(z.cat),type:'sp'})))].sort((a,b)=>a.d<b.d?1:-1),
 byD={};rows.forEach(r=>(byD[r.d]=byD[r.d]||[]).push(r));
 const row=r=>`<div class="hist"><b>${r.type=='sv'?'＋':'−'}${fa(r.amt)}</b> · ${esc(r.cat)} <small>${esc(r.desc)}${r.note?' · '+esc(r.note):''}</small>${r.own?`<br><button onclick="BP.edit('${r.id}')">Edit</button> <button onclick="arm('tx${r.id}',()=>BP.del('${r.id}'))">${armed=='tx'+r.id?'Tap again to delete':'Delete'}</button>`:'<br><small>Manual spending entry – edit on the Spending page</small>'}</div>`;
 return `<div class="g4"><div class="tile">Total spending<b>${fa(allSp)}</b></div><div class="tile">Total savings<b>${fa(allSv)}</b></div><div class="tile">${MF[+m.slice(5)-1]} spending<b>${fa(sp)}</b></div><div class="tile">${MF[+m.slice(5)-1]} savings<b>${fa(sv)}</b></div></div>
<div class="card"><h3>Add transactions</h3><small>A web app can’t read your bank or UPI app, so BloomDaily only shows payments that you paste, import or add yourself. Nothing is marked “found” unless it came from one of these.</small>
<details open><summary>Paste a bank / UPI SMS</summary><textarea id="tsms" placeholder="Rs.250.00 debited from A/c XX1234 on 01-12-26 to VPA …"></textarea><button class="pr" onclick="BP.sms()">Read message</button></details>
<details><summary>Import a bank statement (CSV)</summary><input type="file" accept=".csv,text/csv" onchange="BP.imp(this.files[0])"><br><small>Needs Date, Description and Debit (or Amount) columns. Duplicates are skipped. Only today’s payments trigger the question popup; older ones go to “Needs a category”.</small></details>
<details><summary>Add manually</summary><div class="row"><input id="ma" type="number" min="0" step="any" placeholder="Amount" style="width:110px"><input id="md" type="date" value="${today()}"><select id="mt"><option value="sp">Spending</option><option value="sv">Savings</option></select></div><div class="row"><input id="mds" placeholder="Description" style="flex:1"><select id="mc">${allCats().map(c=>`<option>${esc(c)}</option>`).join('')}</select></div><button class="pr" onclick="BP.man()">Save</button></details></div>
${later.length?`<div class="card"><h3>Needs a category</h3><small>No pressure. These are older or postponed, and you’ll never get a popup for them.</small>${later.map(x=>`<div class="hist"><b>${fa(x.amt)}</b> · ${fD(x.d)} · ${esc(x.desc)} <button onclick="BP.edit('${x.id}')">Classify</button></div>`).join('')}</div>`:''}
<div class="card"><h3>Spending by category · ${MF[+m.slice(5)-1]}</h3>${cs.map(([k,v])=>`<div class="row"><span style="width:105px;font-size:.85rem">${esc(k)}</span><div class="pb" style="flex:1"><i style="width:${v/mx*100}%"></i></div><b style="font-size:.85rem">${fa(v)}</b></div>`).join('')||'<small>Nothing categorised this month yet.</small>'}</div>
<div class="card"><h3>Spending vs savings (6 months)</h3>${pair(ms.map(spM),ms.map(svM),ms.map(x=>MF[+x.slice(5)-1].slice(0,3)),fa)}</div>
<div class="card"><h3>Daily history</h3>${Object.keys(byD).map(d=>`<b>${fD(d,1)}</b>${byD[d].map(row).join('')}`).join('')||'<small>No transactions this month.</small>'}</div>
<div class="card"><h3>Monthly history</h3>${[...new Set([...Object.keys(D.days),...TX().map(x=>x.d),...SV().en.map(e=>e.d)].map(d=>d.slice(0,7)))].sort().reverse().map(k=>`<div class="hist"><b>${MF[+k.slice(5)-1]} ${k.slice(0,4)}</b> · spent ${fa(spM(k))} · saved ${fa(svM(k))}</div>`).join('')||'<small>No history yet.</small>'}</div>`};

/* ================= ONBOARDING (empty checklist for new users) ================= */
const SUG=[['Yoga','yoga'],['Meditate','yoga'],['Morning stretch','move'],['Walk 20 minutes','move'],['Study session','study'],['Read 10 pages','study'],['Practice music','music'],['Skincare routine','care'],['Drink enough water','habit'],['Write in my diary','habit'],['Save some money','money'],['Tidy my space','habit']];
B.addT=(t,k)=>{t=(t||'').trim();if(!t)return;if(!R().tasks.some(z=>z.t.toLowerCase()==t.toLowerCase()))R().tasks.push({id:uid(),t,f:'daily',en:true,k:k||undefined});T={};syncT();save();render()};
B.addC=()=>{B.addT(q('#onc').value)};B.goal=v=>{D.set.target=+v||80;save()};
const onb=()=>`<div class="card hero"><div><h2>Welcome to BloomDaily 🌸</h2><p>This is your own space. Nothing here is shared with anyone. Choose a few daily activities to begin. You can change them any time in Settings.</p></div></div>
<div class="card"><h3>Pick your daily activities</h3><div class="chips">${SUG.map(([t,k])=>`<button class="chip" onclick="BP.addT('${t}','${k}')">＋ ${t}</button>`).join('')}</div><div class="row"><input id="onc" placeholder="Or write your own activity" style="flex:1"><button class="pr" onclick="BP.addC()">Add</button></div>
<div class="row">Daily goal <input type="number" min="1" max="100" value="${D.set.target}" onchange="BP.goal(this.value)"> % of activities</div><small>Each activity you complete helps your village grow 🏡</small></div>`;
const _td=V.today;V.today=()=>R().tasks.length?_td():onb()+(CLOUD&&!A?acct():'');

/* ================= ACCOUNTS + CLOUD SYNC (Supabase REST, RLS-protected) ================= */
const AK='bloom_auth';let A=null,sync='';try{A=JSON.parse(localStorage.getItem(AK))}catch(e){}
const hd=t=>({apikey:C.key,Authorization:'Bearer '+(t||C.key),'Content-Type':'application/json'});
async function au(p,b){const r=await fetch(C.url+'/auth/v1/'+p,{method:'POST',headers:hd(),body:JSON.stringify(b)}),j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.msg||j.error_description||j.message||'Request failed');return j}
function setA(j){if(!j||!j.access_token)return false;const u=j.user||{};A={t:j.access_token,r:j.refresh_token,uid:u.id||(A&&A.uid),email:u.email||(A&&A.email),exp:Date.now()+(j.expires_in||3600)*1e3-6e4};localStorage.setItem(AK,JSON.stringify(A));return true}
async function tok(){if(!A)return null;if(Date.now()>A.exp){try{setA(await au('token?grant_type=refresh_token',{refresh_token:A.r}))}catch(e){return null}}return A&&A.t}
async function rq(m,tb,qs,b,x){const t=await tok();if(!t)throw new Error('Signed out');const r=await fetch(C.url+'/rest/v1/'+tb+qs,{method:m,headers:{...hd(t),...x},body:b&&JSON.stringify(b)});if(!r.ok){let tx='';try{tx=await r.text()}catch(e){}throw new Error('Sync failed ('+r.status+') '+tx.slice(0,100))}return r.status==204?null:r.json()}
window.BPC={on:()=>!!(CLOUD&&A),uid:()=>A&&A.uid,q:rq};
async function rest(m,qs,b,x){const t=await tok();if(!t)throw new Error('Signed out');const r=await fetch(C.url+'/rest/v1/bloom_state'+qs,{method:m,headers:{...hd(t),...x},body:b&&JSON.stringify(b)});if(!r.ok)throw new Error('Sync failed ('+r.status+')');return r.status==204?null:r.json()}
const blob=()=>({d:window.BMsync&&BMsync.on()?{...D,tx:[]}:D,h:H,c:CC});
async function push(){if(!A)return;try{const ts=new Date().toISOString();await rest('POST','?on_conflict=user_id',{user_id:A.uid,data:blob(),updated_at:ts},{Prefer:'resolution=merge-duplicates,return=minimal'});localStorage.setItem('bloom_sync',ts);localStorage.removeItem('bloom_dirty');sync='Synced ✓';if(window.BMsync){await BMsync.push();if(BMsync.msg&&BMsync.msg[0]=='⚠')sync=BMsync.msg}}catch(e){sync='⚠ '+e.message}const s=q('#sv');if(s)s.textContent=sync;return sync[0]=='S'}
let pt;const pushSoon=()=>{if(!A)return;localStorage.setItem('bloom_dirty','1');clearTimeout(pt);pt=setTimeout(push,2500)};
const fresh=()=>({set:{start:today(),target:80,rid:'r1',cs:[]},routines:[{id:'r1',name:'My daily routine',tasks:[]}],days:{},periods:[]});
function apply(s){const sp=localStorage.getItem('bm_sp')||'',un=(D.tx||[]).filter(t=>(t.u||'2000')>sp&&t.u);D=s.d;norm();if(un.length){const ids=new Set((D.tx||[]).map(t=>t.id));D.tx=[...(D.tx||[]),...un.filter(t=>!ids.has(t.id))]}if(s.h)H={wt:[],ms:[],ap:[],md:[],nt:[],...s.h};if(s.c)CC={...CC,...s.c};T={};syncT();_save();hsave();ccSave()}
async function pull(){await pull0();if(window.BMsync){await BMsync.pull();await BMsync.push()}}
async function pull0(){const r=await rest('GET','?select=data,updated_at&user_id=eq.'+A.uid);if(!r.length){if(!localStorage.getItem('bloom_first')&&Object.keys(D.days).length&&!confirm('Upload the data on this device to your new account? Choose Cancel if it belongs to someone else.')){localStorage.setItem('bloom_legacy_backup',JSON.stringify(D));D=fresh();_save()}localStorage.setItem('bloom_first','1');return push()}
 if(localStorage.getItem('bloom_dirty'))return push();if(r[0].updated_at>(localStorage.getItem('bloom_sync')||'')){apply(r[0].data);localStorage.setItem('bloom_sync',r[0].updated_at)}}
B.in=async up=>{try{const e=q('#ae').value.trim(),p=q('#ap').value;if(up){const j=await au('signup',{email:e,password:p});if(!setA(j))return alert('Account created. Please confirm your email, then sign in.')}else setA(await au('token?grant_type=password',{email:e,password:p}));await pull();render()}catch(x){alert(x.message)}};
B.out=async()=>{if(!(await push())&&!confirm('Your latest changes could not be synced. Sign out anyway? (Export a backup first.)'))return;['bloomdaily_v1','bloomdaily_health_v1','bloomdaily_comfort_v1',AK,'bloom_sync','bloom_dirty','bloom_first','bm_sp','bm_pl'].forEach(k=>localStorage.removeItem(k));await Promise.all([kvs('data',null),kvs('health',null),kvs('comfort',null)]);location.reload()};
const acct=()=>`<div class="card"><h3>Your account</h3>${!CLOUD?'<small>Cloud sync is off, so your data stays on this device only. To turn on private accounts, add your Supabase URL and anon key in index.html (BLOOM_CFG) and run supabase_setup.sql.</small>':A?`<p>Signed in as <b>${esc(A.email||'')}</b><br><small>${esc(sync||'Your data syncs privately to your account.')}</small></p><div class="row"><button onclick="BP.sync()">Sync now</button><button onclick="BP.out()">Sign out</button></div>`:'<small>Sign in to keep your data private and use it on any device. Each account only ever sees its own data.</small><div class="row"><input id="ae" type="email" placeholder="Email" autocomplete="email"><input id="ap" type="password" placeholder="Password (8+ characters)" autocomplete="current-password"></div><div class="row"><button class="pr" onclick="BP.in(false)">Sign in</button><button onclick="BP.in(true)">Create account</button></div>'}</div>`;
B.sync=async()=>{await push();render()};
const _s=V.set;V.set=()=>_s()+acct();

/* ================= VILLAGE ================= */
const VG=()=>D.vg||(D.vg={since:today(),aw:{},coins:0,bp:0,kc:{},deco:[],seen:{}});
const LV=[0,200,600,1400,3000],LVN=['Small Village','Growing Village','Beautiful Town','Developed Town','Bloom City'],lvl=b=>LV.reduce((a,x,i)=>b>=x?i:a,0);
const KR=[['yoga',/yoga|meditat/i],['music',/music|sing|guitar|piano|veena|violin|instrument|raga/i],['care',/skin|hair|self[- ]?care|face|bath/i],['move',/exercise|workout|walk|run|gym|stretch|fit|swim|cycl|dance/i],['money',/money|saving|save|budget|financ|invest/i],['study',/study|learn|sql|read|course|class|homework|intern|career|code/i]];
const kind=t=>t.k||(KR.find(r=>r[1].test(t.t||''))||['habit'])[0];
const ctx=()=>{const v=VG();return{v,L:lvl(v.bp),k:v.kc,n:Object.values(v.kc).reduce((a,b)=>a+b,0)}};
const bl=(w,h,bc,rc,ic)=>`<rect x="${-w/2}" y="${20-h}" width="${w}" height="${h}" rx="4" fill="${bc}"/><path d="M${-w/2-4} ${20-h}L0 ${6-h}L${w/2+4} ${20-h}Z" fill="${rc}"/>${ic?`<text y="14" text-anchor="middle" font-size="${Math.min(w,h)*.5}">${ic}</text>`:''}`;
const gd=(a,b,c)=>`<ellipse cy="10" rx="34" ry="16" fill="#cfe8c8"/><ellipse cy="8" rx="20" ry="8" fill="${a}"/><text y="10" text-anchor="middle" font-size="20">${b}</text><text x="-26" y="16" font-size="12">${c[0]}</text><text x="22" y="16" font-size="12">${c[1]}</text>`;
const HX=[170,250,390,470,170,250,390,470],HY=[178,178,178,178,248,248,248,248];
const BL=[...HX.map((x,i)=>({id:'h'+i,n:'Cottage '+(i+1),hint:'Every 6 completed activities',x,y:HY[i],ok:c=>c.n>=1+i*6,dr:()=>bl(26,20,'#fdeadb',i%2?'#b8a5d0':'#d98aa6','')+'<rect x="-3" y="8" width="6" height="12" fill="#a58bd1"/>'})),
{id:'yoga',kd:'yoga',n:'Yoga Garden',hint:'Complete a yoga or meditation activity',x:110,y:100,ok:c=>c.k.yoga>=1,dr:()=>gd('#f6d5e2','🧘‍♀️','🌸🪷')},
{id:'lib',kd:'study',n:'Learning Library',hint:'Complete a study activity',x:230,y:100,ok:c=>c.k.study>=1,dr:()=>bl(44,30,'#e8def7','#a58bd1','📚')},
{id:'mus',kd:'music',n:'Music Studio',hint:'Complete a music activity',x:410,y:100,ok:c=>c.k.music>=1,dr:()=>bl(46,32,'#fde3ee','#a58bd1','🎶')},
{id:'sch',kd:'study',n:'School',hint:'8 study activities',x:530,y:100,ok:c=>c.k.study>=8,dr:()=>bl(54,32,'#fff1d6','#e48d8d','🏫')},
{id:'flo',kd:'care',n:'Flower Garden',hint:'Complete a skincare / self-care activity',x:110,y:300,ok:c=>c.k.care>=1,dr:()=>gd('#fbd9e6','🌷','🌸🌼')},
{id:'prk',kd:'move',n:'Park',hint:'Complete an exercise activity',x:230,y:300,ok:c=>c.k.move>=1,dr:()=>gd('#bfe3b8','🌳','🌳⛲')},
{id:'bnk',kd:'money',n:'Bank',hint:'Complete a money goal or save a transaction',x:410,y:300,ok:c=>c.k.money>=1,dr:()=>bl(46,30,'#f3ecf7','#c9a15a','🏦')},
{id:'shp',n:'Little Shop',hint:'Reach Growing Village',x:530,y:300,ok:c=>c.L>=1,dr:()=>bl(40,26,'#e6f3e4','#e6a77a','🛍️')},
{id:'caf',n:'Café',hint:'Reach Beautiful Town',x:60,y:178,ok:c=>c.L>=2,dr:()=>bl(34,24,'#fff1d6','#d98aa6','☕')},
{id:'hal',n:'Town Hall',hint:'Reach Developed Town',x:320,y:78,ok:c=>c.L>=3,dr:()=>bl(50,36,'#f3e9f7','#9c5370','🏛️')},
{id:'home',n:'My Home',hint:'Yours from day one',x:60,y:248,ok:()=>true,dr:()=>bl(34,26,'#fdeadb','#d98aa6','🏠')},
{id:'lake',n:'Lake',hint:'Reach Growing Village',x:90,y:372,ok:c=>c.L>=1,dr:()=>'<ellipse cy="8" rx="46" ry="18" fill="#bfe0f0"/><ellipse cy="6" rx="32" ry="11" fill="#d6edf8"/><text x="-8" y="10" font-size="14">🦆</text>'},
{id:'farm',kd:'habit',n:'Farm',hint:'Complete 5 daily habits',x:535,y:372,ok:c=>c.k.habit>=5,dr:()=>'<ellipse cy="10" rx="40" ry="16" fill="#e9d8a8"/><text x="-26" y="12" font-size="14">🌾🌻</text><text x="8" y="12" font-size="14">🥕🍅</text>'},
{id:'bak',n:'Bakery',hint:'Complete 15 activities in total',x:400,y:368,ok:c=>c.n>=15,dr:()=>bl(36,26,'#fff1d6','#e6a77a','🥐')},
{id:'sal',kd:'care',n:'Beauty Salon',hint:'Complete 5 self-care activities',x:215,y:368,ok:c=>c.k.care>=5,dr:()=>bl(36,26,'#fde3ee','#c78bb5','💅')},
{id:'twr',n:'Bloom Tower',hint:'Reach Bloom City',x:590,y:178,ok:c=>c.L>=4,dr:()=>bl(30,52,'#e8def7','#d98aa6','🌸')}];
const DC=[{id:'lamp',n:'Lamp posts',p:30,s:'🏮',at:[[180,196],[285,196],[355,196]]},{id:'bench',n:'Garden bench',p:40,s:'🪑',at:[[300,230]]},{id:'fount',n:'Fountain',p:80,s:'⛲',at:[[320,212]]},{id:'pond',n:'Lotus pond',p:100,s:'🪷',at:[[590,330]]},{id:'arch',n:'Rose arch',p:120,s:'🌹',at:[[320,132]]}];
const ROADS=['M120 210H520','M0 210H640M320 110V400','M40 330H600','M170 100V400M470 100V400','M60 70H580'];
const TP=[[40,60],[80,150],[600,60],[560,150],[20,250],[620,250],[40,370],[600,370],[170,60],[470,60],[290,150],[350,150],[290,270],[350,270],[170,360],[470,360],[300,380],[345,380],[70,270],[570,250]];
const FP=Array.from({length:24},(_,i)=>{let x=(i*97+30)%580+30,y=(i*53+40)%320+50;if(Math.abs(y-210)<14)y+=24;if(Math.abs(x-320)<14)x+=22;return[x,y]});
const TH=[5,15,30],blv=(b,c)=>b.kd?1+TH.filter(t=>c.k[b.kd]>=t).length:1;
const built=()=>{const c=ctx();return BL.filter(b=>b.ok(c)).map(b=>b.id)};
function vSync(){const v=VG(),t0=today(),b0=built(),L0=lvl(v.bp);let ch=0,wkn=0;
 const give=(k,bp,co,kd)=>{if(v.aw[k])return;v.aw[k]=1;v.bp+=bp;v.coins+=co;if(kd)v.kc[kd]=(v.kc[kd]||0)+1;ch++;if(k[0]=='w')wkn++};
 const rt=D.routines.flatMap(r=>r.tasks),wk={};
 Object.keys(D.days).filter(d=>d>=v.since&&d<=t0).sort().forEach(d=>{const x=D.days[d];let all=x.tasks.length>0,any=false;x.tasks.forEach(t=>{if(t.s=='c'){any=true;give(d+':'+t.id,10,5,kind({t:t.t,k:(rt.find(z=>z.id==t.id)||{}).k}))}else all=false});if(all)give('all:'+d,20,10);if(any){const m=mon(d);wk[m]=(wk[m]||0)+1}});
 Object.keys(D.scd||{}).filter(d=>d>=v.since&&d<=t0).forEach(d=>D.scd[d].forEach(h=>give('sc:'+d+':'+h,5,3,'care')));
 TX().filter(x=>x.st=='done'&&x.type=='sv'&&x.d>=v.since&&x.d<=t0).forEach(x=>give('tx:'+x.id,10,5,'money'));
 Object.keys(wk).forEach(m=>{if(wk[m]>=4)give('wk:'+m,50,40)});
 if(!ch)return null;const b1=built();return{nb:b1.filter(i=>!b0.includes(i)),up:lvl(v.bp)>L0,wk:wkn}}
function vNote(r){if(!r)return;const nb=r.nb.map(i=>BL.find(b=>b.id==i));say(r.up?`Your consistency helped your village grow! 🌸 Welcome to ${LVN[lvl(VG().bp)]}`:nb.length?(nb[0].id[0]=='h'&&nb[0].id.length==2?'Your hard work just built a new house! 🏡':`Look how beautiful your village is becoming! ${nb[0].n} unlocked ✨`):r.wk?'Weekly reward: +40 coins 🌟':'Village progress +10 🌱')}
function scene(){const c=ctx(),v=c.v,sn=v.seen,nw=k=>{const f=!sn[k];sn[k]=1;return f?' class="vnew"':''},ob=(k,x,y,i)=>`<g transform="translate(${x} ${y})"><g${nw(k)}>${i}</g></g>`;
 let o=`<svg class="vsc" viewBox="0 0 640 400" role="img" aria-label="Your village, ${LVN[c.L]}"><rect width="640" height="400" fill="#eaf5e1"/><ellipse cx="120" cy="30" rx="260" ry="60" fill="#f2f9ea"/><ellipse cx="560" cy="400" rx="300" ry="70" fill="#dff0d4"/><g class="vcl" fill="#fff" opacity=".8"><ellipse cx="90" cy="26" rx="34" ry="9"/><ellipse cx="116" cy="20" rx="22" ry="8"/></g>`;
 ROADS.slice(0,c.L+1).forEach((d,i)=>o+=`<path${nw('r'+i)} d="${d}" fill="none" stroke="#f1e5dd" stroke-width="14" stroke-linecap="round"/>`);
 for(let i=0;i<Math.min(20,Math.floor(c.n/4));i++)o+=ob('t'+i,...TP[i],`<rect x="-2" y="2" width="4" height="9" fill="#8a5a3b"/><circle cy="-4" r="${9+i%3}" fill="${['#6cc46a','#8fd98a','#4fa855'][i%3]}"/>`);
 for(let i=0;i<Math.min(24,Math.floor(c.n/3));i++)o+=ob('f'+i,...FP[i],`<circle r="3" fill="${['#ff8fb1','#c9a7f2','#ffd1a8','#fff'][i%4]}"/><circle r="1.2" fill="#ffd54f"/>`);
 BL.forEach(b=>{if(b.ok(c)){const lv=blv(b,c);o+=`<g transform="translate(${b.x} ${b.y})" onclick="BP.info('${b.id}')" style="cursor:pointer" role="button" tabindex="0" aria-label="${b.n}, level ${lv}"><g${nw(b.id)}><g transform="scale(${1+.07*(lv-1)})">${b.dr()}</g>${lv>1?`<text y="34" text-anchor="middle" font-size="9" fill="#7a4a63">Lv ${lv}</text>`:''}</g></g>`}});
 DC.forEach(d=>{if(v.deco.includes(d.id))d.at.forEach((p,i)=>o+=ob(d.id+i,p[0],p[1],`<text text-anchor="middle" font-size="${d.id=='fount'?26:15}">${d.s}</text>`))});
 return o+'</svg>'}
let sel=null;B.info=id=>{sel=id;render()};
const BM={yoga:'The garden grows each time you breathe and stretch. 🌸',lib:'Quiet shelves fill up with everything you learn. 📚',mus:'Every practice session adds another melody. 🎶',flo:'Your self-care keeps these flowers blooming. 🌷',prk:'Movement keeps the park lively. 🌳',bnk:'Money goals keep the bank growing. 🏦',sch:'Steady study turns this into a real school. 🏫',sal:'Self-care days keep the salon glowing. 💅',farm:'Daily habits keep the farm producing. 🌾',home:'Home is where you rest, and you are building it with care. 🏠'};
const panel=c=>{const b=BL.find(z=>z.id==sel);if(!b||!b.ok(c))return'';const lv=blv(b,c),cnt=b.kd?c.k[b.kd]||0:0,nx=b.kd?TH.find(t=>cnt<t):null;return `<div class="card"><h3>${b.n} · Level ${lv}${lv>3?' (max)':''}</h3><p>${BM[b.id]||'A lovely part of your village.'}</p>${b.kd?(nx?`<small>${cnt} / ${nx} ${b.kd} activities to reach the next level</small>${pb(cnt/nx*100)}`:'<small>Fully upgraded. Beautiful work!</small>'):'<small>This place grows as your whole village does.</small>'}</div>`};
V.vlg=()=>{const c=ctx(),v=c.v,nx=LV[c.L+1],pc=nx?(v.bp-LV[c.L])/(nx-LV[c.L])*100:100,sc=scene();
 return `<div class="card hero"><div><small>Level ${c.L+1} of 5</small><h2>${LVN[c.L]}</h2><p>${nx?`${nx-v.bp} points to ${LVN[c.L+1]}`:'Your Bloom City is complete. Keep decorating 🌸'}</p>${pb(pc)}</div><div class="tile"><small>Bloom Coins</small><b>🪙 ${v.coins}</b></div></div>
<div class="card">${sc}</div>${panel(c)}<div class="card"><p><small>Every completed activity adds a little to your village. Missed days never take anything away.</small></p></div>
<div class="card"><h3>Buildings</h3><small>Tap any building in the village to see its level.</small>${BL.filter(b=>b.id.length>2||b.id=='h0').map(b=>{const u=b.ok(c);return `<div class="row ${u?'':'vlock'}">${u?'✅':'🔒'} <b>${b.n}</b> <small>${u?'built':b.hint}</small></div>`}).join('')}<small>Cottages: one more appears for every 6 activities (${BL.filter(b=>b.id[0]=='h'&&b.id.length==2&&b.ok(c)).length} of 8 built).</small></div>
<div class="card"><h3>Decorations</h3><small>Spend coins to decorate. Weekly reward: complete something on 4+ days in a week for +40 coins.</small>${DC.map(d=>`<div class="row">${d.s} <b>${d.n}</b> ${v.deco.includes(d.id)?'<small>placed</small>':`<button ${v.coins<d.p?'disabled':''} onclick="BP.buy('${d.id}')">🪙 ${d.p}</button>`}</div>`).join('')}</div>`};
B.buy=id=>{const v=VG(),d=DC.find(z=>z.id==id);if(!d||v.deco.includes(id)||v.coins<d.p)return;v.coins-=d.p;v.deco.push(id);save();say(`${d.n} added to your village 🌸`);render()};
const TL_=TL,GR_=GR;TL_.tx='Transactions';TL_.vlg='Village';ICO.Village='<path d="M3 21V11l5-4 5 4v10M13 21v-7h8v7M2 21h20"/>';
GR_.find(g=>g[0]=='Money')[2].push('tx');GR_.splice(6,0,['Village','vlg',['vlg']]);

/* ================= wiring ================= */
const _save=save;save=function(){_save();const r=vSync();if(r){_save();vNote(r)}pushSoon()};
window.BPtest={addTx,stmt,sms,pd,vSync,kind,built,ctx,txCheck,push,pull};
setTimeout(()=>{try{const r=vSync();r&&(_save(),0);if(A)pull().then(()=>render());render();txCheck()}catch(e){console.error(e)}},900);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)txCheck()});
})();
