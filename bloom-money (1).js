/* BloomDaily Money Tracker: statement import (PDF/CSV/XLSX/SMS), ledger, categories, charts, Supabase sync. */
(()=>{
const B=window.BP,q=s=>document.querySelector(s),say=m=>{try{ccToast(m)}catch(e){}};
const CATS=['Food & Dining','Groceries','Shopping','Transportation','Education','Healthcare','Bills & Utilities','Entertainment','Travel','Housing','Personal Care','Transfers','Income','Other'];
const LEG={Travelling:'Travel',Fees:'Education',Medicine:'Healthcare','Current Bill':'Bills & Utilities',Food:'Food & Dining',Transport:'Transportation',Clothes:'Shopping',Grocery:'Groceries',Stationery:'Shopping',Others:'Other'};
const allCats=()=>[...CATS,...(D.txc||[])],MN=()=>D.mon||(D.mon={learn:{},per:[],open:null,sp:'',pl:'',seq:0});
const fm=n=>'₹'+Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:n%1?2:0,maximumFractionDigits:2}),P2=n=>String(n).padStart(2,'0'),now=()=>new Date().toISOString(),R2=n=>Math.round(n*100)/100;

/* ===================== PARSING ===================== */
const MON={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12};
const DATE_SRC='\\d{4}[-/.]\\d{1,2}[-/.]\\d{1,2}|\\d{1,2}[-/.]\\d{1,2}[-/.]\\d{2,4}|\\d{1,2}(?:st|nd|rd|th)?[\\s\\-/.,]*[A-Za-z]{3}[a-z]*\\.?[\\s\\-/.,]*\\d{2,4}|[A-Za-z]{3}[a-z]*\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}';
const okd=(y,m,d)=>y>=1990&&y<=2100&&m>=1&&m<=12&&d>=1&&d<=31;
function pdate(s){if(s==null)return null;s=String(s).trim();let m,y,mo,d;
 if(m=s.match(/(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/)){y=+m[1];mo=+m[2];d=+m[3]}
 else if(m=s.match(/(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/)){d=+m[1];mo=+m[2];y=+m[3];if(y<100)y+=2000;if(mo>12&&d<=12)[d,mo]=[mo,d]}
 else if(m=s.match(/(\d{1,2})(?:st|nd|rd|th)?[\s\-\/.,]*([A-Za-z]{3})[a-z]*\.?[\s\-\/.,]*(\d{2,4})/)){mo=MON[m[2].toLowerCase()];d=+m[1];y=+m[3];if(y<100)y+=2000}
 else if(m=s.match(/([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/)){mo=MON[m[1].toLowerCase()];d=+m[2];y=+m[3]}
 else return null;return mo&&okd(y,mo,d)?y+'-'+P2(mo)+'-'+P2(d):null}
function ptime(s){const m=String(s||'').match(/\b(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp]\.?[Mm])?/);if(!m)return'';let h=+m[1];if(m[3]){const pm=/p/i.test(m[3]);if(pm&&h<12)h+=12;if(!pm&&h==12)h=0}return h<24&&+m[2]<60?P2(h)+':'+m[2]:''}
function pnum(s){if(s==null||s==='')return null;if(typeof s=='number')return{v:Math.abs(s),neg:s<0};let t=String(s).trim();if(!t)return null;let dir=null;const m=t.match(/\s*\(?\b(cr|dr)\b\.?\)?$/i);if(m){dir=/cr/i.test(m[1])?'in':'out';t=t.slice(0,m.index)}
 const neg=/^\(.*\)$/.test(t)||/^[-−]/.test(t)||/-$/.test(t),plus=/^\+/.test(t);t=t.replace(/(?:₹|rs\.?|inr)/ig,'').replace(/[,\s()\-−+]/g,'');if(!/^\d+(\.\d+)?$/.test(t))return null;return{v:+t,neg,plus,dir}}
const UPI=s=>{const m=String(s||'').match(/[\w.\-]{2,}@[a-z][a-z0-9]{1,}/i);return m?m[0].toLowerCase():''};
const RRN=s=>{const m=String(s||'').match(/(?<!\d)\d{12}(?!\d)/);return m?m[0]:''};
const OUT_RE=/\b(paid to|sent to|payment to|transfer(?:red)? to|debited|debit(?!\s*card)|withdrawn|withdrawal|purchase|spent|recharge of|recharge|bill payment of|bill payment|paid)\b/i,IN_RE=/\b(received from|credited|credit(?!\s*card)|deposit(?:ed)?|refund(?:ed)?|cashback|received|transfer(?:red)? from|salary)\b/i;
function dirOf(t){const sl=/\/(dr|cr)\//i.exec(t);if(sl)return/dr/i.test(sl[1])?'out':'in';const a=t.search(OUT_RE),b=t.search(IN_RE);if(a<0&&b<0)return null;if(b<0)return'out';if(a<0)return'in';return a<b?'out':'in'}

/* ---- table (CSV / XLSX) ---- */
function colMap(h){const m={},t=h.map(x=>String(x==null?'':x).toLowerCase().trim()),set=(k,i)=>{if(m[k]==null)m[k]=i};
 t.forEach((x,i)=>{if(!x||/value\s*d(ate|t)/.test(x))return;
  if(/(upi|vpa)/.test(x)&&/id|vpa|address/.test(x))set('upi',i);
  else if(/balance|\bbal\b|closing/.test(x))set('bal',i);
  else if(/(debit\s*\/\s*credit|credit\s*\/\s*debit|dr\s*\/\s*cr|cr\s*\/\s*dr|^type$|txn type|transaction type|^dr\/cr)/.test(x))set('type',i);
  else if(/debit|withdraw|^dr\b|paid out|money out|amount out|spent/.test(x))set('debit',i);
  else if(/credit|deposit|^cr\b|paid in|money in|amount in|received/.test(x))set('credit',i);
  else if(/amount|^amt|txn amount/.test(x))set('amount',i);
  else if(/ref|chq|cheque|utr|rrn|txn id|transaction id|^id$/.test(x))set('ref',i);
  else if(/^time$|txn time|transaction time/.test(x))set('time',i);
  else if(/date|timestamp/.test(x))set('date',i);
  else if(/desc|narrat|particular|detail|remark|merchant|payee|beneficiary|to\/from|^to$|^name$|activit|title|^item|product/.test(x))set('desc',i);
  else if(/status/.test(x))set('status',i)});return m}
function infer(rows){const Rw=rows.slice(0,60).filter(r=>r.length>2);if(!Rw.length)return null;const nc=Math.max(...Rw.map(r=>r.length)),ix=[...Array(nc).keys()],col=i=>Rw.map(r=>r[i]);
 const dr=ix.map(i=>col(i).filter(v=>pdate(v)).length/Rw.length),di=dr.indexOf(Math.max(...dr));if(dr[di]<.5)return null;
 const isN=v=>{const p=pnum(v);return p&&p.v<1e9&&!pdate(v)},nr=ix.map(i=>i!=di?col(i).filter(isN).length/Rw.length:0),nums=ix.filter(i=>nr[i]>=.4);
 let si=-1,best=0;ix.forEach(i=>{if(i!=di&&!nums.includes(i)){const l=col(i).reduce((a,v)=>a+String(v||'').length,0);if(l>best){best=l;si=i}}});
 const m={date:di,desc:si};if(nums.length>=3){m.debit=nums[nums.length-3];m.credit=nums[nums.length-2];m.bal=nums[nums.length-1]}else if(nums.length==2){m.amount=nums[0];m.bal=nums[1]}else if(nums.length==1)m.amount=nums[0];else return null;return m}
function fromTable(rows,mp){let hi=-1,m=mp&&mp.cols,inferred=false;
 if(mp&&mp.hdr!=null)hi=mp.hdr;else for(let i=0;i<Math.min(rows.length,80);i++){const c=colMap(rows[i]);if((c.date!=null||c.time!=null)&&(c.debit!=null||c.credit!=null||c.amount!=null)){hi=i;break}}
 if(!m){if(hi>=0)m=colMap(rows[hi]);else{m=infer(rows);inferred=true}}
 if(m&&m.date==null&&m.time!=null){m.date=m.time;m.time=null}
 if(!m||m.date==null||(m.debit==null&&m.credit==null&&m.amount==null))return{rows:[],fail:'cols',table:rows,hi,cols:m};
 const out=[];let skipped=0,failed=0,last=null;
 for(let i=hi+1;i<rows.length;i++){const r=rows[i],g=k=>m[k]==null?'':r[m[k]],dc=g('date'),d=pdate(dc),desc=String(g('desc')||'').replace(/\s+/g,' ').trim();
  const o=pnum(g('debit')),n=pnum(g('credit')),a=pnum(g('amount'));
  if(!d){if(last&&desc&&!o&&!n&&!a)last.desc+=' '+desc;continue}
  if(/fail|declin|cancel/i.test(String(g('status')))){failed++;continue}
  if(/opening balance|brought forward|b\/f|closing balance|carried forward/i.test(desc)&&!(o&&o.v)&&!(n&&n.v)){skipped++;continue}
  let ov=o&&o.v>0?o.v:0,iv=n&&n.v>0?n.v:0,amt=0,dir=null;
  if(!ov&&!iv&&a&&a.v>0){amt=a.v;const ty=String(g('type')||'').toLowerCase();dir=a.dir||(a.neg?'out':a.plus?'in':null);
   if(!dir&&ty)dir=/\b(cr|credit|received|deposit|in)\b/.test(ty)?'in':/\b(dr|debit|paid|sent|withdraw|out)\b/.test(ty)?'out':null;
   if(!dir)dir=dirOf(desc);if(dir=='out'){ov=amt;amt=0}else if(dir=='in'){iv=amt;amt=0}}
  else if(!ov&&!iv){skipped++;continue}
  let bal=null;const b=pnum(g('bal'));if(b)bal=b.neg||b.dir=='out'?-b.v:b.v;
  const tx={d,tm:ptime(g('time'))||(typeof dc=='string'?ptime(dc):''),desc:desc||'Transaction',out:ov,in:iv,amt,dir:ov?'out':iv?'in':null,bal,ref:RRN(desc)||String(g('ref')||'').trim(),upi:UPI(g('upi'))||UPI(desc),seq:i};
  out.push(tx);last=tx}
 return{rows:out,skipped,failed,inferred,hi,cols:m,table:rows}}
/* ---- text blocks (PDF / SMS) ---- */
const AMTC=/(?:₹|\b(?:rs|inr)\b\.?)\s*-?[\d,]+(?:\.\d{1,2})?(?:\s*(?:cr|dr)\b)?/gi,AMTP=/-?\b\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?(?:\s*(?:cr|dr)\b)?|-?\b\d+\.\d{2}(?:\s*(?:cr|dr)\b)?/gi;
const NOISE=/^(page\s*\d|statement of|account\s*(no|number|statement)|generated|this is a computer|disclaimer|registered|customer|ifsc|branch|date\b.*(narration|particulars|description|details)|(txn|transaction|value)\s*date)/i;
function parseBlock(raw,o={}){let t=raw.replace(/\s+/g,' ').trim();if(/\b(failed|declined|cancell?ed)\b/i.test(t))return{skip:'failed'};
 let d=null,dms=[...t.matchAll(new RegExp(DATE_SRC,'g'))];for(const x of dms){d=pdate(x[0]);if(d)break}
 const tm=ptime(t);let dg=false;if(!d&&o.sms){d=today();dg=true}if(!d)return null;
 const ref=((t.match(/(?:upi\s*(?:ref|txn|transaction)?\s*(?:no|id)?|transaction\s*id|txn\s*id|utr(?:\s*no)?|rrn|ref(?:erence)?\s*(?:no|number|id)?)\s*[.:#\-]*\s*([A-Za-z0-9]{6,})/i)||[])[1])||RRN(t)||'',upi=UPI(t);
 let bal=null,bm=t.match(/(?:avl\.?\s*|available\s*|closing\s*|running\s*)?\bbal(?:ance)?\.?\s*(?:is|:|-)?\s*(?:₹|rs\.?|inr)?\s*(-?[\d,]+(?:\.\d{1,2})?)\s*(cr|dr)?/i);
 if(bm){bal=+bm[1].replace(/,/g,'');if(/dr/i.test(bm[2]||''))bal=-bal}
 let s=t;dms.forEach(x=>s=s.replace(x[0],' '));s=s.replace(/\b\d{1,2}:\d{2}(?::\d{2})?\s*[AaPp]?\.?[Mm]?\b/g,' ').replace(/[\w.\-]{2,}@[a-z][a-z0-9]+/gi,' ').replace(/\d{9,}/g,' ');
 if(bm)s=s.replace(bm[0],' ');
 let toks=[...s.matchAll(AMTC)].map(x=>x[0]);const cur=toks.length>0;if(!cur)toks=[...s.matchAll(AMTP)].map(x=>x[0]);
 let nums=toks.map(pnum).filter(Boolean);if(!nums.length)return null;
 if(bal==null&&o.hasBal&&nums.length>=2){const b=nums.pop();bal=b.neg||b.dir=='out'?-b.v:b.v}
 let chk=false,a;const nz=nums.filter(n=>n.v>0);if(nz.length>1){if(o.hasBal&&nz.length==2&&nums.length==2){a=nz[0];chk=true}else{a=nz[0];chk=nz.some(x=>x.v!=nz[0].v)}}else a=nz[0]||nums[0];
 if(!a||!(a.v>0))return null;
 let dir=a.dir||(a.neg?'out':null)||dirOf(t);
 let desc,m=t.match(/(paid to|sent to|received from|payment to|transfer(?:red)? (?:to|from))\s+(.+?)(?=\s+(?:upi|transaction|txn|paid by|utr|ref|debited|credited|bank|₹|rs\.?|inr|on)\b|$)/i);
 if(m)desc=m[1].replace(/^./,c=>c.toUpperCase())+' '+m[2];
 else if(o.sms&&(m=t.match(/(?:VPA|UPI[- ]?ID)\s+([\w.\-]+@\w+)(?:\s*\(([^)]+)\))?/i)))desc=(m[2]||m[1]);
 else if(o.sms&&(m=t.match(/\b(?:to|at|towards|info[:\-]?)\s+([A-Za-z0-9@._&' \-]{3,40}?)(?=\s+(?:on|ref|upi|avl|bal|via|using)\b|[.,]|$)/i)||(dir=='in'&&t.match(/\bfrom\s+([A-Za-z0-9@._&' \-]{3,40}?)(?=\s+(?:on|ref|upi|avl|bal|via|using)\b|[.,]|$)/i))))desc=m[1];
 else{let z=t;dms.forEach(x=>z=z.replace(x[0],' '));z=z.replace(/\b\d{1,2}:\d{2}(?::\d{2})?\s*[AaPp]?\.?[Mm]?\b/g,' ');if(bm)z=z.replace(bm[0],' ');desc=z.replace(AMTC,' ').replace(AMTP,' ').replace(/[|]+/g,' ').replace(/\s+/g,' ').trim()}
 desc=(desc||'Transaction').slice(0,140).trim();
 const tx={d,tm,desc,out:0,in:0,amt:a.v,dir,bal,ref,upi,chk,dg,raw:t};if(dir=='out'){tx.out=a.v;tx.amt=0}else if(dir=='in'){tx.in=a.v;tx.amt=0}return tx}
function fromLines(lines,o={}){const st=new RegExp('^[\\s|]*(?:'+DATE_SRC+')'),bl=[];let cur=null,skipped=0,failed=0;
 const txt=lines.join('\n');o.hasBal=o.hasBal??(/\bbalance\b/i.test(txt)&&/(withdraw|debit|deposit|credit|narration|particulars)/i.test(txt));
 for(const L of lines){const l=L.trim();if(!l)continue;if(/^(opening|closing)\s*balance|^total\b|^statement summary/i.test(l)){cur=null;continue}
  if(st.test(l)&&pdate(l.match(st)[0])){cur={t:l,n:0};bl.push(cur)}else if(cur&&!NOISE.test(l)&&cur.n<8){cur.t+=' '+(cur.n>=3&&/^\d[\d,]*(?:\.\d{1,2})?$/.test(l)&&!/₹|\b(?:rs|inr)\b/i.test(cur.t)?'₹'+l:l);cur.n++}}
 const out=[];bl.forEach((b,i)=>{const r=parseBlock(b.t,o);if(!r){skipped++;return}if(r.skip){failed++;return}r.seq=i;out.push(r)});
 const pm=txt.match(new RegExp('(?:period|from)\\s*[:\\-]?\\s*('+DATE_SRC+')\\s*(?:to|-|–|till)\\s*('+DATE_SRC+')','i'));
 return{rows:out,skipped,failed,period:pm?[pdate(pm[1]),pdate(pm[2])]:null}}
function fromSms(text){const AM=/(?:₹|\b(?:rs|inr)\b\.?)\s*[\d,]/i;let ch=text.split(/\n\s*\n+/).map(x=>x.trim()).filter(Boolean);
 if(ch.length==1){const ls=text.split('\n').filter(l=>AM.test(l));if(ls.length>1)ch=ls}
 const out=[];let skipped=0,failed=0;ch.forEach((c,i)=>{if(!AM.test(c)||!dirOf(c)){skipped++;return}const r=parseBlock(c,{sms:true});if(!r){skipped++;return}if(r.skip){failed++;return}r.seq=i;out.push(r)});return{rows:out,skipped,failed}}
/* ---- ordering, direction from balance chain ---- */
function chrono(rows){const n=rows.length;if(n<2)return rows;const a=r=>r.out+r.in+(r.amt||0);let asc=0,desc=0;
 for(let i=1;i<n;i++){const p=rows[i-1],c=rows[i];if(p.bal!=null&&c.bal!=null){const df=Math.abs(c.bal-p.bal);if(Math.abs(df-a(c))<.011)asc++;if(Math.abs(df-a(p))<.011)desc++}}
 const rev=(asc||desc)?desc>asc:rows[0].d>rows[n-1].d;return rev?rows.slice().reverse():rows}
function resolveDirs(rows){for(let i=0;i<rows.length;i++){const r=rows[i];if(r.dir||!r.amt)continue;const p=rows[i-1];
  if(p&&p.bal!=null&&r.bal!=null){const df=R2(r.bal-p.bal);if(Math.abs(df-r.amt)<.011){r.dir='in';r.in=r.amt;r.amt=0}else if(Math.abs(df+r.amt)<.011){r.dir='out';r.out=r.amt;r.amt=0}}}
 return rows}
/* ---- XLSX (no libraries: zip + DecompressionStream) ---- */
async function inflate(u8){const ds=new DecompressionStream('deflate-raw'),w=ds.writable.getWriter();w.write(u8);w.close();return new Uint8Array(await new Response(ds.readable).arrayBuffer())}
async function unzip(buf){const u=new Uint8Array(buf),dv=new DataView(buf);let e=u.length-22;while(e>=0&&dv.getUint32(e,true)!=0x06054b50)e--;if(e<0)throw new Error('not a zip');const n=dv.getUint16(e+10,true);let p=dv.getUint32(e+16,true);const F={};
 for(let i=0;i<n;i++){const meth=dv.getUint16(p+10,true),csz=dv.getUint32(p+20,true),nl=dv.getUint16(p+28,true),el=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),off=dv.getUint32(p+42,true),name=new TextDecoder().decode(u.subarray(p+46,p+46+nl));p+=46+nl+el+cl;
  const ds=off+30+dv.getUint16(off+26,true)+dv.getUint16(off+28,true),raw=u.subarray(ds,ds+csz);F[name]=async()=>new TextDecoder().decode(meth==0?raw:await inflate(raw))}return F}
async function readXlsx(buf){const F=await unzip(buf),P=x=>new DOMParser().parseFromString(x,'text/xml'),ss=[];
 if(F['xl/sharedStrings.xml'])[...P(await F['xl/sharedStrings.xml']()).getElementsByTagName('si')].forEach(si=>ss.push([...si.getElementsByTagName('t')].map(t=>t.textContent).join('')));
 const dateXf=new Set();if(F['xl/styles.xml']){const sx=P(await F['xl/styles.xml']()),cu={};[...sx.getElementsByTagName('numFmt')].forEach(n=>cu[n.getAttribute('numFmtId')]=n.getAttribute('formatCode'));
  const cx=sx.getElementsByTagName('cellXfs')[0];if(cx)[...cx.children].forEach((x,i)=>{const id=+x.getAttribute('numFmtId'),c=cu[id];if((id>=14&&id<=22)||(id>=45&&id<=47)||(c&&/[dy]/i.test(c.replace(/"[^"]*"/g,''))&&!/0|#/.test(c)))dateXf.add(String(i))})}
 let best=[];for(const nm of Object.keys(F).filter(k=>/^xl\/worksheets\/sheet\d+\.xml$/.test(k))){const rows=[];
  for(const c of P(await F[nm]()).getElementsByTagName('c')){const ref=c.getAttribute('r'),m=ref.match(/^([A-Z]+)(\d+)$/);if(!m)continue;let ci=0;for(const ch of m[1])ci=ci*26+ch.charCodeAt(0)-64;ci--;const ri=+m[2]-1,t=c.getAttribute('t'),v=c.getElementsByTagName('v')[0],is=c.getElementsByTagName('is')[0];let val='';
   if(t=='s'&&v)val=ss[+v.textContent]||'';else if(t=='inlineStr'&&is)val=is.textContent;else if(v){val=v.textContent;if(t!='str'&&t!='b'&&dateXf.has(c.getAttribute('s')||'0')&&!isNaN(+val)){const dt=new Date(Math.round((+val-25569)*864e5));val=dt.toISOString().slice(0,10)+(+val%1?' '+dt.toISOString().slice(11,16):'')}else if(t!='str'&&t!='b'&&!isNaN(+val))val=+val}
   (rows[ri]=rows[ri]||[])[ci]=val}
  const r2=[...rows].map(r=>r||[]);if(r2.length>best.length)best=r2}return best}

/* ---- column-aware PDF reader: find header → column positions → one record per date ---- */
const NUMCOL=/amount|debit|credit|withdraw|deposit|balance|\bdr\b|\bcr\b/i,FOOT=/powered by|^page \d+ of \d+|note: this statement|statement reflects|yes bank|^upi$/i;
const PUREDATE=new RegExp('^\\s*(?:'+DATE_SRC+')\\s*(?:\\d{1,2}:\\d{2}\\s*[AaPp][Mm])?\\s*$');
function groupLines(items){const s=items.slice().sort((a,b)=>b.y-a.y),L=[];let g=null;for(const it of s){if(!g||Math.abs(it.y-g.y)>3){g={y:it.y,items:[]};L.push(g)}g.items.push(it)}L.forEach(l=>l.items.sort((a,b)=>a.x-b.x));return L}
function mergeHdr(its){const o=[];for(const i of its){const l=o[o.length-1];if(l&&i.x-(l.x+l.w)<6){l.s+=' '+i.s;l.w=i.x+i.w-l.x}else o.push({...i})}return o}
function layoutTable(pages){const out=[];let hdr=null,hm=null,nrec=0;
 for(const pg of pages){const L=groupLines(pg.items);
  for(const l of L){const cells=mergeHdr(l.items),c=colMap(cells.map(z=>z.s));if(c.date!=null&&(c.debit!=null||c.credit!=null||c.amount!=null)){hdr=cells;hm=c;l.isHdr=true;break}}
  if(!hdr)continue;
  const colOf=x=>{let b=-1;hdr.forEach((h,i)=>{const tol=NUMCOL.test(h.s)?25:4;if(h.x<=x+tol&&(b<0||h.x>hdr[b].x))b=i});return b};
  const hy=(L.find(l=>l.isHdr)||{y:1e9}).y,dc=hm.date;
  const anchors=pg.items.filter(i=>Math.abs(i.x-hdr[dc].x)<=45&&PUREDATE.test(i.s)&&!(Math.abs(i.y-hy)<3)).sort((a,b)=>b.y-a.y);
  anchors.forEach((a,k)=>{const nx=anchors[k+1]?anchors[k+1].y:-1e9,rec=hdr.map(()=>[]);
   const mine=pg.items.filter(i=>!(Math.abs(i.y-hy)<3)&&!FOOT.test(i.s.trim())&&i.y<=a.y+5&&i.y>nx+5&&i.y>=a.y-80).sort((p,q)=>p.x-q.x);
   const single=mine.length==hdr.length&&Math.max(...mine.map(z=>z.y))-Math.min(...mine.map(z=>z.y))<4;
   mine.forEach((i,ix)=>{const c=single?ix:colOf(i.x);if(c>=0)rec[c].push(i)});
   out.push(rec.map(c=>{const ls=groupLines(c);return ls.map(l=>l.items.map(z=>z.s.trim()).join(' ')).join('\n')}));nrec++});}
 return hdr?{hdr:hdr.map(h=>h.s),rows:out,cols:hm}:null}
/* turn raw cells into a normalised table that fromTable() understands */
function normLayout(lt){const m=lt.cols,H=['Date','Time','Description','Reference','Debit','Credit','Amount','Type','Balance','Status'],T=[H];
 lt.rows.forEach(r=>{const g=k=>m[k]==null?'':(r[m[k]]||''),dl=g('date').split('\n').map(s=>s.trim()).filter(Boolean);
  const date=dl.find(s=>PUREDATE.test(s)&&pdate(s))||dl[0]||'',tm=ptime(dl.join(' '));
  const lines=g('desc').split('\n').map(s=>s.trim()).filter(Boolean);let ref='',note=[],desc=[],inNote=false,seenRef=false;
  for(const s of lines){let q;if(q=s.match(/UPI\s*(?:txn|transaction)\s*id\s*:?\s*([A-Za-z0-9]+)/i)){ref=q[1];seenRef=true;continue}
   if(/^note\s*:/i.test(s)){inNote=true;note.push(s.replace(/^note\s*:\s*/i,''));continue}
   if(inNote){note.push(s);continue}
   if(seenRef&&/^paid (to|by)\b/i.test(s)&&/bank|\b\d{4}\b/i.test(s))continue;
   desc.push(s)}
  const BOIL=/^(paid via|pay via|payviarazorpay|upi ?intent|pay to bharatpe merchant|pay|payment to|payment for \d+|blinkit payment|upiintent|paymentto)/i,nt_=note.join(' ').replace(/\s+/g,' ').trim(),ds=desc.join(' ').replace(/\s+/g,' ').trim()+(nt_&&!BOIL.test(nt_.replace(/\s/g,''))&&!BOIL.test(nt_)?' ('+nt_+')':'');
  const dir=dirOf(ds);
  T.push([date,tm,ds,ref||g('ref').replace(/\s+/g,''),g('debit'),g('credit'),g('amount').replace(/\n/g,' '),m.type!=null?g('type'):(dir=='out'?'DEBIT':dir=='in'?'CREDIT':''),g('bal'),g('status')])});
 return T}
async function pdfPages(doc,onp){const pages=[];for(let p=1;p<=doc.numPages;p++){chk();const pg=await doc.getPage(p);try{const tc=await pg.getTextContent();pages.push({items:tc.items.filter(i=>i.str&&i.str.trim()).map(i=>({s:i.str,x:i.transform[4],y:i.transform[5],w:i.width||0}))})}finally{try{pg.cleanup()}catch(e){}}onp&&onp(p,doc.numPages)}return pages}
const periodOf=lines=>{const pm=lines.join('\n').match(new RegExp('(?:period|from)\\s*[:\\-]?\\s*('+DATE_SRC+')\\s*(?:to|-|–|till)\\s*('+DATE_SRC+')','i'));return pm?[pdate(pm[1]),pdate(pm[2])]:null};
const pagesToLines=pages=>pages.flatMap(pg=>groupLines(pg.items).map(l=>l.items.map(z=>z.s.trim()).join(' ')));
function summaryOf(lines){const t=lines.join(' \n');let o=null,m;
 if(m=t.match(/\bSent\b\s*\bReceived\b[\s\S]{0,90}?(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?)\s*(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?)/i))o={out:+m[1].replace(/,/g,''),in:+m[2].replace(/,/g,'')};
 else if(m=t.match(/total\s*(?:debits?|withdrawals?)\s*:?\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?)[\s\S]{0,60}?total\s*(?:credits?|deposits?)\s*:?\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?)/i))o={out:+m[1].replace(/,/g,''),in:+m[2].replace(/,/g,'')};
 return o}

/* ---- PDF (pdf.js vendored in /vendor) ---- */
/* PDF.js loader. Root cause of "Failed to fetch dynamically imported module": the browser could not get vendor/pdf.min.mjs (file missing from the
   deployed site, a bad/stale cached response, or the service worker answering with index.html). The loader now (1) uses absolute URLs from the page's
   base path, (2) tries the vendored file, (3) re-fetches it with cache:'no-store' and imports it from a blob: URL (immune to MIME types, the service worker
   and stale caches), (4) falls back to the same PDF.js version on jsDelivr, and (5) reports the real HTTP status if all of that fails. */
const PDFJS_V='6.5.438';let _pdfP=null,_pdfTry=0;
const pdfAbs=p=>new URL(p,document.baseURI).href;
const pdfFetchText=async u=>{const r=await fetch(u,{cache:'no-store'});if(!r.ok)throw Object.assign(new Error('HTTP '+r.status),{http:r.status});const t=await r.text();if(/^\s*<(!doctype|html)/i.test(t))throw Object.assign(new Error('got a web page instead of JavaScript'),{http:r.status});return t};
const pdfBlobUrl=t=>URL.createObjectURL(new Blob([t],{type:'text/javascript'}));
async function pdfLoadFrom(modUrl,wkUrl,viaBlob){
 if(!viaBlob){const m=await import(modUrl);m.GlobalWorkerOptions.workerSrc=wkUrl;return m}
 const[mt,wt]=await Promise.all([pdfFetchText(modUrl),pdfFetchText(wkUrl)]);
 const m=await import(pdfBlobUrl(mt));m.GlobalWorkerOptions.workerSrc=pdfBlobUrl(wt);return m}
async function pdfLoadAll(){
 const n=++_pdfTry,q='?v='+PDFJS_V+(n>1?'&r='+n+'-'+Date.now():''),mod=pdfAbs('vendor/pdf.min.mjs'+q),wk=pdfAbs('vendor/pdf.worker.min.mjs'+q),
  cdn='https://cdn.jsdelivr.net/npm/pdfjs-dist@'+PDFJS_V+'/build/',steps=[[mod,wk,false],[mod,wk,true],[cdn+'pdf.min.mjs',cdn+'pdf.worker.min.mjs',true]],errs=[];
 for(const[a,b,v]of steps){try{return await pdfLoadFrom(a,b,v)}catch(e){errs.push((a.indexOf('jsdelivr')>-1?'CDN: ':v?'reload: ':'direct: ')+(e&&e.message||e))}}
 let st='';try{const r=await fetch(pdfAbs('vendor/pdf.min.mjs'),{cache:'no-store'});st=r.ok?'The file is reachable (HTTP '+r.status+') but could not be run; your browser may be too old (update Chrome / Android System WebView). ':'The PDF reader file vendor/pdf.min.mjs is missing from the website (HTTP '+r.status+'). Upload the whole "vendor" folder to the BloomDaily repository on GitHub and wait for the deployment to finish. '}catch(e){st='The PDF reader could not be downloaded (no connection?). '}
 throw Object.assign(new Error(st+'Technical details: '+errs.join(' | ')),{user:1})}
function pdfLib(){if(window.__pdfjs)return Promise.resolve(window.__pdfjs);return _pdfP||(_pdfP=pdfLoadAll().catch(e=>{_pdfP=null;throw e}))}
async function pdfLines(doc){const lines=[];for(let p=1;p<=doc.numPages;p++){const tc=await(await doc.getPage(p)).getTextContent(),its=tc.items.filter(i=>i.str&&i.str.trim()).map(i=>({s:i.str,x:i.transform[4],y:i.transform[5]})).sort((a,b)=>b.y-a.y);let g=[],gy=null;
  const flush=()=>{if(g.length)lines.push(g.sort((a,b)=>a.x-b.x).map(z=>z.s.trim()).join(' '))};
  for(const it of its){if(gy===null||Math.abs(it.y-gy)>3){flush();g=[];gy=it.y}g.push(it)}flush()}return lines}
const pdfBytes=async(src,attempt)=>src&&typeof src.arrayBuffer=='function'?await src.arrayBuffer():(attempt?src.slice(0):src);
async function readPdf(src,ask,onp){const lib=await pdfLib();let task=null,doc=null,pw;
 try{
  for(let a=0;a<3&&!doc;a++){chk();const bytes=await pdfBytes(src,a);task=lib.getDocument({data:new Uint8Array(bytes),password:pw,isEvalSupported:false});
   try{doc=await task.promise}catch(e){try{await task.destroy()}catch(_){}task=null;
    if(e&&e.name=='PasswordException'){pw=ask(a);if(pw==null||pw==='')throw Object.assign(new Error('This PDF is password-protected and no password was entered. Bank PDFs are often protected (for example with your date of birth or phone number). Try again with the password, or download the statement as CSV/Excel.'),{user:1})}
    else if(e&&e.name=='InvalidPDFException')throw Object.assign(new Error('This file is not a valid PDF, or it is damaged. Download the statement again and retry.'),{user:1});else throw e}}
  if(!doc)throw Object.assign(new Error('The PDF password was not accepted.'),{user:1});
  let pages=await pdfPages(doc,onp);const chars=pages.reduce((a,p)=>a+p.items.reduce((x,i)=>x+i.s.length,0),0),scanned=chars<40*Math.max(1,doc.numPages)/2;
  if(scanned){if(!window.BMocr)throw Object.assign(new Error('This PDF contains no readable text (it looks like a scanned image) and OCR is not available in this browser. Download the statement as CSV or Excel, or add transactions manually.'),{user:1});
   if(doc.numPages>30&&!confirm(`This scanned PDF has ${doc.numPages} pages. Reading it will take roughly ${Math.ceil(doc.numPages*2.5/60)} minutes and uses a lot of memory. Continue? (Cancel and upload it in smaller parts if your phone struggles.)`))throw CANCEL();
   pages=await window.BMocr(doc,onp)}
  return{pages,numPages:doc.numPages,ocr:scanned}
 }finally{try{if(doc)await doc.cleanup()}catch(e){}try{if(task)await task.destroy()}catch(e){}doc=null;task=null}}
/* ---- OCR for scanned PDFs: Tesseract runs in the browser, files are vendored in /vendor/tesseract ---- */
/* OCR memory policy: every page is drawn at a scale chosen from its size so the canvas is ~5 megapixels (3.5 on low-memory devices),
   ONE canvas is reused and shrunk to 0×0 after every page, PDF.js page + Tesseract result are released, and the worker is always terminated. */
const OCR_MAXPX=()=>window.__ocrMaxPx||((navigator.deviceMemory&&navigator.deviceMemory<=2)?3.5e6:5e6);
const ocrScale=(w,h)=>Math.max(.02,Math.min(2.2,Math.sqrt(OCR_MAXPX()/Math.max(1,w*h)),4096/Math.max(1,w,h)));
window.BMocr=async(doc,onp)=>{
 if(!window.Tesseract)await new Promise((ok,no)=>{const s=document.createElement('script');s.src='vendor/tesseract/tesseract.min.js';const fail=()=>no(Object.assign(new Error('The OCR files could not be loaded (needed because this PDF is a scanned image). Check your connection and try again, or use a CSV/Excel statement.'),{user:1}));s.onload=ok;s.onerror=fail;setTimeout(()=>{if(!window.Tesseract)fail()},20000);document.head.appendChild(s)});
 const o=window.__ocrOpts||{workerPath:'vendor/tesseract/worker.min.js',corePath:'vendor/tesseract/',langPath:'vendor/tesseract/lang'},pages=[];let wk=null,cv=null;
 const shrink=()=>{if(cv){try{cv.width=0;cv.height=0}catch(e){}}};
 try{chk();wk=await Tesseract.createWorker('eng',1,o);cv=window.__mkCanvas?window.__mkCanvas(1,1):document.createElement('canvas');
  for(let p=1;p<=doc.numPages;p++){chk();const pg=await doc.getPage(p);let r=null;
   try{const v1=pg.getViewport({scale:1}),S=ocrScale(v1.width,v1.height),vp=pg.getViewport({scale:S});const U=595.27/vp.width;/* OCR coordinates are normalised to an A4-wide page so the column/word-gap rules behave the same for every page size */
    cv.width=Math.max(1,Math.ceil(vp.width));cv.height=Math.max(1,Math.ceil(vp.height));
    await pg.render({canvasContext:cv.getContext('2d'),viewport:vp,canvas:cv}).promise;chk();
    r=await wk.recognize(window.__ocrInput?window.__ocrInput(cv):cv);
    const ws=(r.data.words||[]).filter(w=>w.text.trim()&&w.confidence>25).map(w=>({s:w.text.replace(/^[A-Za-z€¥%=~|]{1,2}(?=\d[\d,]*(?:\.\d{1,2})?$)/,''),x:w.bbox.x0*U,y:(vp.height-(w.bbox.y0+w.bbox.y1)/2)*U,w:(w.bbox.x1-w.bbox.x0)*U})),runs=[];
    groupLines(ws).forEach(l=>{let c=null;for(const i of l.items){if(c&&i.x-(c.x+c.w)<7){c.s+=' '+i.s;c.w=i.x+i.w-c.x}else{c={...i};runs.push(c)}}});pages.push({items:runs})}
   finally{r=null;shrink();try{pg.cleanup()}catch(e){}}
   onp&&onp(p,doc.numPages)}
 }finally{shrink();cv=null;if(wk){try{await wk.terminate()}catch(e){}wk=null}}
 return pages};
/* ---- decode text files ---- */
function decode(buf){let s=new TextDecoder('utf-8').decode(buf);if((s.match(/\uFFFD/g)||[]).length>3)s=new TextDecoder('windows-1252').decode(buf);return s.replace(/^\uFEFF/,'')}
function csv(t){const dl=[',',';','\t','|'].map(c=>[c,(t.split('\n').slice(0,30).join('\n').match(new RegExp(c==='|'?'\\|':c,'g'))||[]).length]).sort((a,b)=>b[1]-a[1])[0][0],R=[];let r=[],c='',qt=false;
 for(let i=0;i<t.length;i++){const h=t[i];if(qt){if(h=='"'){if(t[i+1]=='"'){c+='"';i++}else qt=false}else c+=h}else if(h=='"')qt=true;else if(h==dl)r.push(c),c='';else if(h=='\n'||h=='\r'){if(h=='\r'&&t[i+1]=='\n')i++;r.push(c);c='';if(r.some(x=>x.trim()))R.push(r);r=[]}else c+=h}r.push(c);if(r.some(x=>x.trim()))R.push(r);return R}
async function parseFile(name,srcFile,ask,onp){const head=srcFile&&typeof srcFile.slice=='function'&&typeof srcFile.arrayBuffer=='function'?new Uint8Array(await srcFile.slice(0,8).arrayBuffer()):srcFile&&typeof srcFile.arrayBuffer=='function'?new Uint8Array((await srcFile.arrayBuffer()).slice(0,8)):new Uint8Array(srcFile,0,Math.min(8,srcFile.byteLength));
 const full=async()=>srcFile&&typeof srcFile.arrayBuffer=='function'?await srcFile.arrayBuffer():srcFile;let res,src;const u=head;
 if(srcFile&&srcFile.size>250*1048576)throw Object.assign(new Error(`This file is ${(srcFile.size/1048576).toFixed(0)} MB, which is too large to read safely on this device. Split the statement into smaller parts or export it as CSV/Excel.`),{user:1});
 if(u[0]==0x25&&u[1]==0x50){src='pdf';const pd_=await readPdf(srcFile,ask,onp);const lines=pagesToLines(pd_.pages),lt=layoutTable(pd_.pages);res=lt?fromTable(normLayout(lt),{hdr:0,cols:colMap(normLayout(lt)[0])}):{rows:[]};res.layout=!!res.rows.length;
  if(!res.rows.length){res=fromLines(lines)}res.lines=lines;res.pages=pd_.numPages;res.ocr=pd_.ocr;res.summary=summaryOf(lines);res.period=res.period||periodOf(lines);if(pd_.ocr)res.rows.forEach(r=>{r.chk=true;r.ocr=true});pd_.pages.length=0}
 else if(u[0]==0x50&&u[1]==0x4b){src='xlsx';res=fromTable(await readXlsx(await full()))}
 else if(u[0]==0xd0&&u[1]==0xcf)throw Object.assign(new Error('Old Excel (.xls) files are not supported. Open it in Excel and Save As .xlsx or .csv, then upload again.'),{user:1});
 else{src='csv';const t=decode(await full());res=fromTable(csv(t));if(!res.rows.length){const l=fromLines(t.split(/\r?\n/));if(l.rows.length){res=l;src='txt'}}}
 res.src=src;return res}

/* ===================== CATEGORISER (suggestions only, never invented) ===================== */
const RULES=[
['Food & Dining',/swiggy|zomato|restaurant|resto|cafe|caf[eé]|hotel|bakery|bakers|pizza|domino|kfc|mcdonald|burger|biryani|biriyani|\btea\b|chai|juice|dhaba|canteen|\bmess\b|sweets?\b|sweetmagic|mithai|ice ?cream|\bgola\b|food|eatery|kitchen|tiffin|haldiram|starbucks|barista|waffle|pani ?puri|panipuri|bajji|pav|cool drinks?|\bdrinks?\b|fast ?food|malpoori|grills|rolls|punugu|ghee sweets|creamery|dairy mart/i],
['Groceries',/bigbasket|blinkit|zepto|instamart|dmart|d-mart|avenue supermarts|supermarkets?|reliance (fresh|smart)|more retail|grocer|kirana|vegetables?|vegitables?|fruits?|\bmilk\b|provision|general stores?|fresh\b|navrang fresh|oil and department|department stores?|baazar retail|bazaar|\bdairy\b|tirumala dairy|patanjali|home needs/i],
['Healthcare',/pharm|medical|medicals|medplus|apollo|1mg|netmeds|hospital|clinic|diagnos|\blab\b|chemist|\bdr\.? |homeo|dental|doctor/i],
['Transportation',/uber|\bola\b|rapido|roppen|metro|\bbus\b|\bauto\b|\bcab\b|fuel|petrol|diesel|hpcl|bpcl|iocl|indian oil|parking|fastag|rsrtc|tsrtc|apsrtc|bmtc|ksrtc|toll/i],
['Travel',/irctc|railway(?! recruit)|makemytrip|goibibo|redbus|airline|indigo|air india|vistara|akasa|flight|oyo|yatra|ixigo|booking\.com|airbnb|resort|lighthouse/i],
['Bills & Utilities',/recharge|bill payment|electric|bescom|tsspdcl|tgspdcl|apspdcl|power distribution|discom|jio|airtel|vodafone|\bvi\b|bsnl|dth|broadband|piped gas|water board|postpaid|tata power|insurance|\blic\b|internet(?! and xerox)/i],
['Entertainment',/netflix|spotify|prime video|hotstar|bookmyshow|\bpvr\b|inox|movie|cinema|gaming|steam|playstation|youtube/i],
['Education',/\bfees?\b|tuition|school|college|universit|exam|admission|coaching|udemy|coursera|institute|academy|recruitment|stationer|book ?store|crossword|xerox|photocopy|notebook|library/i],
['Personal Care',/salon|beauty|parlou?r|spa\b|cosmetic|nykaa|barber|herbals|grooming/i],
['Housing',/\brent\b|landlord|maintenance|society|housing|apartment|plumb|furniture/i],
['Shopping',/amazon|flipkart|meesho|myntra|ajio|zudio|westside|pantaloons|fashion|designer|tailor|boutique|saree|textile|garment|trends|\bh&m\b|zara|lifestyle|mall|\bstore\b|\bshop\b|retail|decathlon|croma|bagssy|variety/i]];
const CRED_INC=/salary|stipend|interest|dividend|scholarship|refund|cashback|reversal|bonus/i;
function suggest(t){const k=pk(t),L=MN().learn;if(t.in&&!t.out)return{cat:CRED_INC.test(t.desc||'')?'Income':'Transfers',cs:'auto'};
 if(k&&L[k])return{cat:LEG[L[k]]||L[k],cs:'learned'};for(const[c,r]of RULES)if(r.test(t.desc||''))return{cat:c,cs:'auto'};return{cat:'Other',cs:'default'}}
const pk=t=>{if(t.upi)return t.upi;const um=String(t.desc||'').match(/UPI\/(?:[A-Z]+\/)?\d{12}\/([^\/]+)/i),s=String(um?um[1]:t.desc||'').toLowerCase().replace(/\b(upi|paid to|payment to|sent to|received from|transfer(red)? (to|from)|to|from|by|payment|dr|cr|ref|no)\b/g,' ').replace(/[^a-z\s]/g,' ').replace(/\s+/g,' ').trim().split(' ').filter(w=>w.length>1).slice(0,3).join(' ');return s.length>=3?s:''};

/* ===================== STORE ===================== */
const TXA=()=>D.tx||(D.tx=[]),live=t=>t.st!='del'&&!t.del;
const hs=(s,sd)=>{let x=sd||5381;for(const c of s)x=(x*33^c.charCodeAt(0))>>>0;return x.toString(36)};
function nt(t){if(t.cat&&LEG[t.cat]){t.cat=LEG[t.cat]}if(t.out===undefined){const a=+t.amt||0;t.out=t.type=='in'?0:a;t.in=t.type=='in'?a:0;t.why=t.why??t.note??'';t.tm=t.tm||'';t.bal=t.bal??null;t.ref=t.ref||'';t.upi=t.upi||'';t.seq=t.seq||0;t.cs=t.cs||(t.cat?'user':'');t.u=t.u||'2000-01-01T00:00:00.000Z'}return t}
const TXN=()=>TXA().map(nt);
const nd=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,24),amt2=r=>(r.out||r.in||0).toFixed(2);
const fkey=r=>'f|'+r.d+'|'+(r.tm||'')+'|'+(r.out?'o':'i')+amt2(r)+'|'+nd(r.desc);
const keyOf=r=>r.ref?'r|'+String(r.ref).toUpperCase()+'|'+(r.out?'o':'i')+amt2(r):'f|'+r.d+'|'+(r.tm||'')+'|'+(r.out?'o':'i')+amt2(r)+'|'+nd(r.desc);
const tid=k=>'k'+hs(k)+hs(k,33);
const cmp=(a,b)=>a.d<b.d?-1:a.d>b.d?1:(a.tm||'')<(b.tm||'')?-1:(a.tm||'')>(b.tm||'')?1:(a.seq||0)-(b.seq||0);
window.txSp=d=>TXN().reduce((a,x)=>a+(live(x)&&x.out&&x.type!='sv'&&x.d==d?x.out:0),0);
window.txDays=()=>[...new Set(TXN().filter(x=>live(x)&&x.out&&x.type!='sv').map(x=>x.d))];
window.txSvM=m=>TXN().reduce((a,x)=>a+(live(x)&&x.type=='sv'&&x.d.startsWith(m)?x.out:0),0);
function ledger(){const L=TXN().filter(live).sort(cmp),run={},day={};let prev=null,anc=MN().open,used=false;
 for(const t of L){let before=prev;if(before==null&&anc&&!used&&t.d>=anc.d){before=anc.a;used=true}
  let after=t.bal!=null?t.bal:before!=null?R2(before+t.in-t.out):null;if(before==null&&t.bal!=null)before=R2(t.bal-t.in+t.out);
  run[t.id]=after;const dd=day[t.d]||(day[t.d]={open:before,close:null});dd.close=after;prev=after}
 const ks=Object.keys(day).sort();return{L,run,day,ks,closeTo:d=>{let r=null;for(const k of ks){if(k>d)break;if(day[k].close!=null)r=day[k].close}return r}}}
const sumDay=(L,d)=>L.filter(t=>t.d==d).reduce((a,t)=>(a.o+=t.out,a.i+=t.in,a),{o:0,i:0});

/* ===================== IMPORT FLOW ===================== */
let imp=null,qm=null;
const rowOk=r=>pdate(r.d)&&(r.out>0||r.in>0);
function reKey(){const ex=new Map(TXA().map(t=>[nt(t).k||keyOf(t)+'#0',t])),seen={},fc={},fs={};TXN().forEach(t=>{const f=fkey(t);fc[f]=(fc[f]||0)+1});
 imp.rows.forEach(r=>{r.ok=rowOk(r);if(!r.ok){r.status='check';r.sel=false;return}const b=keyOf(r),n=seen[b]=(seen[b]||0)+1;
  r.key=b+'#'+(r.ref?0:n-1);const fk=fkey(r);fs[fk]=(fs[fk]||0)+1;
  if(ex.get(r.key)||(!r.ref&&fc[fk]>=fs[fk])||(r.ref&&n>1)){r.status='dup';r.sel=false;return}
  const weak=TXN().find(t=>live(t)&&t.d==r.d&&t.out==r.out&&t.in==r.in&&(!t.tm||!r.tm||t.tm==r.tm));
  r.status=!r.dir||r.chk?'check':(weak?'maybe':'new');if(r.status=='check'||r.status=='maybe')r.sel=false})}
let cancelled=false;const CANCEL=()=>Object.assign(new Error('Cancelled.'),{user:1,cancelled:1}),chk=()=>{if(cancelled)throw CANCEL()};
B.cancel=()=>{cancelled=true;const p=q('#prg p');if(p)p.textContent='Cancelling…'};
/* fingerprint of a file WITHOUT reading it all into memory: 1 MB at a time through two 32-bit hashes + length */
async function fp(src){let a=0x811c9dc5,b=5381,n=0;const eat=u=>{for(let i=0;i<u.length;i++){const c=u[i];a=Math.imul(a^c,16777619)>>>0;b=(Math.imul(b,33)+c+((n+i)&255))>>>0}n+=u.length};
 if(src&&typeof src.slice=='function'&&typeof src.size=='number'){const CH=1<<20;for(let o=0;o<src.size;o+=CH)eat(new Uint8Array(await src.slice(o,o+CH).arrayBuffer()))}
 else{const buf=src&&typeof src.arrayBuffer=='function'?await src.arrayBuffer():src;eat(new Uint8Array(buf))}
 return'g'+a.toString(36)+b.toString(36)+n.toString(36)}
/* several files → one review screen */
function startPreview(res,name,extra){const files=extra&&extra.files||[{name,src:res.src,n:res.rows.length,summary:res.summary,hash:extra&&extra.hash,pages:res.pages,ocr:res.ocr,failed:res.failed,skipped:res.skipped,period:res.period,seen:extra&&extra.seen}];
 imp={name:files.map(f=>f.name).join(', '),src:files.length>1?'mixed':res.src,rows:[],res:{failed:files.reduce((a,f)=>a+(f.failed||0),0),skipped:files.reduce((a,f)=>a+(f.skipped||0),0),inferred:res.inferred},files,period:res.period,batch:new Set()};
 let rows=extra&&extra.rows||(res.src=='sms'?res.rows:resolveDirs(chrono(res.rows)));
 imp.rows=rows.map(r=>{const o={...r,why:'',sel:true};if(!o.cat){const s=suggest(o);o.cat=s.cat;o.cs=s.cs}if(!o.dir&&o.amt){o.out=0;o.in=0}return o});reKey();drawImp()}
const stl={new:'New',dup:'Already imported',maybe:'Possible duplicate',check:'Needs check'};
const tot=(rows,k)=>R2(rows.reduce((a,r)=>a+(+r[k]||0),0));
function impSum(){const c={new:0,dup:0,maybe:0,check:0},R=imp.rows;R.forEach(r=>c[r.status]++);const sel=R.filter(r=>r.sel&&r.ok),so=tot(sel,'out'),si=tot(sel,'in');
 const chk=imp.files.filter(f=>f.summary&&f.summary.out!=null).map(f=>{const fr=R.filter(r=>r.file==f.name&&r.ok),eo=tot(fr,'out'),ei=tot(fr,'in'),ok=Math.abs(eo-f.summary.out)<.5&&Math.abs(ei-f.summary.in)<.5;return ok?`<div class="okb">✓ Matches the totals printed in ${esc(f.name)} (out ${fm(f.summary.out)}, in ${fm(f.summary.in)})</div>`:`<div class="warnb">⚠ ${esc(f.name)} says out ${fm(f.summary.out)} / in ${fm(f.summary.in)} but I read out ${fm(eo)} / in ${fm(ei)}. Please review before saving.</div>`}).join('');
 const seen=imp.files.filter(f=>f.seen).map(f=>`<div class="warnb">This exact file (${esc(f.name)}) was already imported on ${esc(f.seen.at.slice(0,10))}. Transactions already saved are skipped automatically.</div>`).join('');
 return `${chk}${seen}<b>${R.length}</b> transactions extracted · <b>${c.new}</b> new · ${c.dup} already saved · ${c.maybe} possible duplicates · <b>${c.check}</b> need a check${imp.res.failed?` · ${imp.res.failed} failed payments ignored`:''}
 <div class="g4" style="margin-top:8px"><div class="tile">Total debit<b class="o">${fm(tot(R.filter(r=>r.ok),'out'))}</b></div><div class="tile">Total credit<b class="i">${fm(tot(R.filter(r=>r.ok),'in'))}</b></div><div class="tile">Will be saved<b>${sel.length}</b><small>out ${fm(so)} · in ${fm(si)}</small></div></div>`}
function drawImp(){let m=q('#imp');if(!m){m=document.createElement('div');m.id='imp';m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');document.body.appendChild(m)}
 const r=imp.rows,o=r.map((x,i)=>[x,i]).sort((a,b)=>(a[0].status=='check'?0:1)-(b[0].status=='check'?0:1)),sh=o.slice(0,200),cats=allCats();
 m.innerHTML=`<div class="txb wide"><h3>Review before saving</h3><small>${esc(imp.name)}${imp.res.inferred?' · <b>columns were guessed</b>, please check them':''}${imp.files.some(f=>f.ocr)?' · read with OCR':''}</small>${imp.files.some(f=>f.ocr)?'<div class="warnb"><b>Scanned statement.</b> OCR can misread amounts (for example the ₹ sign is often read as a digit, so ₹200 may appear as 2200). Every row is marked “Needs check” and is not selected. Compare the amounts with your statement, fix them, then tick the rows or press “I checked these”.</div>':''}<div id="ims" style="margin:8px 0">${impSum()}</div>
 <div class="mtw" style="max-height:48vh"><table class="mt"><thead><tr><th></th><th>Date</th><th>Time</th><th>Description</th><th>Direction</th><th>Debit / Credit</th><th>Category</th><th>Status</th></tr></thead><tbody>${sh.map(([x,i])=>`<tr class="st-${x.status}"><td><input type="checkbox" ${x.sel?'checked':''} ${x.ok?'':'disabled'} onchange="BP.ps(${i},this.checked)" aria-label="Import row"></td>
 <td><input value="${esc(x.d)}" style="width:96px" onchange="BP.pe(${i},'d',this.value)"></td><td><input value="${esc(x.tm||'')}" style="width:54px" onchange="BP.pe(${i},'tm',this.value)"></td><td><input value="${esc(x.desc)}" style="min-width:170px" onchange="BP.pe(${i},'desc',this.value)">${x.ref?`<br><small>ID ${esc(x.ref)}</small>`:''}</td>
 <td><select onchange="BP.pe(${i},'dir',this.value)"><option value="" ${x.dir?'':'selected'}>Choose…</option><option value="out" ${x.dir=='out'?'selected':''}>Debit (out)</option><option value="in" ${x.dir=='in'?'selected':''}>Credit (in)</option></select></td>
 <td><input type="number" step="any" value="${x.out||x.in||x.amt||''}" style="width:90px" class="${x.dir=='in'?'i':'o'}" onchange="BP.pe(${i},'amt',this.value)"></td>
 <td><select onchange="BP.pe(${i},'cat',this.value)">${cats.map(c=>`<option ${x.cat==c?'selected':''}>${esc(c)}</option>`).join('')}</select></td><td><small>${stl[x.status]}</small></td></tr>`).join('')}</tbody></table></div>
 ${r.length>200?`<small>Showing the first 200 rows (rows that need a check come first). All selected rows will be saved.</small>`:''}
 <div class="row"><button class="pr" id="impgo" onclick="BP.commit()">Confirm &amp; Save</button><button onclick="BP.pall()">Select all new</button>${imp.files.some(f=>f.ocr)?'<button onclick="BP.pchecked()">I checked these amounts</button>':''}<button onclick="BP.pcancel()">Cancel</button></div></div>`}
B.ps=(i,v)=>{imp.rows[i].sel=v;q('#ims').innerHTML=impSum()};
B.pe=(i,k,v)=>{const r=imp.rows[i];r.chk=false;if(k=='amt'){const a=+v||0,d=r.dir;r.amt=0;if(d=='out'){r.out=a;r.in=0}else if(d=='in'){r.in=a;r.out=0}else{r.amt=a}}
 else if(k=='dir'){const a=r.out||r.in||r.amt;r.dir=v||null;r.out=v=='out'?a:0;r.in=v=='in'?a:0;r.amt=v?0:a;if(v){const s=suggest(r);r.cat=s.cat;r.cs=s.cs}}
 else if(k=='cat'){r.cat=v;r.cs='user'}else r[k]=v;const was=r.status;reKey();if(r.status=='new'&&was=='check')r.sel=true;drawImp()};
B.pchecked=()=>{imp.rows.forEach(r=>{r.chk=false});reKey();imp.rows.forEach(r=>{if(r.status=='new')r.sel=true});drawImp()};B.pall=()=>{imp.rows.forEach(r=>{if(r.status=='new')r.sel=true});drawImp()};B.pcancel=()=>{imp=null;const m=q('#imp');m&&m.remove()};
B.commit=()=>{const M=MN(),sel=imp.rows.filter(r=>r.sel&&r.ok&&r.status!='dup');let add=0,skip=imp.rows.length-sel.length;const ds=[];M.stm=M.stm||[];
 sel.forEach(r=>{const id=tid(r.key);if(TXA().some(t=>t.id==id))return skip++;const t={id,k:r.key,d:r.d,tm:r.tm||'',desc:r.desc,upi:r.upi||'',ref:r.ref||'',out:R2(r.out),in:R2(r.in),bal:r.bal??null,why:'',cat:r.cat||'',cs:r.cs||'',type:r.in&&!r.out?'in':'sp',src:r.src||imp.src,seq:++M.seq,u:now(),stm:r.hash||''};t.amt=t.out||t.in;t.note='';
  t.st=r.out&&r.d==today()&&r.status!='maybe'?'pending':'auto';TXA().push(t);ds.push(r.d);add++;learnFrom(r)});
 imp.files.forEach(f=>{if(f.hash&&!M.stm.some(s=>s.id==f.hash))M.stm.push({id:f.hash,name:f.name,at:now(),n:sel.filter(r=>r.file==f.name).length,period:f.period||null})});
 if(ds.length){const a=[ds.reduce((x,y)=>x<y?x:y),ds.reduce((x,y)=>x>y?x:y)];M.per.push(a);M.per=mergePer(M.per)}
 const oth=sel.filter(r=>r.cat=='Other'&&r.out).length;imp=null;q('#imp')&&q('#imp').remove();save();say(`Saved ${add} transactions, ${skip} skipped${oth?` · ${oth} are in “Other”: tap a category to fix`:''}`);render();BPtest.txCheck()};
function learnFrom(r){if(r.cs=='user'&&r.cat){const k=pk(r);if(k)MN().learn[k]=r.cat}}
function mergePer(P){const s=P.filter(p=>p[0]&&p[1]).sort((a,b)=>a[0]<b[0]?-1:1),o=[];s.forEach(p=>{const l=o[o.length-1];if(l&&p[0]<=iso(new Date(new Date(l[1]).getTime()+864e5)))l[1]=p[1]>l[1]?p[1]:l[1];else o.push([...p])});return o}
/* progress panel + multi-file upload */
function prog(msg,pct){let m=q('#prg');if(!m){m=document.createElement('div');m.id='prg';m.setAttribute('role','status');m.setAttribute('aria-live','polite');document.body.appendChild(m)}m.innerHTML=`<div class="txb"><h3>Reading your statement…</h3><p>${esc(msg)}</p><div class="pb"><i style="width:${Math.max(4,pct||0)}%"></i></div><div class="row" style="margin-top:10px"><button onclick="BP.cancel()">Cancel</button></div></div>`}
const unprog=()=>{const m=q('#prg');m&&m.remove()};
B.file=f=>B.files(f?[f]:[]);
B.files=async list=>{list=[...list||[]];if(!list.length)return;cancelled=false;const rows=[],files=[],bad=[];let k=0;
 for(const f of list){k++;try{prog(`File ${k} of ${list.length}: ${f.name}`,(k-1)/list.length*100);chk();const hash=await fp(f),
   res=await parseFile(f.name,f,a=>prompt(a?'That password did not work. Try again:':`“${f.name}” is password-protected. Enter its password (used only to open the file on this device, never saved):`),(p,n)=>prog(`File ${k} of ${list.length}: ${f.name} · page ${p} of ${n}`,((k-1)+p/n)/list.length*100));
   if(!res.rows.length){if(res.table&&res.table.length>1&&list.length==1){unprog();return mapUi(res,f.name)}bad.push(res.ocr?`${f.name}: this PDF is a scanned image. I tried to read it with OCR but could not find a transaction table I can trust. Please download the statement as a digital PDF, CSV or Excel from your bank/app, or add the transactions manually.`:`${f.name}: the file was read but no rows with a date and an amount were recognised. If it is a bank statement, tell me which app or bank it is from; you can also paste the SMS messages or add transactions manually.`);continue}
   const rr=res.src=='sms'?res.rows:resolveDirs(chrono(res.rows));rr.forEach(r=>{r.file=f.name;r.hash=hash;r.src=res.src;rows.push(r)});delete res.lines;if(res.rows.length)delete res.table;
   const seen=(MN().stm||[]).find(s=>s.id==hash);files.push({name:f.name,src:res.src,n:rr.length,summary:res.summary,hash,pages:res.pages,ocr:res.ocr,failed:res.failed,skipped:res.skipped,period:res.period,seen})}
  catch(e){if(e.cancelled){unprog();say('Cancelled');return}bad.push(`${f.name}: ${e.user?e.message:/low memory|out of memory|allocation failed|array buffer allocation/i.test(e.message||'')?'your phone ran out of memory while reading this PDF. Close other apps/tabs, then choose this one file again (one statement at a time), or export it as CSV/Excel.':'could not be read ('+e.message+')'}`)}}
 unprog();if(bad.length)alert(bad.join('\n\n'));if(!rows.length)return;
 const all=rows.slice().sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:(a.tm||'')<(b.tm||'')?-1:1);startPreview({src:files[0].src,rows,failed:0},files.map(f=>f.name).join(', '),{files,rows:files.length>1?all:rows,seen:null})};
window.BMdrop=e=>{e.preventDefault();e.currentTarget.classList.remove('dz-on');B.files(e.dataTransfer.files)};
B.sms=()=>{const t=q('#tsms').value.trim();if(!t)return;const res=fromSms(t);res.src='sms';if(!res.rows.length)return alert('No bank or UPI payment messages were found. Paste the full SMS text, for example “Rs.250.00 debited from A/c XX1234 on 01-12-26 to VPA shop@upi. UPI Ref 123456789012”.');startPreview(res,'Pasted messages')};
/* manual column mapping */
const FLD=[['','Ignore'],['date','Date'],['time','Time'],['desc','Description'],['debit','Money out (debit)'],['credit','Money in (credit)'],['amount','Amount (one column)'],['type','Debit/Credit type'],['bal','Balance'],['ref','Reference / ID'],['upi','UPI ID']];
let mp=null;
function mapUi(res,name){mp={res,name,hdr:Math.max(0,res.hi),cols:{}};const g=res.cols||{};Object.keys(g).forEach(k=>mp.cols[g[k]]=k);drawMap()}
function drawMap(){let m=q('#imp');if(!m){m=document.createElement('div');m.id='imp';document.body.appendChild(m)}const T=mp.res.table,nc=Math.max(...T.slice(0,15).map(r=>r.length));
 m.innerHTML=`<div class="txb wide"><h3>Tell me what each column is</h3><p><small>I couldn’t recognise this layout automatically. Choose the header row and what each column contains. You need at least a Date column and either Debit/Credit columns or an Amount column.</small></p>
 <div class="row">Header row <input type="number" min="1" value="${mp.hdr+1}" style="width:70px" onchange="mp_h(this.value)"></div><div class="mtw"><table class="mt"><thead><tr>${[...Array(nc).keys()].map(i=>`<th><select onchange="BP.mc(${i},this.value)">${FLD.map(([k,l])=>`<option value="${k}" ${mp.cols[i]==k?'selected':''}>${l}</option>`).join('')}</select></th>`).join('')}</tr></thead>
 <tbody>${T.slice(0,15).map((r,ri)=>`<tr class="${ri==mp.hdr?'hdr':''}">${[...Array(nc).keys()].map(i=>`<td>${esc(String(r[i]??'').slice(0,40))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
 <div class="row"><button class="pr" onclick="BP.mgo()">Read with these columns</button><button onclick="BP.pcancel();mp=null">Cancel</button></div></div>`;window.mp_h=v=>{mp.hdr=Math.max(0,(+v||1)-1);drawMap()}}
B.mc=(i,k)=>{Object.keys(mp.cols).forEach(c=>{if(k&&mp.cols[c]==k)delete mp.cols[c]});if(k)mp.cols[i]=k;else delete mp.cols[i]};
B.mgo=()=>{const cols={};Object.entries(mp.cols).forEach(([i,k])=>cols[k]=+i);const r=fromTable(mp.res.table,{hdr:mp.hdr,cols});if(!r.rows.length)return alert('Still no transactions found with these columns. Check that the Date column and the amount column(s) are selected, and that the header row number is right.');r.src='csv';const n=mp.name;mp=null;q('#imp').remove();startPreview(r,n)};

/* ===================== EDIT / MANUAL / CATEGORY LEARNING ===================== */
const find=id=>TXA().find(t=>t.id==id);
function learn(t){const k=pk(t);if(!k||!t.cat)return;MN().learn[k]=t.cat;TXN().forEach(x=>{if(x!==t&&live(x)&&x.cs!='user'&&x.st!='done'&&pk(x)==k&&x.out){x.cat=t.cat;x.cs='learned';x.u=now()}})}
B.setW=(id,v)=>{const t=find(id);if(!t||t.why==v)return;t.why=v;t.st=t.out?'done':t.st;t.u=now();save();render()};
B.setC=(id,v)=>{const t=find(id);if(!t)return;if(v=='__new'){v=(prompt('Name your new category')||'').trim();if(!v)return render();if(!allCats().some(c=>c.toLowerCase()==v.toLowerCase()))(D.txc=D.txc||[]).push(v)}t.cat=v;t.cs='user';t.st=t.out?'done':t.st;t.u=now();learn(t);save();render()};
let ed=null;
B.edit=id=>{const t=find(id);if(!t)return;ed={id};drawEd()};
function drawEd(){const t=ed.id?nt(find(ed.id)):{d:today(),tm:'',desc:'',out:0,in:0,why:'',cat:'',bal:null};let m=q('#edm');if(!m){m=document.createElement('div');m.id='edm';m.className='';m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');document.body.appendChild(m)}
 m.innerHTML=`<div class="txb"><h3>${ed.id?'Edit transaction':'Add a transaction'}</h3><div class="eg"><label>Date<input id="ed_d" type="date" value="${t.d}"></label><label>Time<input id="ed_tm" type="time" value="${t.tm||''}"></label>
 <label class="w">Description<input id="ed_ds" value="${esc(t.desc)}" placeholder="e.g. Chai at corner shop"></label><label>Money out (₹)<input id="ed_o" type="number" step="any" min="0" value="${t.out||''}"></label><label>Money in (₹)<input id="ed_i" type="number" step="any" min="0" value="${t.in||''}"></label>
 <label class="w">Why I spent / received this<input id="ed_w" value="${esc(t.why||'')}" placeholder="Add purpose"></label><label class="w">Category<select id="ed_c"><option value="">(none)</option>${allCats().map(c=>`<option ${t.cat==c?'selected':''}>${esc(c)}</option>`).join('')}</select></label><label>Balance after (optional)<input id="ed_b" type="number" step="any" value="${t.bal??''}"></label></div>
 <div class="row"><button class="pr" onclick="BP.edsave()">Save</button><button onclick="BP.edx()">Cancel</button>${ed.id?`<button onclick="BP.edel()" style="margin-left:auto">Delete</button>`:''}</div></div>`}
B.edx=()=>{ed=null;const m=q('#edm');m&&m.remove()};
B.edsave=()=>{const g=i=>q('#'+i).value,o=+g('ed_o')||0,i=+g('ed_i')||0,d=g('ed_d');if(!d)return say('Pick a date');if(!(o>0||i>0))return say('Enter an amount in Money out or Money in');if(o>0&&i>0)return say('Use either Money out or Money in, not both');
 const bv=g('ed_b'),f={d,tm:g('ed_tm'),desc:g('ed_ds').trim()||'Manual entry',out:o,in:i,why:g('ed_w').trim(),cat:g('ed_c'),bal:bv===''?null:+bv};
 let t;if(ed.id){t=find(ed.id);Object.assign(t,f)}else{t={id:'m'+uid(),...f,upi:'',ref:'',src:'manual',seq:++MN().seq};t.k=keyOf(t)+'#m'+t.id;TXA().push(t)}
 t.cs=f.cat?'user':'';t.type=i?'in':(t.type=='sv'?'sv':'sp');t.amt=o||i;t.st='done';t.u=now();if(f.cat)learn(t);ed=null;q('#edm')&&q('#edm').remove();save();render();say('Saved ✓')};
B.edel=()=>{if(!confirm('Delete this transaction? This cannot be undone.'))return;const t=find(ed.id);t.st='del';t.del=true;t.u=now();ed=null;q('#edm').remove();save();render()};
B.ob=()=>{const v=prompt('What was your account balance at the START of the day you choose next? Enter the amount in ₹:');if(v==null)return;const a=+String(v).replace(/[₹,\s]/g,'');if(isNaN(a))return say('That is not a number');const d=prompt('Which date (YYYY-MM-DD) was that balance at the start of?',today());if(!pdate(d))return say('Invalid date');MN().open={a,d:pdate(d)};save();render()};

/* ===================== DASHBOARD ===================== */
let sd=today(),mmo=today().slice(0,7),rf='',rt='',F={q:'',k:'',c:'',from:'',to:''},dr=null;
const MFN=['January','February','March','April','May','June','July','August','September','October','November','December'],PAL=['#d98aa6','#a58bd1','#f0b48c','#8fc7b0','#e6a1c4','#b9a3e3','#f3cf9a','#7fb2d9','#c78bb5','#9fd0a0','#e49a9a','#b0b0c8'];
const long=d=>{const[y,m,x]=d.split('-');return +x+' '+MFN[+m-1]+' '+y},mfn=m=>MFN[+m.slice(5)-1]+' '+m.slice(0,4),addD=(d,n)=>iso(new Date(new Date(d+'T12:00:00').getTime()+n*864e5)),addM=(m,n)=>{const d=new Date(+m.slice(0,4),+m.slice(5)-1+n,1);return d.getFullYear()+'-'+P2(d.getMonth()+1)};
const rs=n=>n==null?'—':(n<0?'−':'')+fm(Math.abs(n)),cname=t=>t.out?(t.type=='sv'?'Savings':t.cat):t.cat;
function rowT(t,run){return `<tr><td>${t.tm||'—'}</td><td><b>${esc(t.desc)}</b>${t.upi?`<br><small>${esc(t.upi)}</small>`:''}</td><td class="o">${fm(t.out)}</td><td class="i">${fm(t.in)}</td>
 <td><input class="why" value="${esc(t.why||'')}" placeholder="Add purpose" aria-label="Why" onchange="BP.setW('${t.id}',this.value)"></td>
 <td>${t.in&&!t.out&&!t.cat?'<small>—</small>':`<select aria-label="Category" onchange="BP.setC('${t.id}',this.value)"><option value="">Add category</option>${allCats().map(c=>`<option ${t.cat==c?'selected':''}>${esc(c)}</option>`).join('')}<option value="__new">＋ New category…</option></select>`}${t.cs=='auto'||t.cs=='learned'?`<br><small title="Suggested from the description. Change it if it is wrong.">✨ suggested</small>`:t.cs=='default'?`<br><small title="I could not tell from the description. Please choose.">❔ not sure</small>`:''}</td>
 <td class="b">${rs(run)}</td><td><button aria-label="Edit" onclick="BP.edit('${t.id}')">✏️</button></td></tr>`}
function daySec(LG,d,cards){const L=LG.L.filter(t=>t.d==d),s=sumDay(LG.L,d),dy=LG.day[d],open=dy?dy.open:LG.closeTo(addD(d,-1)),close=dy?dy.close:open,net=R2(s.i-s.o);
 return `<section class="card day"><h3>${long(d)}</h3><div class="bl"><span>Opening balance: <b>${rs(open)}</b></span><span>Closing balance: <b>${rs(close)}</b></span></div>
 <div class="mtw"><table class="mt"><thead><tr><th>Time</th><th>Description</th><th>Money Out</th><th>Money In</th><th>Why I Spent / Received</th><th>Category</th><th>Balance</th><th></th></tr></thead><tbody>${L.length?L.map(t=>rowT(t,LG.run[t.id])).join(''):`<tr><td colspan="8" style="text-align:center"><small>No transactions · ₹0 out · ₹0 in</small></td></tr>`}</tbody></table></div>
 <div class="sm"><span>Total Spent <b class="o">${fm(s.o)}</b></span><span>Total Received <b class="i">${fm(s.i)}</b></span><span>Net Change <b>${net>0?'+':net<0?'−':''}${fm(Math.abs(net))}</b></span></div></section>`}
const inP=d=>MN().per.some(p=>d>=p[0]&&d<=p[1]);
const barSvg=(items,onc)=>{if(!items.length)return'<small>No data for this range.</small>';const n=items.length,bw=n>40?5:n>20?8:14,gw=bw*2+8,W=Math.max(300,n*gw+30),H=170,mx=Math.max(1,...items.flatMap(i=>[i.a,i.b])),y=v=>H-24-(v/mx)*(H-44),step=Math.ceil(n/12);
 return `<div class="mtw"><svg viewBox="0 0 ${W} ${H}" width="${W}" style="max-width:none;height:auto" role="img" aria-label="Bar chart"><text x="2" y="12" font-size="10" fill="#8a6a7c">${fm(mx)}</text><line x1="0" x2="${W}" y1="${H-24}" y2="${H-24}" stroke="#eadbe2"/>${items.map((it,i)=>{const x=24+i*gw;return `<g style="cursor:pointer" onclick="BP.dr(${onc(it)})" role="button" tabindex="0" aria-label="${esc(it.l)}: out ${it.a}, in ${it.b}"><title>${esc(it.l)} · out ${fm(it.a)} · in ${fm(it.b)}</title><rect x="${x}" y="${y(it.a)}" width="${bw}" height="${H-24-y(it.a)}" rx="2" fill="#d98aa6"/><rect x="${x+bw+1}" y="${y(it.b)}" width="${bw}" height="${H-24-y(it.b)}" rx="2" fill="#a58bd1"/><rect x="${x-2}" y="0" width="${gw-2}" height="${H-24}" fill="transparent"/>${i%step==0?`<text x="${x}" y="${H-10}" font-size="9" fill="#8a6a7c">${esc(it.s)}</text>`:''}</g>`}).join('')}</svg></div>`};
B.dr=(k,a,b)=>{dr={k,a,b};render();setTimeout(()=>{const e=q('#drl');e&&e.scrollIntoView&&e.scrollIntoView({behavior:'smooth',block:'nearest'})},50)};
function drill(LG){if(!dr)return'';const cs=allCats(),L=LG.L.filter(t=>dr.k=='d'?t.d==dr.a:dr.k=='m'?t.d.startsWith(dr.a)&&(dr.b==null||(dr.b===-1?!t.cat:t.cat==cs[dr.b])):dr.k=='c'?t.out&&(dr.b===-1?!t.cat:t.cat==cs[dr.b])&&t.d.startsWith(dr.a):false).sort((a,b)=>cmp(b,a));
 const lab=dr.k=='d'?long(dr.a):dr.k=='m'?mfn(dr.a)+(dr.b!=null?' · '+(dr.b===-1?'Uncategorised':cs[dr.b]):''):(dr.b===-1?'Uncategorised':cs[dr.b])+' · '+mfn(dr.a);
 return `<div class="card" id="drl"><h3>Transactions: ${esc(lab)}</h3>${L.length?`<div class="mtw"><table class="mt"><tbody>${L.slice(0,100).map(t=>`<tr><td>${t.d}</td><td><b>${esc(t.desc)}</b><br><small>${esc(t.why||'Add purpose')}</small></td><td class="o">${fm(t.out)}</td><td class="i">${fm(t.in)}</td><td><small>${esc(t.cat)}</small></td><td><button onclick="BP.edit('${t.id}')">✏️</button></td></tr>`).join('')}</tbody></table></div>`:'<small>Nothing here.</small>'}<button onclick="BP.dr0()">Close</button></div>`}
B.dr0=()=>{dr=null;render()};
B.fclear=()=>{F={q:'',k:'',c:'',from:'',to:''};render()};
function filt(LG){if(!(F.q||F.k||F.c||F.from||F.to))return'';const s=F.q.toLowerCase(),L=LG.L.filter(t=>(!F.from||t.d>=F.from)&&(!F.to||t.d<=F.to)&&(!F.k||(F.k=='out'?t.out>0:t.in>0))&&(!F.c||(F.c=='__none'?!t.cat:t.cat==F.c))&&(!s||[t.desc,t.why,t.upi,t.ref,t.d,String(t.out||t.in),t.cat].join(' ').toLowerCase().includes(s))).sort((a,b)=>cmp(b,a));
 return `<div class="card"><h3>Search results (${L.length})</h3><div class="sm" style="display:flex;gap:6px 18px;flex-wrap:wrap"><span>Debits <b class="o">${fm(R2(L.reduce((a,t)=>a+t.out,0)))}</b></span><span>Credits <b class="i">${fm(R2(L.reduce((a,t)=>a+t.in,0)))}</b></span></div>${L.length?`<div class="mtw"><table class="mt"><thead><tr><th>Date</th><th>Description</th><th>Out</th><th>In</th><th>Purpose</th><th>Category</th><th></th></tr></thead><tbody>${L.slice(0,200).map(t=>`<tr><td>${t.d}<br><small>${t.tm}</small></td><td><b>${esc(t.desc)}</b></td><td class="o">${fm(t.out)}</td><td class="i">${fm(t.in)}</td><td>${esc(t.why||'')||'<small>Add purpose</small>'}</td><td>${esc(t.cat)}</td><td><button onclick="BP.edit('${t.id}')">✏️</button></td></tr>`).join('')}</tbody></table></div>`:'<small>No matching transactions.</small>'}</div>`}
let ft;B.fq=(k,v)=>{F[k]=v;clearTimeout(ft);ft=setTimeout(()=>{render();if(k=='q'){const e=q('#bs');e&&(e.focus(),e.setSelectionRange(v.length,v.length))}},k=='q'?350:0)};
B.mpick=v=>{if(/^\d{4}-\d{2}$/.test(v)){mmo=v;rf='';rt='';render()}};B.sd=d=>{if(pdate(d)){sd=d;mmo=d.slice(0,7);render()}};B.mm=n=>{mmo=n==0?today().slice(0,7):addM(mmo,n);render()};B.rg=(k,v)=>{k=='f'?rf=v:rt=v;render()};
V.tx=()=>{const LG=ledger(),s=sumDay(LG.L,sd),bal=LG.closeTo(sd),net=R2(s.i-s.o),mo=mmo,cs=allCats(),isT=sd==today(),lab=isT?'Today':long(sd);
 const days=[];for(let d=mo==today().slice(0,7)?today():addD(mo+'-01',31);d>=mo+'-01';d=addD(d,-1)){if(d.slice(0,7)!=mo)continue;if(LG.day[d]||inP(d)||d==today())days.push(d)}
 const mL=LG.L.filter(t=>t.d.startsWith(mo)),from=rf||mo+'-01',to=rt||addD(addM(mo,1)+'-01',-1);
 const dItems=[];for(let d=from;d<=to&&dItems.length<93;d=addD(d,1)){const x=sumDay(LG.L,d);if(x.o||x.i||inP(d))dItems.push({l:long(d),s:d.slice(8),a:x.o,b:x.i,id:d})}
 const cat={};mL.forEach(t=>{if(t.out&&t.type!='sv')cat[t.cat||'']=(cat[t.cat||'']||0)+t.out});const cl=Object.entries(cat).sort((a,b)=>b[1]-a[1]),cmx=Math.max(1,...cl.map(c=>c[1]));
 const ms=Array.from({length:12},(_,i)=>addM(today().slice(0,7),i-11)),mI=ms.map(m=>{const x=LG.L.filter(t=>t.d.startsWith(m));return{l:mfn(m),s:MFN[+m.slice(5)-1].slice(0,3),a:R2(x.reduce((a,t)=>a+t.out,0)),b:R2(x.reduce((a,t)=>a+t.in,0)),id:m}});
 const m6=ms.slice(-6),catAll=[...new Set(LG.L.filter(t=>t.out&&t.type!='sv').map(t=>t.cat||''))],mx6=Math.max(1,...m6.map(m=>LG.L.filter(t=>t.out&&t.type!='sv'&&t.d.startsWith(m)).reduce((a,t)=>a+t.out,0)));
 const hasAny=LG.L.length>0,mS=(()=>{const x=mL,o=x.reduce((a,t)=>a+t.out,0),i=x.reduce((a,t)=>a+t.in,0);return{o:R2(o),i:R2(i),no:x.filter(t=>t.out).length,ni:x.filter(t=>t.in).length,days:mo==today().slice(0,7)?+today().slice(8):new Date(+mo.slice(0,4),+mo.slice(5),0).getDate()}})();
 return `<div class="mt-top"><div class="row"><button onclick="BP.sd('${addD(sd,-1)}')" aria-label="Previous day">‹</button><input type="date" value="${sd}" max="${today()}" onchange="BP.sd(this.value)" aria-label="Choose date"><button onclick="BP.sd('${addD(sd,1)}')" aria-label="Next day" ${sd>=today()?'disabled':''}>›</button><button onclick="BP.sd(today())">Today</button></div></div>
<div class="g4"><div class="tile">Total Balance<b>${bal==null?'—':rs(bal)}</b>${bal==null?'<small>Not in your statement. <a href="#" onclick="BP.ob();return false">Set an opening balance</a></small>':'<small>as of '+(isT?'today':long(sd))+'</small>'}</div><div class="tile">Spent ${lab}<b class="o">${fm(s.o)}</b></div><div class="tile">Received ${lab}<b class="i">${fm(s.i)}</b></div><div class="tile">Net change ${lab}<b>${net>0?'+':net<0?'−':''}${fm(Math.abs(net))}</b></div></div>
<div class="card"><h3>${mfn(mo)} summary</h3><div class="g4"><div class="tile">Total expenses<b class="o">${fm(mS.o)}</b><small>${mS.no} debits</small></div><div class="tile">Total income<b class="i">${fm(mS.i)}</b><small>${mS.ni} credits</small></div><div class="tile">Net savings<b>${mS.i-mS.o<0?'−':''}${fm(Math.abs(R2(mS.i-mS.o)))}</b><small>${mS.i-mS.o<0?'spent more than received':'received minus spent'}</small></div><div class="tile">Average daily spend<b>${fm(mS.o/Math.max(1,mS.days))}</b><small>over ${mS.days} day${mS.days==1?'':'s'}</small></div></div><div class="row" style="margin-top:6px"><button onclick="BP.mm(-1)" aria-label="Previous month">‹</button><input type="month" value="${mo}" max="${today().slice(0,7)}" onchange="BP.mpick(this.value)" aria-label="Choose month"><button onclick="BP.mm(1)" aria-label="Next month" ${mo>=today().slice(0,7)?'disabled':''}>›</button></div></div>
<div class="card"><h3>Add transactions</h3><small>BloomDaily can’t see your bank or UPI app. It only shows payments that you import or add. Upload your statement exactly as you downloaded it: PDF, CSV or Excel from Google Pay, PhonePe, Paytm, SuperPay or your bank. No reformatting needed.</small>
<div class="dz" ondragover="event.preventDefault();this.classList.add('dz-on')" ondragleave="this.classList.remove('dz-on')" ondrop="BMdrop(event)"><b>Drag &amp; drop your statements here</b><br><small>PDF, CSV or Excel · you can choose several at once</small><div class="row" style="justify-content:center;margin-top:8px"><label class="pr upl">Choose files<input type="file" multiple accept=".pdf,.csv,.xlsx,.xls,.txt,.tsv,application/pdf,text/csv" hidden onchange="BP.files(this.files);this.value=''"></label><button onclick="BP.add()">＋ Add manually</button><button onclick="BP.ob()">Set opening balance</button></div><small>On a phone, choose one statement at a time. If your browser restarts while picking a file, close other apps and try again.</small></div>
<details><summary>Paste bank / UPI SMS messages</summary><textarea id="tsms" placeholder="Paste one or many messages, separated by a blank line"></textarea><button class="pr" onclick="BP.sms()">Read messages</button></details></div>
<div class="card"><div class="row"><input id="bs" type="search" placeholder="Search recipient, description, amount or date" value="${esc(F.q)}" oninput="BP.fq('q',this.value)" style="flex:1" aria-label="Search"><select onchange="BP.fq('k',this.value)" aria-label="Debit or credit"><option value="">Debit &amp; credit</option><option value="out" ${F.k=='out'?'selected':''}>Debit (spent)</option><option value="in" ${F.k=='in'?'selected':''}>Credit (received)</option></select><input type="date" value="${F.from}" onchange="BP.fq('from',this.value)" aria-label="From date"><input type="date" value="${F.to}" onchange="BP.fq('to',this.value)" aria-label="To date"><button onclick="BP.fclear()">Clear</button><select onchange="BP.fq('c',this.value)" aria-label="Category"><option value="">All categories</option><option value="__none" ${F.c=='__none'?'selected':''}>No category</option>${cs.map(c=>`<option ${F.c==c?'selected':''}>${esc(c)}</option>`).join('')}</select></div></div>${filt(LG)}
${hasAny?'':'<div class="card" style="text-align:center"><h3>No transactions yet</h3><p>Upload a statement or paste a payment SMS to see your history, balances and charts here.</p></div>'}
${daySec(LG,sd)}
<div class="card"><h3>Spending vs income by day</h3><div class="row"><input type="date" value="${from}" onchange="BP.rg('f',this.value)" aria-label="From"><span>to</span><input type="date" value="${to}" onchange="BP.rg('t',this.value)" aria-label="To"></div><small><span style="color:#d98aa6">■</span> Money out &nbsp;<span style="color:#a58bd1">■</span> Money in. Tap a bar to see its transactions.</small>${barSvg(dItems,i=>`'d','${i.id}'`)}</div>
<div class="card"><h3>Spending by category · ${mfn(mo)}</h3>${cl.map(([k,v])=>{const i=cs.indexOf(k);return `<div class="row" style="cursor:pointer" onclick="BP.dr('c','${mo}',${k===''?-1:i})" role="button" tabindex="0"><span style="width:105px;font-size:.85rem">${esc(k||'Uncategorised')}</span><div class="pb" style="flex:1"><i style="width:${v/cmx*100}%"></i></div><b style="font-size:.85rem">${fm(v)}</b></div>`}).join('')||'<small>No spending in this month.</small>'}</div>
<div class="card"><h3>Money out vs in, month by month</h3>${barSvg(mI,i=>`'m','${i.id}'`)}</div>
<div class="card"><h3>Where your money goes, month by month</h3><small>Tap a coloured part to see those transactions.</small>${m6.map(m=>{const rows=catAll.map(c=>[c,LG.L.filter(t=>t.out&&t.type!='sv'&&(t.cat||'')==c&&t.d.startsWith(m)).reduce((a,t)=>a+t.out,0)]).filter(x=>x[1]>0),tot=rows.reduce((a,x)=>a+x[1],0);
 return `<div class="row"><span style="width:62px;font-size:.8rem">${MFN[+m.slice(5)-1].slice(0,3)} ${m.slice(2,4)}</span><div style="flex:1;display:flex;height:20px;border-radius:6px;overflow:hidden;background:#f6eef2;width:${Math.max(8,tot/mx6*100)}%;max-width:100%">${rows.map(([c,v])=>`<span title="${esc(c||'Uncategorised')} ${fm(v)}" style="width:${v/tot*100}%;background:${PAL[(cs.indexOf(c)+PAL.length)%PAL.length]||'#ccc'};cursor:pointer" onclick="BP.dr('m','${m}',${c===''?-1:cs.indexOf(c)})"></span>`).join('')}</div><b style="font-size:.8rem">${fm(tot)}</b></div>`}).join('')}<div class="chips">${catAll.map(c=>`<span class="chip" style="border-left:8px solid ${PAL[(cs.indexOf(c)+PAL.length)%PAL.length]}">${esc(c||'Uncategorised')}</span>`).join('')}</div></div>
${drill(LG)}
<div class="card"><h3>Daily history</h3><div class="row"><button onclick="BP.mm(-1)" aria-label="Previous month">‹</button><b>${mfn(mo)}</b><button onclick="BP.mm(1)" aria-label="Next month" ${mo>=today().slice(0,7)?'disabled':''}>›</button><button onclick="BP.mm(0)">This month</button></div><small>Every date in an imported statement period is listed, even with no transactions.</small></div>
${days.filter(d=>d!=sd).map(d=>daySec(LG,d)).join('')||(days.length?'':'<div class="card"><small>No days to show in this month.</small></div>')}`};
B.add=()=>{ed={id:null};drawEd()};
B.imp=B.file;
GR_fix();function GR_fix(){const g=GR.find(x=>x[0]=='Money');g[1]='tx';g[2]=['tx','spend','save']}TL.tx='Money Tracker';
const css=document.createElement('style');css.textContent=`.dz{border:2px dashed #e3c6d4;border-radius:16px;padding:18px;text-align:center;background:#fdf7fa;transition:.2s}.dz-on{background:#f6e9f1;border-color:#c78bb5}#prg{position:fixed;inset:0;z-index:170;background:#35293a99;display:grid;place-items:center;padding:14px}.okb,.warnb{padding:7px 10px;border-radius:10px;margin:4px 0;font-size:.85rem}.okb{background:#eaf6ee;color:#2d6a48}.warnb{background:#fff3e0;color:#8a5a14}.txb.wide{max-width:960px}#imp,#edm{position:fixed;inset:0;z-index:160;background:#35293a99;display:grid;place-items:center;padding:12px;overflow:auto}.mtw{overflow-x:auto;-webkit-overflow-scrolling:touch}.mt{border-collapse:collapse;width:100%;min-width:640px;font-size:.84rem}.mt th{position:sticky;top:0;text-align:left;font-weight:600;color:#8a5a73;padding:6px 6px;border-bottom:1px solid #eadbe2;background:var(--card);white-space:nowrap}.mt td{padding:6px;border-bottom:1px solid #f3e8ee;vertical-align:top}.mt input,.mt select{font:inherit;padding:4px 6px;border:1px solid #eadbe2;border-radius:8px;background:transparent;color:inherit;max-width:190px}.mt .o{color:#b24a6f;font-weight:600;white-space:nowrap}.mt .i{color:#7a5ab5;font-weight:600;white-space:nowrap}.mt .b{white-space:nowrap}.mt tr.hdr td{background:#f6eef2;font-weight:600}.st-check td{background:#fff6ea}.st-dup td{opacity:.55}.day .bl,.day .sm{display:flex;flex-wrap:wrap;gap:6px 18px;margin:6px 0}.day .sm span{background:#f9f1f5;border-radius:10px;padding:5px 10px}.eg{display:grid;grid-template-columns:1fr 1fr;gap:8px}.eg label{display:grid;gap:3px;font-size:.8rem}.eg .w{grid-column:1/-1}.eg input,.eg select{font:inherit;padding:8px;border:1px solid #eadbe2;border-radius:10px;background:transparent;color:inherit}.upl{display:inline-block;padding:9px 16px;border-radius:12px;cursor:pointer}.g4 .tile .o{color:#b24a6f}.g4 .tile .i{color:#7a5ab5}@media(max-width:560px){.g4{grid-template-columns:1fr 1fr}.eg{grid-template-columns:1fr}}`;document.head.appendChild(css);

/* ===================== SUPABASE SYNC (bloom_transactions, RLS) ===================== */
const SY=window.BMsync={tbl:true,on(){return !!(window.BPC&&BPC.on()&&this.tbl)},
 row(t,uid){return{user_id:uid,id:t.id,dedupe_key:t.k||t.id,txn_date:t.d,txn_time:t.tm||null,description:t.desc,upi_id:t.upi||null,reference:t.ref||null,amount_out:t.out,amount_in:t.in,balance:t.bal,purpose:t.why||'',category:t.cat||'',category_source:t.cs||'',status:t.st,kind:t.type,source:t.src||'',statement_id:t.stm||null,seq:t.seq||0,deleted:!!(t.del||t.st=='del'),updated_at:t.u}},
 from(r){const t={id:r.id,k:r.dedupe_key,d:r.txn_date,tm:r.txn_time||'',desc:r.description||'',upi:r.upi_id||'',ref:r.reference||'',out:+r.amount_out,in:+r.amount_in,bal:r.balance==null?null:+r.balance,why:r.purpose||'',cat:r.category||'',cs:r.category_source||'',st:r.status||'auto',type:r.kind||'sp',src:r.source||'',stm:r.statement_id||'',seq:r.seq||0,u:r.updated_at,del:!!r.deleted};t.amt=t.out||t.in;t.note='';if(t.del)t.st='del';return t},
 async push(){if(!this.on())return;const since=localStorage.getItem('bm_sp')||'',L=TXN().filter(t=>t.u>since).sort((a,b)=>a.u<b.u?-1:1);if(!L.length)return;const uid=BPC.uid();
  try{for(let i=0;i<L.length;i+=300){const ch=L.slice(i,i+300);await BPC.q('POST','bloom_transactions','?on_conflict=user_id,id',ch.map(t=>this.row(t,uid)),{Prefer:'resolution=merge-duplicates,return=minimal'});localStorage.setItem('bm_sp',ch[ch.length-1].u)}this.msg='Transactions synced ✓'}
  catch(e){if(/404|PGRST205|42P01/.test(e.message)){this.tbl=false;this.msg='Run the updated supabase_setup.sql to sync transactions'}else this.msg='⚠ '+e.message}const s=q('#sv');if(s&&this.msg)s.textContent=this.msg},
 async pull(){if(!this.on())return;let since=localStorage.getItem('bm_pl')||'',n=0;try{for(;;){const rows=await BPC.q('GET','bloom_transactions',`?select=*&updated_at=gt.${encodeURIComponent(since||'1970-01-01T00:00:00Z')}&order=updated_at.asc&limit=1000`);if(!rows||!rows.length)break;
   rows.forEach(r=>{const l=TXA().find(t=>t.id==r.id);if(!l)TXA().push(this.from(r));else if(r.updated_at>(nt(l).u||'')){Object.assign(l,this.from(r))}});since=rows[rows.length-1].updated_at;n+=rows.length;if(rows.length<1000)break}
  localStorage.setItem('bm_pl',since);if(n){localStorage.setItem('bloomdaily_v1',JSON.stringify(D));render()}}catch(e){if(/404|PGRST205|42P01/.test(e.message))this.tbl=false}}};
let sp;const _sv=save;save=function(){_sv();clearTimeout(sp);sp=setTimeout(()=>SY.push(),3000)};
window.BMstate={F,set:(k,v)=>{if(k=='mmo')mmo=v;if(k=='sd')sd=v;if(k=='dr')dr=v}};
window.BMparse={fp,ocrScale,SY:null,pdate,ptime,pnum,fromTable,fromLines,fromSms,chrono,resolveDirs,readXlsx,parseFile,suggest,keyOf,startPreview:r=>startPreview(r,'test'),ledger,imp:()=>imp,MN,pdfLines,readPdf,csv,TXN};
setTimeout(()=>{try{render()}catch(e){}},1100);
})();
