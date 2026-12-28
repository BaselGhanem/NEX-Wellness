// Private archive-backed reporting adoption only; never creates operational
// orders, stock movements, cost postings, receipts, or customer balances.
const ensure=(ok,msg)=>{if(!ok)throw Error(msg)};
const stable=o=>JSON.stringify(Object.fromEntries(Object.keys(o).sort().map(k=>[k,o[k]])));
const idOK=s=>typeof s==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,99}$/.test(s);
const archiveID=s=>typeof s==='string'&&/^NX-ARCH-[0-9a-f]{20}$/.test(s);
const text=v=>String(v??'').trim();
const name=v=>text(v).normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}]/gu,'');
const dayOK=v=>/^20\d{2}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const sourceDate=s=>{const m=/^(\d{1,2})\/(\d{1,2})\/(20\d{2})$/.exec(text(s));return m?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'):''};
const n=v=>{ensure(/^-?\d+(\.\d+)?$/.test(text(v)),'Invalid source number');const x=Number(v);ensure(Number.isFinite(x)&&Math.abs(x)<1e9,'Out-of-range source number');return x};
const fils=v=>Math.round(n(v)*1000);
const qty=v=>{const x=n(v);ensure(Number.isSafeInteger(x)&&x>=0&&x<=999999,'Invalid source quantity');return x};
const safeId=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(x).normalize('NFKC')))),b=>b.toString(16).padStart(2,'0')).join('');
const owner=cloud=>cloud.identity()?.role==='country'&&cloud.identity()?.email?.toLowerCase()==='baselghanem21@gmail.com';
const decode=r=>{let x;try{x=r.payload===undefined?r.data:JSON.parse(r.payload);}catch{throw Error('Unreadable source evidence '+r.id)}ensure(x&&typeof x==='object'&&!Array.isArray(x),'Invalid source evidence '+r.id);return x};
const oldCompare=(row,prior)=>{ensure(stable(Object.fromEntries(Object.keys(row).map(k=>[k,prior[k]])))===stable(row),'Conflicting historical ID '+row.id);};
const allocate=(total,weights)=>{
 const sum=weights.reduce((a,b)=>a+b,0);ensure(sum>0&&total>=0&&total<=sum,'Invalid merchandise total');
 const parts=weights.map((w,i)=>({i,base:Math.floor(total*w/sum),remainder:(total*w)%sum}));
 let unallocated=total-parts.reduce((a,b)=>a+b.base,0);
 parts.sort((a,b)=>b.remainder-a.remainder||a.i-b.i);
 for(let i=0;i<unallocated;i++)parts[i].base++;
 return parts.sort((a,b)=>a.i-b.i).map(x=>x.base);
};
const base=(d,a,date,cid,rep,units,bonus,v,unit)=>{ensure(idOK(d.id)&&idOK(d.product_id),'Invalid stable source/product ID');return {id:d.id,date,year:Number(date.slice(0,4)),customerId:cid,productId:d.product_id,repId:rep,units,bonus,value:v/1000,orderRef:'',historical:true,sourceArchiveId:a.id,sourceUnitPriceFils:unit,sourceBonusSpecified:text(d.bonus??d.bonus_source)!==''};};
const statuses=new Set(['clear normalized name','confirmed matching entity','explicit new pharmacy from master; ready after creation','clinic type; trade support needed','non-pharmacy source; trade support needed','confirmed doctor; trade eligibility still pending','clear variant; same rep and area']);
// Manifest references immutable archive by document ID. All trade amounts are
// derived from archive evidence, while online merchandise is allocated at fils
// precision after subtracting recorded or formula-attested shipping.
export function makeHistoricalSalesPlan(input,dataset,archive=[],existing=[]){
 const plan={kind:'historicalSales',records:[],skip:0,preserved:0,errors:[],referenceGuards:[],stats:{tradeLines:0,clinicLines:0,tradeUnits:0,tradeBonus:0,tradeFils:0,onlineLines:0,onlineOrders:0,onlineUnits:0,onlineBonus:0,onlineGrossFils:0,onlineBilledFils:0,onlineShippingFils:0,onlineNetFils:0}};
 try{
  ensure(typeof input==='string'&&new TextEncoder().encode(input).length<=2_000_000,'Historical manifest must be under 2 MB');
  const x=JSON.parse(input.replace(/^\uFEFF/,''));
  ensure(x&&Object.keys(x).sort().join(',')==='archiveIds,confirmedInvoiced,onlineShipping,version'&&x.version===1&&x.confirmedInvoiced===true,'Version 1 and explicit invoiced-history confirmation required');
  ensure(Array.isArray(x.archiveIds)&&x.archiveIds.length>0&&x.archiveIds.length<=1000&&x.archiveIds.every(archiveID)&&new Set(x.archiveIds).size===x.archiveIds.length,'Unique archive document IDs required');
  ensure(x.onlineShipping&&typeof x.onlineShipping==='object'&&!Array.isArray(x.onlineShipping),'Online shipping basis required');
  const archived=new Map(archive.map(r=>[r.id,r])),selected=x.archiveIds.map(id=>{const r=archived.get(id);ensure(r&&r.id===id,'Missing archived evidence '+id);return {r,d:decode(r)};});
  const bySource=new Map(),byHeader=new Map(),online=new Map(),allLineIds=new Set(),allRefs=new Set(),rows=[];
  const entityMap=new Map((dataset.allEntities||dataset.entities||dataset.customers).map(e=>[e.id,e]));
  const repMap=new Map(dataset.reps.filter(r=>r.id!=='ONLINE').map(r=>[name(r.name),r.id]));
  const dateCheck=date=>ensure(dayOK(date)&&date<=dataset.asOf,'Invalid/future historical source date '+date);
  const push=row=>{ensure(!allLineIds.has(row.id),'Duplicate historical source line '+row.id);allLineIds.add(row.id);rows.push(row);};
  for(const {r,d} of selected){
   ensure(['trade-order','online-line','online-order'].includes(r.kind),'Only historical invoice evidence may be adopted');
   ensure(idOK(d.id)&&!bySource.has(d.id),'Invalid or duplicate source ID '+d.id);
   bySource.set(d.id,{r,d});
   if(r.kind==='online-order'){byHeader.set(d.id,{r,d});continue;}
   if(r.kind==='online-line'){const arr=online.get(d.order_id)||[];arr.push({r,d});online.set(d.order_id,arr);continue;}
   ensure(statuses.has(d.customer_match_status),'Unresolved customer match for source row '+r.sourceRow);
   ensure(dataset.products.some(p=>p.id===d.product_id),'Unknown source product '+r.sourceRow);
   const repId=repMap.get(name(d.representative));ensure(repId,'Unknown source representative '+r.sourceRow);
   let customer=entityMap.get(d.candidate_customerId);ensure(customer,'Missing matched customer '+r.sourceRow);
   if(customer.aliasOf){const canonical=entityMap.get(customer.aliasOf);ensure(canonical&&!canonical.aliasOf&&canonical.repId===customer.repId,'Invalid source customer alias '+r.sourceRow);customer=canonical;}
   ensure(['pharmacy','doctor','clinic'].includes(customer.type)&&customer.repId===repId&&customer.active!==false,'Mismatched or inactive customer '+r.sourceRow);
   const date=d.date_candidate;dateCheck(date);
   ensure(['source text DD/MM/YYYY','Excel day/month swapped candidate'].includes(d.date_method),'Unverified source date method '+r.sourceRow);
   if(d.date_method==='source text DD/MM/YYYY')ensure(sourceDate(d.date_source)===date,'Source date mismatch '+r.sourceRow);
   else {const m=/^(20\d{2})-(\d{2})-(\d{2})T/.exec(text(d.date_source));ensure(m&&m[1]+'-'+m[3]+'-'+m[2]===date,'Source date swap mismatch '+r.sourceRow);}
   ensure(/^NX-HIST-[0-9a-f]{16}$/.test(d.id),'Invalid historical trade line identifier');
   const units=qty(d.units),bonus=qty(d.bonus||'0'),unit=fils(d.trade_price_source),v=fils(d.value_source);
   ensure(unit>=0&&v===units*unit&&units+bonus>0,'Nonreconciling trade source price or quantity '+r.sourceRow);
   push({...base(d,r,date,customer.id,repId,units,bonus,v,unit),source:'historical-trade'});
   plan.stats.tradeLines++;if(customer.type!=='pharmacy')plan.stats.clinicLines++;plan.stats.tradeUnits+=units;plan.stats.tradeBonus+=bonus;plan.stats.tradeFils+=v;
  }
  ensure(Object.keys(x.onlineShipping).every(id=>byHeader.has(id)),'Shipping basis references unselected order');
  for(const [key,{r:header,d:h}] of byHeader){
   ensure(/^NX-ONLINE-HIST-[0-9a-f]{16}$/.test(key)&&h.status_source==='Delivered','Online order not confirmed delivered');
   const reference=text(h.order_reference_source);if(reference&&reference.toLowerCase()!=='instagram'){ensure(!allRefs.has(reference.toLowerCase()),'Duplicate external order reference '+reference);allRefs.add(reference.toLowerCase());const guards=['website','instagram'].map(source=>({source,reference,orderId:key,historical:true,sourceHeaderArchiveId:header.id}));for(const guard of guards){const found=(dataset.existingOnlineRefs||[]).find(z=>z.source===guard.source&&String(z.reference||'').toLowerCase()===reference.toLowerCase());if(found)ensure(found.historical===true&&found.orderId===key&&found.sourceHeaderArchiveId===header.id,'External online reference is already reserved by a different order');else plan.referenceGuards.push(guard);}}
   const lines=(online.get(key)||[]).sort((a,b)=>Number(a.r.sourceRow)-Number(b.r.sourceRow));
   const archivedLines=archive.filter(r=>r.kind==='online-line'&&decode(r).order_id===key);
   ensure(lines.length>0&&lines.length===archivedLines.length,'Online order must include all source lines '+key);
   const date=sourceDate(h.date_source);dateCheck(date);
   const gross=lines.map(({r,d})=>{ensure(d.order_id===key&&d.id===key+'-'+r.sourceRow&&dataset.products.some(p=>p.id===d.product_id),'Invalid online source line '+r.sourceRow);const u=qty(d.units),p=fils(d.unit_price),g=fils(d.gross_line_value);ensure(u>0&&p>=0&&g===u*p,'Online gross line mismatch');return g;});
   const grossTotal=gross.reduce((a,b)=>a+b,0);ensure(grossTotal===fils(h.products_value_before_discount)&&(!text(h.source_subtotal)||grossTotal===fils(h.source_subtotal)),'Online gross source mismatch');
   const bill=fils(h.source_order_total),nominal=fils(h.shipping_source),basis=x.onlineShipping[key];
   ensure(basis==='recorded'||(basis==='formula-95-percent'&&text(h.discount_code)),'Specify source-backed shipping basis '+key);
   const shipping=basis==='recorded'?nominal:Math.round(nominal*.95),net=bill-shipping;
   ensure(bill>=0&&shipping>=0&&net>=0&&net<=grossTotal,'Online billed/shipping bridge mismatch');
   const portions=allocate(net,gross);
   for(const [i,{r,d}] of lines.entries()){
    const units=qty(d.units),bonus=qty(d.bonus_source||'0');
    push({...base(d,r,date,'ONLINE','ONLINE',units,bonus,portions[i],fils(d.unit_price)),source:'historical-online',sourceHeaderArchiveId:header.id,sourceOrderGroup:key,sourceOrderRef:reference,sourceGrossFils:gross[i],sourceShippingBasis:basis});
    plan.stats.onlineUnits+=units;plan.stats.onlineBonus+=bonus;plan.stats.onlineLines++;
   }
   plan.stats.onlineOrders++;plan.stats.onlineGrossFils+=grossTotal;plan.stats.onlineBilledFils+=bill;plan.stats.onlineShippingFils+=shipping;plan.stats.onlineNetFils+=net;
  }
  ensure([...online.keys()].every(k=>byHeader.has(k)),'Online source line requires selected header');
  const prior=new Map(existing.map(r=>[r.id,r])),usedArchive=new Map(existing.filter(r=>r.sourceArchiveId).map(r=>[r.sourceArchiveId,r.id]));
  for(const row of rows){ensure(!usedArchive.has(row.sourceArchiveId)||usedArchive.get(row.sourceArchiveId)===row.id,'Historical evidence already posted under another identifier');if(prior.has(row.id)){oldCompare(row,prior.get(row.id));plan.skip++;}else plan.records.push(row);}
  plan.allRows=rows;plan.expectedArchive=Object.fromEntries(selected.map(({r})=>[r.id,r.payload===undefined?stable(decode(r)):r.payload]));
 }catch(e){plan.records=[];plan.errors.push(e.message);}
 return plan;
}
export async function commitHistoricalSales(cloud,plan){
 ensure(owner(cloud),'Workspace owner access required');
 ensure(plan?.kind==='historicalSales'&&!plan.errors?.length&&plan.expectedArchive&&Array.isArray(plan.records),'Validate archive-backed historical plan first');
 ensure(typeof cloud.transaction==='function','Transactional cloud connection required');
 let count=0;
 const trade=plan.records.filter(r=>r.source!=='historical-online'),transactions=[];
 for(let i=0;i<trade.length;i+=20)transactions.push({chunk:trade.slice(i,i+20),guards:[]});
 // Handle each whole online order atomically, including genuine external
 // reference collision guards in BOTH channels (the source does not specify a
 // channel for a unique website-style identifier). Generic instagram is not
 // a unique reference and never reserved.
 const groups=new Map();
 for(const row of plan.allRows||[]){if(row.source!=='historical-online')continue;const rs=groups.get(row.sourceOrderGroup)||[];rs.push(row);groups.set(row.sourceOrderGroup,rs);}
 for(const [key,chunk] of groups){const guards=plan.referenceGuards.filter(r=>r.orderId===key);if(chunk.some(r=>plan.records.some(z=>z.id===r.id))||guards.length)transactions.push({chunk,guards});}
 for(const {chunk,guards} of transactions){
  const refs=await Promise.all(guards.map(async r=>({id:await safeId(r.source+'|'+r.reference.toLowerCase()),row:r})));
  count+=await cloud.transaction(async tx=>{
   const ids=[...new Set(chunk.flatMap(row=>[row.sourceArchiveId,...(row.sourceHeaderArchiveId?[row.sourceHeaderArchiveId]:[])]))];
   const [evidence,prior,oldRefs]=await Promise.all([Promise.all(ids.map(id=>tx.get('migrationReview',id))),Promise.all(chunk.map(r=>tx.get('sales',r.id))),Promise.all(refs.map(r=>tx.get('onlineRefs',r.id)))]);
   ids.forEach((id,n)=>ensure(evidence[n]&&(evidence[n].payload===undefined?stable(decode(evidence[n])):evidence[n].payload)===plan.expectedArchive[id],'Archive evidence changed; revalidate '+id));
   const missing=[];chunk.forEach((r,n)=>{if(prior[n])oldCompare(r,prior[n]);else missing.push(r);});
   refs.forEach((ref,n)=>{if(oldRefs[n])oldCompare(ref.row,oldRefs[n]);});
   for(const r of missing)tx.put('sales',r.id,r);
   for(let n=0;n<refs.length;n++)if(!oldRefs[n])tx.put('onlineRefs',refs[n].id,refs[n].row);
   return missing.length;
  });
 }
 return count;
}
