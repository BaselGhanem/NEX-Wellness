// Live master and history loading. No demo seed, no local cache.
import {areaOptions,entityTypes,updateFoundation} from './nex-foundation.mjs?v=1';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const idOK=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/.test(v);
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Amman',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const required=(v,max=120)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max?v.trim():null;
const monthOK=v=>/^20\d{2}-(0[1-9]|1[0-2])$/.test(v);
const dateOK=v=>/^20\d{2}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const money=v=>typeof v==='string'||typeof v==='number'?/^[-]?\d{1,9}(\.\d{1,3})?$/.test(String(v))?Math.round(Number(v)*1000):null:null;
const int=v=>typeof v==='number'||typeof v==='string'&&v.trim()!==''?Number.isSafeInteger(Number(v))?Number(v):null:null;
const manager=role=>['supervisor','country'].includes(role);
const importer=role=>role==='country';
const repRole=role=>/^mr$|^rep[2-4]$/.test(role);
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const doc=x=>({...x,id:x.id||x.email});
export async function loadLiveDataset(cloud=globalThis.NexCloud){
 const me=cloud.identity();check(me?.role,'Sign in before loading data.');
 const [rawUsers,rawProducts,rawEntities,sales,targets]=await Promise.all([
   manager(me.role)?cloud.list('users'):Promise.resolve([]),
   cloud.list('products'),cloud.list('entities'),cloud.list('sales'),cloud.list('targets')
 ]);
 const who={...me,repId:me.repId||me.rep,person:me.person||me.email};
 const users=rawUsers.map(doc).filter(x=>x.role!==me.role&&x.active!==false);users.push(who);
 const reps=users.filter(u=>repRole(u.role)&&u.repId).map(u=>({id:u.repId,name:u.person||u.email,team:u.team||'NEX Commercial',supervisor:'NEX Commercial',active:true}));
 const roles=users.map(u=>({id:u.role,uid:u.uid||'',person:u.person||u.email,label:u.role==='country'?'GM':u.role==='supervisor'?'Commercial Supervisor':'Sales Representative',...(repRole(u.role)?{repId:u.repId}:{}),...(u.role==='supervisor'?{supervisor:'NEX Commercial'}:{})}));
 const products=rawProducts.map(doc).map(p=>({...p,price:Number(p.price),unit:p.unit||'commercial',category:p.category||'Products'}));
 const entities=rawEntities.map(doc).map(e=>({...e,repId:e.repId||e.rep,type:e.type||'pharmacy',segment:e.segment||'B',area:e.area||'',governorate:e.governorate||''}));
 const customers=entities.filter(e=>e.type==='pharmacy');
 // Online and historical salesperson records remain represented after a rep is archived.
 const rows=sales.map(doc).filter(s=>dateOK(s.date)&&Number.isFinite(Number(s.value))).map(s=>({...s,year:+s.date.slice(0,4),units:Number(s.units),bonus:Number(s.bonus||0),value:Number(s.value)}));
 const repIds=new Set(reps.map(x=>x.id));
 for(const r of rows)if(r.repId&&!repIds.has(r.repId)){reps.push({id:r.repId,name:r.repId==='ONLINE'?'Online channels':r.repId,team:r.repId==='ONLINE'?'Online':'Historical',supervisor:r.repId==='ONLINE'?'Online':'NEX Commercial',active:false});repIds.add(r.repId);}
 if(rows.some(r=>r.customerId==='ONLINE')&&!customers.some(c=>c.id==='ONLINE'))customers.push({id:'ONLINE',name:'Online channels',repId:'ONLINE',area:'Online',governorate:'Online',segment:'Online',type:'online'});
 const plan=targets.map(doc).flatMap(t=>{
   const [year,m]=String(t.month).split('-').map(Number);
   if(!year||!m)return [];
   const value=Number(t.sales)/1000;
   return Number.isFinite(value)?[{...t,repId:t.repId||t.rep,month:m,year,value,productId:t.productId||null}]:[];
 });
 const asOf=today(), years=[...new Set([+asOf.slice(0,4),...rows.map(r=>r.year),...plan.map(t=>t.year)])].sort((a,b)=>b-a);
 return {products,reps,roles,customers,entities,rows,targets:plan,asOf,years,live:true};
}
const pick=(rows,id)=>rows.find(x=>x.id===id);
const canonical=v=>JSON.stringify(Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])));
export const importFields={
 sales:['id','date','customerId','productId','repId','units','bonus','value','orderRef'],
 targets:['repId','month','sales','visits'],
 products:['id','name','category','unit','price'],
 entities:['id','type','name','repId','governorate','area','contact','phone','address','bestTime','frequency','interval','segment']
};
const optionalFields={sales:['bonus','orderRef'],targets:[],products:[],entities:['address','segment']};
export function parseCsv(input,kind){
 const str=input.replace(/^\uFEFF/,'');let cells=[],row=[],cell='',quoted=false,closed=false;
 const finishCell=()=>{row.push(cell);cell='';closed=false};
 const finishRow=()=>{finishCell();if(row.some(v=>v.trim()!==''))cells.push(row);row=[]};
 for(let i=0;i<str.length;i++){
  const c=str[i];
  if(quoted){if(c==='"'){if(str[i+1]==='"'){cell+='"';i++}else{quoted=false;closed=true}}else cell+=c;continue}
  if(c==='"'){check(!cell&&!closed,'Unexpected quote in CSV');quoted=true;}
  else if(c===',')finishCell();
  else if(c==='\n'||c==='\r'){if(c==='\r'&&str[i+1]==='\n')i++;finishRow();}
  else {check(!closed,'Unexpected characters after quoted CSV field');cell+=c;}
 }
 check(!quoted,'Unclosed CSV quote');if(cell||row.length||closed)finishRow();
 check(cells.length>0,'CSV is empty.');
 const headers=cells.shift().map(x=>x.trim().replace(/^\uFEFF/,'')),fields=importFields[kind];
 check(fields,'Unknown import type');check(new Set(headers).size===headers.length,'Duplicate column names');
 check(headers.every(h=>fields.includes(h)),'Unknown CSV column: '+headers.filter(h=>!fields.includes(h)).join(', '));
 check(fields.filter(h=>!optionalFields[kind].includes(h)).every(h=>headers.includes(h)),'Missing required CSV columns: '+fields.filter(h=>!optionalFields[kind].includes(h)&&!headers.includes(h)).join(', '));
 return cells.map((r,i)=>{check(r.length===headers.length,'Wrong column count in CSV row '+(i+2));return Object.fromEntries(headers.map((h,j)=>[h,r[j].trim()]));});
}
export function parseImport(input,kind,dataset,existing=[]){
 const result={records:[],skip:0,preserved:0,errors:[],kind};
 let rows;try{const content=input.replace(/^\uFEFF/,'').trim();rows=content.startsWith('[')?JSON.parse(content):parseCsv(content,kind);check(Array.isArray(rows),'Enter a JSON array or CSV.');check(rows.length<=1000,'Maximum 1000 rows per import; split larger files.');}catch(e){result.errors.push(e.message);return result;}
 const seen=new Map(),old=new Map(existing.map(x=>[x.id,x]));
 rows.forEach((x,i)=>{try{
  check(x&&typeof x==='object'&&!Array.isArray(x),'Invalid record');let row;
  check(Object.keys(x).every(k=>importFields[kind]?.includes(k)),'Unrecognized field(s)');
  if(kind==='sales'){
   check(idOK(x.id),'Stable unique source line ID is required');
   check(dateOK(x.date)&&x.date<=dataset.asOf,'Invalid date or future sales');
   const u=int(x.units),b=int(x.bonus===''||x.bonus==null?0:x.bonus),v=money(x.value);
   check(u!==null&&b!==null&&v!==null&&Number.isSafeInteger(v),'Invalid money/quantity');
   check((u>=0&&b>=0&&v>=0)||(u<=0&&b<=0&&v<=0),'Returns must use negative quantities and value');
   check(pick(dataset.products,x.productId),'Unknown product');
   const c=pick(dataset.customers,x.customerId);check(c&&c.type==='pharmacy','Unknown trade customer');check(dataset.reps.some(r=>r.id===x.repId&&r.id!=='ONLINE'),'Unknown representative');
   const ref=required(x.orderRef,100)||'';
   // An import cannot use references to live orders (NW prefix).
   check(!/^NW-/i.test(ref),'Live order IDs cannot be imported; they post from the order workflow');
   row={id:x.id,date:x.date,year:+x.date.slice(0,4),productId:x.productId,customerId:x.customerId,repId:x.repId,units:u,bonus:b,value:v/1000,orderRef:ref};
  } else if(kind==='targets'){
   check(monthOK(x.month),'Invalid target month');
   check(dataset.reps.some(r=>r.id===x.repId&&r.id!=='ONLINE'&&r.active!==false),'Unknown or inactive representative');
   const v=money(x.sales), visits=int(x.visits);
   check(v!==null&&v>=0&&visits!==null&&visits>=0,'Invalid target values');
   row={id:x.repId+'__'+x.month,repId:x.repId,rep:x.repId,month:x.month,sales:v,visits};
  } else if(kind==='products'){
   check(idOK(x.id)&&required(x.name)&&required(x.category)&&required(x.unit),'Valid SKU, name, category and unit required');
   const price=money(x.price);check(price!==null&&price>0,'Positive trade price (JOD) required');
   row={id:x.id,name:x.name.trim(),category:x.category.trim(),unit:x.unit.trim(),price:price/1000,active:true};
  } else if(kind==='entities'){
   check(idOK(x.id)&&x.id!=='ONLINE','Valid stable entity code required');
   check(dataset.reps.some(r=>r.id===x.repId&&r.id!=='ONLINE'&&r.active!==false),'Unknown or inactive assigned representative');
   const area=areaOptions.find(a=>a.area===x.area&&a.governorate===x.governorate);
   check(area&&entityTypes[x.type],'Choose a valid entity type and area');
   const segment=x.segment||'B';check(['A','B','C'].includes(segment),'Invalid segment');
   const validated=updateFoundation({entities:[],audit:[],assignments:{}},{type:'add',entityType:x.type,name:x.name,contact:x.contact,phone:x.phone,address:x.address,bestTime:x.bestTime,frequency:x.frequency,interval:x.interval,area:area.id},{role:'country',rep:x.repId,reps:dataset.reps,legacy:[]},{id:()=>x.id});
   const {createdAt,...entity}=validated.entities[0];
   row={...entity,id:x.id,segment};
  } else throw Error('Unknown import type');
  const pending=seen.get(row.id),prior=pending||old.get(row.id);
  if(prior){const cmp=Object.fromEntries(Object.keys(row).map(k=>[k,k==='active'?prior[k]!==false:prior[k]]));
   if(canonical(cmp)===canonical(row)){result.skip++;return;}
   if(!pending&&['products','entities','targets'].includes(kind)){result.preserved++;return;}
   check(false,'Conflicting duplicate ID '+row.id);
  }
  if(kind==='entities'){
   const norm=v=>String(v).normalize('NFKC').toLowerCase().replace(/[\u0640\u064b-\u065f]/g,'').replace(/[أإآٱ]/g,'ا').replace(/[\p{P}\p{Z}]/gu,'');
   check(![...old.values(),...seen.values()].some(o=>o.type===row.type&&norm(o.name)===norm(row.name)&&norm(o.governorate)===norm(row.governorate)&&norm(o.area)===norm(row.area)),'Entity name and area already registered with another ID');
  }
  seen.set(row.id,row);result.records.push(row);
 }catch(e){result.errors.push('Row '+(i+1)+': '+e.message);}});
 return result;
}
export async function commitImport(cloud,plan){
 check(importer(cloud.identity()?.role),'GM access required');check(plan&&importFields[plan.kind]&&!plan.errors.length,'Fix all errors before importing');
 let saved=0;
 for(const row of plan.records){
  const prior=await cloud.get(plan.kind,row.id);
  if(prior){if(plan.kind==='sales'){const cmp=Object.fromEntries(Object.keys(row).map(k=>[k,k==='active'?prior[k]!==false:prior[k]]));check(canonical(cmp)===canonical(row),'Conflicting duplicate '+row.id);}continue;}
  if(typeof cloud.create==='function')await cloud.create(plan.kind,row.id,row);else await cloud.put(plan.kind,row.id,row);saved++;
 }
 return saved;
}
const opts=(rows,placeholder='Select')=>'<option value="">'+esc(placeholder)+'</option>'+rows.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.name)+'</option>').join('');
const field=(label,html)=>'<label class="field"><span>'+esc(label)+'</span>'+html+'</label>';
export function mountLiveImport(root,{cloud=globalThis.NexCloud,onChanged=()=>{}}={}){
 if(!importer(cloud.identity()?.role)){root.textContent='GM access required';return;}
 let plan=null;
 root.innerHTML='<div class="nf"><header class="nf-head"><h1>Import approved company data</h1><p>CSV (UTF-8) or JSON · stable source IDs · dry run · no sample data written</p></header><section class="nf-card"><label>Data type <select id="nx-imp-kind"><option value="products">Product master</option><option value="entities">Client master</option><option value="sales">Historical sales</option><option value="targets">Monthly targets</option></select></label><p><small id="nx-imp-template"></small></p><button type="button" class="button ghost" id="nx-imp-download">Download empty CSV template</button><input type="file" accept=".csv,.json,text/csv,application/json" id="nx-imp-file"><textarea id="nx-imp-text" rows="9" placeholder="Paste CSV or JSON rows here"></textarea><div class="nf-tabs"><button class="button ghost" id="nx-imp-check">Dry run</button><button class="button primary" disabled id="nx-imp-save">Import validated records</button></div><pre id="nx-imp-status" role="status"></pre></section></div>';
 const q=id=>root.querySelector('#nx-imp-'+id),status=q('status'),save=q('save');
 function reset(){plan=null;save.disabled=true;status.textContent='';q('template').textContent='Exact CSV column names: '+importFields[q('kind').value].join(', ')+' · Money in JOD · dates YYYY-MM-DD, months YYYY-MM · IDs as text. Existing master/target changes preserved.';}
 q('kind').onchange=reset;q('text').oninput=reset;reset();
 q('download').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+importFields[q('kind').value].join(',')+'\r\n'],{type:'text/csv;charset=utf-8'}));a.download='NEX-'+q('kind').value+'-template.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500);};
 q('file').onchange=async()=>{try{const f=q('file').files[0];if(!f)return;check(f.size<=2e6,'File exceeds 2 MB');q('text').value=await f.text();reset();}catch(e){status.textContent=e.message;}};
 q('check').onclick=async()=>{reset();try{const k=q('kind').value,d=await loadLiveDataset(cloud),old=await cloud.list(k);plan=parseImport(q('text').value,k,d,old);status.textContent=[plan.records.length+' new, '+plan.skip+' unchanged, '+plan.preserved+' preserved (existing corrections), '+plan.errors.length+' invalid',...plan.errors].join('\n');save.disabled=!!plan.errors.length||!plan.records.length;}catch(e){status.textContent=e.message;}};
 save.onclick=async()=>{save.disabled=true;try{const count=await commitImport(cloud,plan);status.textContent=count+' records saved. Re-import is safe for identical IDs.';plan=null;await onChanged();}catch(e){status.textContent='Import stopped: '+e.message+'; run dry validation again. Previously confirmed rows remain.';}};
}
export function mountLiveMaster(root,{cloud=globalThis.NexCloud,onChanged=()=>{},settings=false}={}){
 const me=cloud.identity(),admin=manager(me.role);let data,query='',flash='';
 const q=s=>root.querySelector(s);
 async function render(){
  try{data=await loadLiveDataset(cloud);
   const rs=data.reps.filter(r=>r.id!=='ONLINE'&&r.active!==false),repId=me.repId||me.rep;
   const productForm=admin?'<form data-live="product" class="nf-grid">'+field('SKU / ID','<input required name="id" maxlength="100">')+field('Product name','<input required name="name" maxlength="120">')+field('Category','<input required name="category">')+field('Commercial unit','<input required name="unit">')+field('Trade price (JOD)','<input required type="number" min="0.001" step="0.001" name="price">')+'<button class="button primary">Create product</button></form>':'';
   const entityForm=(admin||repId)?'<form data-live="entity" class="nf-grid">'+field('Type','<select required name="entityType">'+opts(Object.entries(entityTypes).map(([id,name])=>({id,name})))+'</select>')+field('Entity name','<input required name="name">')+field('Area','<select required name="area">'+opts(areaOptions.map(a=>({id:a.id,name:a.id})))+'</select>')+field('Representative',admin?'<select required name="repId">'+opts(rs)+'</select>':'<input readonly value="'+esc(repId)+'" name="repId">')+field('Contact','<input required name="contact">')+field('Phone','<input required name="phone">')+field('Address','<input name="address">')+field('Preferred visit time','<input required type="time" name="bestTime">')+field('Frequency','<input required type="number" min="1" max="99" name="frequency" value="1">')+field('Period','<select name="interval"><option value="month">Monthly</option><option value="week">Weekly</option></select>')+'<button class="button primary">Add entity</button></form>':'';
   const products=data.products.map(p=>'<article class="nf-entry"><strong>'+esc(p.name)+' · '+esc(p.id)+'</strong><small>'+esc(p.category)+'</small>'+(admin?'<form class="nf-inline" data-live="price"><input type="hidden" name="id" value="'+esc(p.id)+'"><label>JOD <input required name="price" type="number" min="0.001" step="0.001" value="'+esc(p.price)+'"></label><button class="button ghost">Update price</button></form>':'<p>JOD '+esc(p.price)+'</p>')+'</article>').join('');
   const entities=data.entities.filter(x=>[x.name,x.area,x.governorate,x.contact].join(' ').toLowerCase().includes(query.toLowerCase())).map(e=>'<article class="nf-entry"><strong>'+esc(e.name)+' · '+esc(e.type)+'</strong><small>'+esc(e.area)+' · '+esc(rs.find(r=>r.id===e.repId)?.name||e.repId)+'</small><p>'+esc(e.contact)+' · '+esc(e.phone)+'</p>'+(admin?'<form class="nf-inline" data-live="assign"><input type="hidden" name="id" value="'+esc(e.id)+'"><select required name="repId">'+opts(rs)+'</select><button class="button ghost">Reassign</button></form>':'')+'</article>').join('');
   root.innerHTML='<div class="nf"><header class="nf-head"><h1>'+(settings?'Product master':'Client directory')+'</h1><p>Shared live data · no demo records</p></header><p role="status">'+esc(flash)+'</p>'+(settings?'<section class="nf-card"><h2>Products</h2>'+productForm+products+'</section>':'<section class="nf-card"><h2>Add entity</h2>'+entityForm+'</section><section class="nf-card"><label>Search <input id="nx-live-search" value="'+esc(query)+'"></label><div class="nf-list">'+entities+'</div></section>')+'</div>';
   const search=q('#nx-live-search');if(search)search.onchange=()=>{query=search.value;render()};
  }catch(e){root.textContent='Live data not loaded: '+e.message;}
 }
 root.onsubmit=async e=>{const action=e.target.dataset.live;if(!action)return;e.preventDefault();const f=Object.fromEntries(new FormData(e.target));const button=e.submitter;if(button)button.disabled=true;try{
  if(action==='product'||action==='price'){
   check(admin,'Manager required');const price=money(f.price);check(price!==null&&price>0,'Invalid trading price');let row;
   if(action==='product'){check(idOK(f.id)&&required(f.name)&&required(f.category)&&required(f.unit),'Complete valid product fields');check(!pick(data.products,f.id),'SKU already exists');row={id:f.id,name:f.name.trim(),category:f.category.trim(),unit:f.unit.trim(),price:price/1000,active:true};}
   else{const p=pick(data.products,f.id);check(p,'Product unavailable');row={...p,price:price/1000};}
   if(action==='product'&&typeof cloud.create==='function')await cloud.create('products',row.id,row);else await cloud.put('products',row.id,row);
  }else if(action==='entity'){
   check(admin||f.repId===(me.repId||me.rep),'Invalid assignment');const s=updateFoundation({entities:[],audit:[],assignments:{}},{type:'add',...f},{role:me.role,rep:f.repId,reps:data.reps,legacy:data.entities,person:me.person},{id:()=>crypto.randomUUID()});
   const row=s.entities[0];await cloud.put('entities',row.id,row);
  }else if(action==='assign'){
   check(admin&&pick(data.reps,f.repId),'Invalid representative');const row=pick(data.entities,f.id);check(row,'Entity unavailable');await cloud.put('entities',row.id,{...row,repId:f.repId,rep:f.repId});
  }
  flash='Saved to cloud';await onChanged();await render();
 }catch(err){flash=err.message;await render();}};
 render();
}
