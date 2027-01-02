// FOC register: read-only projection of already-authorized sales, gift and visit records.
// A posted sales line is authoritative in live mode. Pending issues and external gifts
// are separate from issued NEX units; no inventory or financial writes are performed.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const day=v=>typeof v==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const integer=v=>typeof v==='number'&&Number.isSafeInteger(v);
const fmt=v=>v===null?'—':new Intl.NumberFormat('en-US',{maximumFractionDigits:0}).format(v);
const money=v=>'JOD '+(v/1000).toFixed(3);
const norm=v=>String(v??'').normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f]/g,'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').toLowerCase();
const kinds={bonus:'Order bonus',product:'Product gift',sample:'Visit sample',external:'External gift'};
export function focRows(ctx,gifts=[],visits=[]){
 const manager=['country','supervisor'].includes(ctx.role), own=ctx.rep||'';
 const allowed=r=>!!r&&(manager||!!own&&r===own);
 const entities=new Map([...(ctx.customers||[]),...(ctx.entities||[])].map(x=>[x.id,x]));
 const products=new Map((ctx.products||[]).map(p=>[p.id,p.name]));
 const repName=id=>(ctx.reps||[]).find(r=>r.id===id)?.name||({ 'CRM-GM':ctx.gmName||'GM','CRM-SUPERVISOR':ctx.supervisorName||'Supervisor','ONLINE':'Online channels' }[id])||id;
 const rows=[],seen=new Set(),sampleKeys=new Set();
 const add=(r,id)=>{if(!day(r.date)||!integer(r.qty)||!r.qty||!allowed(r.rep)||seen.has(id))return;seen.add(id);rows.push({...r,id,representative:repName(r.rep)});};
 const detail=(id,name,area)=>{const e=entities.get(id);return {recipient:name||e?.name||id||'Unspecified recipient',area:area||e?.area||'Unspecified area'};};
 if(ctx.salesAvailable!==false){
  for(const r of [...(ctx.salesRows||[]),...(!ctx.live?(ctx.postedRows||[]):[])]){
   if(!r||!integer(r.bonus)||!r.bonus||!allowed(r.repId)||(!ctx.onlineAllowed&&(r.repId==='ONLINE'||r.source==='website'||r.source==='instagram'||r.source==='historical-online')))continue;
   const key=r.sourceArchiveId?'archive:'+r.sourceArchiveId:r.id?'sale:'+r.id:'sale:'+JSON.stringify([r.orderRef,r.date,r.customerId,r.productId,r.repId,r.units,r.bonus,r.value]);
   add({kind:'bonus',rep:r.repId,date:r.date,qty:r.bonus,productId:r.productId||'',product:products.get(r.productId)||r.productId||'Unspecified product',...detail(r.customerId,r.customerName,r.area),status:r.bonus<0?'Return':'Posted',ref:r.orderRef||'Historical sales'},key);
  }
 }
 for(const v of visits){
  if(v?.archived||!v?.deliveredSample||!v.id)continue;
  const s=v.deliveredSample,rep=v.repId||v.rep;if(!allowed(rep)||!integer(s.qty)||s.qty<=0)continue;
  const status=v.sampleStockStatus==='issued'?'Issued':v.sampleStockStatus==='pending'?'Pending stock issue':'Recorded · issue unverified';
  sampleKeys.add(v.id+'|'+s.productId);
  add({kind:'sample',rep,date:v.date,qty:s.qty,productId:s.productId||'',product:products.get(s.productId)||s.name||s.productId,...detail(v.customerId,v.customerName,v.area),status,ref:v.id},'sample:'+v.id);
 }
 for(const g of gifts){
  if(!g?.id||!integer(g.qty)||g.qty<=0)continue;
  const rep=g.repId||g.owner,product=g.giftKind==='product',linked=visits.find(v=>v.id===g.visitId);
  // If a legacy duplicate links the same visit/product, use the actual sample record.
  if(product&&g.visitId&&sampleKeys.has(g.visitId+'|'+g.productId))continue;
  add({kind:product?'product':'external',rep,date:g.date,qty:g.qty,productId:product?g.productId||'':'',product:product?products.get(g.productId)||g.name||g.productId:g.name||'External gift',...detail(g.entityId,g.recipient,linked?.area||g.area),status:product?(g.stockStatus==='issued'?'Issued':g.stockStatus==='pending'?'Pending stock issue':'Recorded · issue unverified'):'Recorded',ref:g.visitId||'',costFils:!product&&integer(g.cost)&&g.cost>=0?g.cost*g.qty:null},'gift:'+g.id);
 }
 return rows.sort((a,b)=>b.date.localeCompare(a.date)||a.representative.localeCompare(b.representative)||a.id.localeCompare(b.id));
}
export function focFilter(rows,filter={}){
 const scoped=rows.filter(r=>(!filter.month||r.date.startsWith(filter.month))&&(!filter.rep||r.rep===filter.rep)&&(!filter.area||r.area===filter.area)&&(!filter.product||r.productId===filter.product)&&(!filter.kind||r.kind===filter.kind)&&(!filter.query||norm([r.recipient,r.product,r.area,r.representative,r.status,r.ref].join(' ')).includes(norm(filter.query.trim()))));
 return scoped;
}
export function focTotals(rows,salesAvailable=true){
 const bonus=rows.filter(r=>r.kind==='bonus').reduce((n,r)=>n+r.qty,0);
 const issued=rows.filter(r=>['product','sample'].includes(r.kind)&&r.status==='Issued').reduce((n,r)=>n+r.qty,0);
 const pending=rows.filter(r=>['product','sample'].includes(r.kind)&&r.status==='Pending stock issue').reduce((n,r)=>n+r.qty,0);
 const unverified=rows.filter(r=>['product','sample'].includes(r.kind)&&r.status==='Recorded · issue unverified').reduce((n,r)=>n+r.qty,0);
 const external=rows.filter(r=>r.kind==='external');
 return {bonus:salesAvailable?bonus:null,issued,total:salesAvailable?bonus+issued:null,pending,unverified,external:external.reduce((n,r)=>n+r.qty,0),cost:external.reduce((n,r)=>n+(r.costFils||0),0),unknownCost:external.filter(r=>r.costFils===null).length};
}
const opts=(values,selected,placeholder)=>'<option value="">'+esc(placeholder)+'</option>'+values.map(([id,label])=>'<option value="'+esc(id)+'"'+(id===selected?' selected':'')+'>'+esc(label)+'</option>').join('');
const field=(name,markup)=>'<label class="field"><span>'+esc(name)+'</span>'+markup+'</label>';
const facet=(rows,key,label=key)=>[...new Map(rows.map(r=>[r[key],r[label]]).filter(([v])=>v)).entries()].sort((a,b)=>String(a[1]).localeCompare(String(b[1]),'en'));
const card=(label,value,sub)=>'<div class="nx-foc-kpi"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(sub)+'</small></div>';
export function mountFoc(root,{context,gifts,visits,month,state}){
 if(!root)return;
 const ctx=context(),rows=focRows(ctx,gifts,visits),manager=['country','supervisor'].includes(ctx.role);
 const data=()=>focFilter(rows,{...state,month:state.allMonths?'':month});
 const select=(label,key,values,placeholder)=>field(label,'<select data-foc-filter="'+key+'">'+opts(values,state[key],placeholder)+'</select>');
 function draw(){
  const period=focFilter(rows,{month:state.allMonths?'':month});
  const reps=facet(period,'rep','representative');if(state.rep&&!reps.some(x=>x[0]===state.rep))state.rep='';
  const scoped=focFilter(period,{rep:state.rep}),areas=facet(scoped,'area');if(state.area&&!areas.some(x=>x[0]===state.area))state.area='';
  const products=facet(focFilter(scoped,{area:state.area}),'productId','product');if(state.product&&!products.some(x=>x[0]===state.product))state.product='';
  root.innerHTML='<section class="nf-card nx-foc-register"><header class="nx-foc-heading"><div><small>COMMERCIAL · FREE OF CHARGE</small><h2>FOC register</h2><p>'+esc(manager?'Team-wide view of posted order bonus, gifts and visit samples.':'Your own posted order bonus, gifts and visit samples.')+'</p></div><span class="nx-foc-scope">'+esc(manager?'Team view':'My territory')+'</span></header><div data-foc-metrics></div><div class="nx-foc-filters">'+field('Month','<input data-field-month type="month" value="'+esc(month)+'" '+(state.allMonths?'disabled':'')+'>')+(manager?select('Representative','rep',reps,'All reps'):'')+select('Area','area',areas,'All areas')+select('Product','product',products,'All products')+select('FOC type','kind',Object.entries(kinds),'All types')+field('Find recipient / reference','<input type="search" data-foc-query placeholder="Name, product, order…" value="'+esc(state.query||'')+'" dir="auto">')+'</div><div class="nx-foc-toolbar"><button type="button" class="button ghost" data-foc-all aria-pressed="'+!!state.allMonths+'">'+(state.allMonths?'Use selected month':'All months')+'</button><button type="button" class="button ghost" data-foc-reset>Reset filters</button></div><div data-foc-results></div></section>';
  results();
 }
 function results(){
  const subset=data(),t=focTotals(subset,ctx.salesAvailable!==false),limit=state.limit||30;
  const items=subset.slice(0,limit).map(r=>'<li class="nx-foc-row"><div class="nx-foc-main"><span class="nx-foc-type" data-kind="'+esc(r.kind)+'">'+esc(kinds[r.kind])+'</span><strong dir="auto">'+esc(r.recipient)+'</strong><span dir="auto">'+esc(r.product)+'</span></div><div class="nx-foc-meta"><span>'+esc(r.date)+'</span><span dir="auto">'+esc(r.representative)+'</span><span dir="auto">'+esc(r.area)+'</span><small dir="auto">'+esc(r.ref||'No linked reference')+'</small></div><div class="nx-foc-quantity"><strong>'+fmt(r.qty)+'</strong><span>'+esc(r.status)+'</span>'+(r.costFils!==undefined&&r.costFils!==null?'<small>'+money(r.costFils)+'</small>':'')+'</div></li>').join('');
  root.querySelector('[data-foc-metrics]').innerHTML='<div class="nx-foc-metrics">'+card('Net NEX FOC units',fmt(t.total),'Net order bonus + confirmed product issues')+card('Order bonus',fmt(t.bonus),'Posted sales less bonus returns')+card('Issued gifts & samples',fmt(t.issued),'Warehouse-confirmed only')+card('Pending / unverified',fmt(t.pending+t.unverified),fmt(t.pending)+' pending · '+fmt(t.unverified)+' unverified')+card('External gifts',fmt(t.external),money(t.cost)+' recorded cost'+(t.unknownCost?' · some costs unknown':''))+'</div>';
  root.querySelector('[data-foc-results]').innerHTML=(ctx.salesAvailable===false?'<p class="nx-foc-note">Sales access is unavailable; bonus totals are not assumed.</p>':'')+'<p class="nx-foc-note">Only posted sales and registered gifts / samples are included. Historical archive entries not adopted into these records are not assumed. Pending issues and purchased gifts do not increase NEX FOC units.</p><div class="nx-foc-list-head"><h3>FOC details</h3><span>'+fmt(subset.length)+' records</span></div>'+(items?'<ul class="nx-foc-list">'+items+'</ul>':'<p class="nf-muted">No records match this selection.</p>')+(subset.length>limit?'<button type="button" class="button ghost" data-foc-more>Show more ('+fmt(subset.length-limit)+' remaining)</button>':'');
 }
 root.onchange=e=>{const k=e.target.dataset.focFilter;if(!k)return;state[k]=e.target.value;if(k==='rep'){state.area='';state.product=''}if(k==='area')state.product='';state.limit=30;draw();};
 root.oninput=e=>{if(!e.target.hasAttribute('data-foc-query'))return;state.query=e.target.value;state.limit=30;results();};
 root.onclick=e=>{if(e.target.closest('[data-foc-all]')){state.allMonths=!state.allMonths;state.limit=30;draw();}if(e.target.closest('[data-foc-reset]')){Object.assign(state,{rep:'',area:'',product:'',kind:'',query:'',allMonths:false,limit:30});draw();}if(e.target.closest('[data-foc-more]')){state.limit=(state.limit||30)+30;results();}};
 draw();
}
