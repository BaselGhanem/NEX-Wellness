import {makeHistoricalSalesPlan,commitHistoricalSales} from './nex-historical-sales.mjs?v=1';
import {loadLiveDataset} from './nex-live-data.mjs?v=7';
// Immutable source evidence; a separate owner-approved adoption can add
// reporting sales only, without creating operational orders, stock or finance.
export const ARCHIVE='migrationReview';
export const kinds=Object.freeze({'trade-order':'Trade order lines','online-order':'Online order headers','online-line':'Online order lines','gift-sample':'Gift / sample lines','field-plan':'Dated field routes','field-plan-template':'Master plan reference','territory':'Territory references','stock-snapshot':'Stock snapshot references','rep-order-reference':'Representative order references'});
const require=(ok,message)=>{if(!ok)throw Error(message)};
const manager=cloud=>require(cloud.isLive()&&cloud.identity()?.role==='country'&&cloud.identity()?.uid&&cloud.identity()?.email?.toLowerCase()==='baselghanem21@gmail.com','Workspace owner live access required');
const object=x=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
const fields=['id','kind','sourceFile','sourceSheet','sourceRow','data'];
const validText=(x,max)=>typeof x==='string'&&x.trim().length>0&&x.length<=max;
const canonical=x=>JSON.stringify(Object.fromEntries(Object.entries(x).sort(([a],[b])=>a<b?-1:a>b?1:0)));
function normalize(x){
 require(object(x)&&Object.keys(x).sort().join(',')===fields.slice().sort().join(','),'Invalid source record envelope');
 require(/^NX-ARCH-[0-9a-f]{20}$/.test(x.id)&&Object.hasOwn(kinds,x.kind),'Invalid stable archive ID or kind');
 require(validText(x.sourceFile,160)&&validText(x.sourceSheet,160)&&validText(x.sourceRow,80),'Source provenance required');
 require(object(x.data)&&Object.keys(x.data).length>0&&Object.keys(x.data).length<=80,'Invalid source fields');
 for(const [key,value] of Object.entries(x.data))require(validText(key,120)&&!['__proto__','prototype','constructor'].includes(key)&&!/^(password|passcode|accessToken|refreshToken|idToken|privateKey|apiSecret)$/i.test(key)&&typeof value==='string'&&value.length<=4000,'Invalid or sensitive source field');
 const payload=canonical(x.data);require(new TextEncoder().encode(payload).length<=12000,'Source line too large');
 return {id:x.id,kind:x.kind,sourceFile:x.sourceFile,sourceSheet:x.sourceSheet,sourceRow:x.sourceRow,payload};
}
export function makeArchivePlan(input,existing=[]){
 let rows;require(typeof input==='string'&&new TextEncoder().encode(input).length<=2_000_000,'Maximum archive file size 2 MB');
 try{rows=JSON.parse(input.replace(/^\uFEFF/,''));}catch{throw Error('Invalid JSON source file')}
 require(Array.isArray(rows)&&rows.length>0&&rows.length<=1000,'Import 1–1000 source rows per file');
 const known=new Map(existing.map(r=>[r.id,canonical(r)])),seen=new Set(),records=[];let unchanged=0;
 for(const x of rows){const r=normalize(x);require(!seen.has(r.id),'Duplicate archive ID in file: '+r.id);seen.add(r.id);
  if(known.has(r.id)){require(known.get(r.id)===canonical(r),'Existing archive evidence differs: '+r.id);unchanged++;}else records.push(r);
 }
 return {records,unchanged,total:rows.length};
}
export async function saveArchive(cloud,plan){
 manager(cloud);require(plan&&Array.isArray(plan.records)&&plan.records.length<=1000,'Run source validation first');
 let saved=0;
 for(let i=0;i<plan.records.length;i+=40){
  const chunk=plan.records.slice(i,i+40);
  saved+=await cloud.transaction(async tx=>{
   const existing=await Promise.all(chunk.map(r=>tx.get(ARCHIVE,r.id)));
   const missing=[];
   chunk.forEach((r,n)=>{if(existing[n])require(canonical(existing[n])===canonical(r),'Archive conflict: '+r.id);else missing.push(r)});
   for(const r of missing)tx.put(ARCHIVE,r.id,r);
   return missing.length;
  });
 }
 return saved;
}
const e=x=>String(x??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const decode=r=>{try{return JSON.parse(r.payload)}catch{return {invalid_source_payload:'Unreadable source payload; no operational action permitted'}}};
const summary=d=>d.pharmacy_name||d.customer||d.customer_source||d.recipient_name||d.proposed_recipient||d.product||d.name||d.product_source||d.area_source||d.territory||d.product_id||'Source reference';
const note=d=>d.customer_match_status||d.migration_status||d.posting_status||d.review_status||d.classification||d.status||'Source evidence only';
export function mountMigrationReview(root,{cloud=globalThis.NexCloud}={}){
 try{manager(cloud)}catch(err){root.textContent=err.message;return}
 let rows=[],plan=null,historical=null,busy=false,page=1;const q=id=>root.querySelector('[data-archive="'+id+'"]');
 root.innerHTML=`<div class="nf nx-archive"><header class="nf-head"><h1>Historical migration review</h1><p>Private source archive · workspace owner only</p></header>
 <section class="nf-card" style="border-inline-start:4px solid #099999"><h2>Review before operational adoption</h2><p>Imported source evidence is read-only and is not posted to sales, inventory, targets, receivables or visits. Reference copies and delivered online orders must not create duplicate transactions.</p><div class="nf-grid" data-archive="counts"></div></section>
 <section class="nf-card"><h2>Source records</h2><div class="nf-grid"><label>Type<select data-archive="kind"><option value="">All source types</option>${Object.entries(kinds).map(([k,v])=>'<option value="'+e(k)+'">'+e(v)+'</option>').join('')}</select></label><label>Search all source fields<input data-archive="search" type="search" placeholder="Name, product, representative, reference…"></label></div><p role="status" data-archive="results"></p><div data-archive="list" class="nf-list"></div><div class="nf-inline"><button type="button" class="button ghost" data-archive="prev">Previous</button><button type="button" class="button ghost" data-archive="next">Next</button><button type="button" class="button ghost" data-archive="refresh">Refresh</button></div></section>
 <section class="nf-card"><h2>Import source evidence</h2><p>Upload a prepared JSON archive (maximum 1000 rows / 2 MB). Duplicate IDs are checked, and existing evidence is never overwritten.</p><label>Private JSON file<input type="file" accept=".json,application/json" data-archive="file"></label><label>Or paste JSON<textarea data-archive="text" rows="3" spellcheck="false" placeholder="Paste source evidence here"></textarea></label><div class="nf-inline"><button type="button" class="button ghost" data-archive="validate">Validate without saving</button><button type="button" class="button primary" data-archive="save" disabled>Save source evidence</button></div><p role="status" data-archive="status" style="white-space:pre-wrap"></p></section><section class="nf-card"><h2>Adopt confirmed historical invoices into sales reporting</h2><p>Upload a private archive-ID manifest with the confirmed invoiced lines and online shipping basis. Records are immutable in Sales; no live orders, stock, cost, customer balance, receipt, or payment entries are created. Clinic sales do not count as pharmacy coverage. Do not re-dispatch these historical invoices.</p><label>Private manifest <input type="file" accept=".json,application/json" data-archive="hist-file"></label><label>Or paste manifest <textarea data-archive="hist-text" rows="3" spellcheck="false"></textarea></label><div class="nf-inline"><button type="button" class="button ghost" data-archive="hist-check">Validate historical sales</button><button type="button" class="button primary" data-archive="hist-save" disabled>Adopt invoiced sales</button></div><p role="status" data-archive="hist-status" style="white-space:pre-wrap"></p></section></div>`;
 const lock=v=>{busy=v;for(const id of ['file','text','validate','refresh','hist-file','hist-text','hist-check'])q(id).disabled=v;q('save').disabled=v||!plan?.records.length;q('hist-save').disabled=v||!!historical?.errors.length||!(historical?.records.length||historical?.referenceGuards.length)};
 const draw=()=>{const kind=q('kind').value,search=q('search').value.trim().toLowerCase(),filtered=rows.filter(r=>(!kind||r.kind===kind)&&(!search||[r.sourceFile,r.sourceSheet,r.sourceRow,r.payload].join(' ').toLowerCase().includes(search)));
  const size=30, pages=Math.max(1,Math.ceil(filtered.length/size));page=Math.min(page,pages);
  q('results').textContent=filtered.length+' source records · page '+page+' / '+pages;
  q('prev').disabled=page<=1;q('next').disabled=page>=pages;
  q('list').innerHTML=filtered.slice((page-1)*size,page*size).map(r=>{const d=decode(r);return '<article class="nf-entry" style="overflow-wrap:anywhere"><strong dir="auto">'+e(summary(d))+'</strong><small>'+e(kinds[r.kind]||r.kind)+' · '+e(r.sourceFile)+' / '+e(r.sourceSheet)+' / row '+e(r.sourceRow)+'</small><p dir="auto">'+e(note(d))+'</p><details><summary>Review source details</summary><dl style="display:grid;gap:4px;overflow-wrap:anywhere">'+Object.entries(d).map(([k,v])=>'<dt><small>'+e(k.replace(/_/g,' '))+'</small></dt><dd dir="auto" style="margin:0 0 8px">'+e(v||'—')+'</dd>').join('')+'</dl></details></article>'}).join('')||'<p>No matching source evidence.</p>';
 };
 const reload=async()=>{manager(cloud);rows=await cloud.list(ARCHIVE);const counts=Object.fromEntries(Object.keys(kinds).map(k=>[k,rows.filter(r=>r.kind===k).length]));q('counts').innerHTML='<article class="nf-entry"><small>Total source records</small><strong>'+rows.length+'</strong></article>'+Object.entries(counts).map(([k,v])=>'<article class="nf-entry"><small>'+e(kinds[k])+'</small><strong>'+v+'</strong></article>').join('');draw()};
 const reset=()=>{plan=null;q('save').disabled=true;q('status').textContent=''};
 q('text').oninput=reset;q('file').onchange=()=>{q('text').value='';reset()};
 q('kind').onchange=q('search').oninput=()=>{page=1;draw()};q('prev').onclick=()=>{page--;draw()};q('next').onclick=()=>{page++;draw()};
 q('refresh').onclick=async()=>{lock(true);try{await reload();reset();histReset()}catch(err){q('status').textContent=err.message}finally{lock(false)}};
 q('validate').onclick=async()=>{lock(true);reset();try{const f=q('file').files[0];require(!f||f.size<=2_000_000,'File too large');await reload();plan=makeArchivePlan(q('text').value.trim()||await f?.text()||'',rows);q('status').textContent='Validated: '+plan.total+' · '+plan.records.length+' new · '+plan.unchanged+' already saved. No business postings.'}catch(err){q('status').textContent=err.message}finally{lock(false)}};
 q('save').onclick=async()=>{if(busy||!plan)return;lock(true);try{const saved=await saveArchive(cloud,plan);await reload();q('status').textContent='Saved '+saved+' source records. '+rows.length+' total in the private archive. No business postings.';plan=null;q('file').value='';q('text').value=''}catch(err){q('status').textContent='Import interrupted. Revalidate to resume safely. '+err.message;plan=null}finally{lock(false)}};
 const histReset=()=>{historical=null;q('hist-save').disabled=true;q('hist-status').textContent=''};
 q('hist-text').oninput=histReset;q('hist-file').onchange=()=>{q('hist-text').value='';histReset()};
 q('hist-check').onclick=async()=>{if(busy)return;histReset();lock(true);q('hist-status').textContent='Validating private history against current cloud evidence…';try{const f=q('hist-file').files[0];require(!f||f.size<=2_000_000,'Manifest too large');await reload();const dataset=await loadLiveDataset(cloud);const existing=await cloud.list('sales');dataset.existingOnlineRefs=await cloud.list('onlineRefs');historical=makeHistoricalSalesPlan(q('hist-text').value.trim()||await f?.text()||'',dataset,rows,existing);const st=historical.stats;const j=v=>'JOD '+(v/1000).toFixed(3);q('hist-status').textContent=historical.errors.length?historical.errors.join('\n'):[historical.records.length+' new · '+historical.skip+' already adopted','Trade: '+st.tradeLines+' lines ('+st.clinicLines+' clinic), '+st.tradeUnits+' sold units, '+st.tradeBonus+' bonus · '+j(st.tradeFils),'Online: '+st.onlineOrders+' orders, '+st.onlineLines+' lines, '+st.onlineUnits+' units · billed '+j(st.onlineBilledFils)+' · shipping '+j(st.onlineShippingFils)+' · net goods '+j(st.onlineNetFils),'Total net merchandise: '+j(st.tradeFils+st.onlineNetFils),'No operational ledger entries. Verified online reference guards: '+historical.referenceGuards.length+' new.'].join('\n');}catch(err){historical=null;q('hist-status').textContent=err.message}finally{lock(false)}};
 q('hist-save').onclick=async()=>{if(busy||!historical||historical.errors.length)return;lock(true);try{const count=await commitHistoricalSales(cloud,historical);q('hist-status').textContent='Adopted '+count+' historical sale lines. No orders, stock, receipts or finance entries. Revalidate to confirm no duplicates.';historical=null;}catch(err){q('hist-status').textContent='Import stopped; revalidate to resume. '+err.message;historical=null;}finally{lock(false)}};
 lock(true);reload().catch(err=>q('status').textContent=err.message).finally(()=>lock(false));
}
