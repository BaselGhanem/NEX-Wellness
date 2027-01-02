// Live master and history loading. No demo seed, no local cache.
import {facetOptions,facetRows,reconcileFacets} from './nex-filters.mjs?v=2027010207';
import {publicPriceFor} from './order-model.mjs?v=2027010207';
import {recordDetailedTarget} from './nex-performance.mjs?v=2027010207';
import {areaOptions,parseCoverage,assignedAreaOptions,entityTypes,updateFoundation,availabilityEditorMarkup,readAvailabilityForm,bindAvailabilityEditors,syncAvailabilityEditors} from './nex-foundation.mjs?v=2027010207';
import {visitAvailabilityTypes,normalizeVisitAvailability,visitAvailabilityRows,visitAvailabilityText} from './nex-visit-availability.mjs?v=2027010207';
import {repEntityEditing,repEntityTypes,canManageRepEntityEditing,canWriteScreen} from './nex-access.mjs?v=2027010207';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const idOK=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/.test(v);
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Amman',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const required=(v,max=120)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max?v.trim():null;
const monthOK=v=>/^20\d{2}-(0[1-9]|1[0-2])$/.test(v);
const dateOK=v=>/^20\d{2}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const money=v=>typeof v==='string'||typeof v==='number'?/^[-]?\d{1,9}(\.\d{1,3})?$/.test(String(v))?Math.round(Number(v)*1000):null:null;
const int=v=>typeof v==='number'||typeof v==='string'&&v.trim()!==''?Number.isSafeInteger(Number(v))?Number(v):null:null;
const manager=role=>['supervisor','country'].includes(role);
const importer=identity=>identity?.role==='country'&&identity?.email?.toLowerCase()==='baselghanem21@gmail.com';
const repRole=role=>/^mr$|^rep[2-4]$/.test(role);
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const doc=x=>({...x,id:x.id||x.email});
export async function loadLiveInputs(cloud=globalThis.NexCloud){
 const me=cloud.identity();check(me?.role,'Sign in before loading data.');
 const collections=['users','repSlots','products','entities','sales','targets'];
 const values=await Promise.all(collections.map(k=>['users','repSlots'].includes(k)&&!manager(me.role)?(k==='repSlots'&&me.repId&&cloud.get?cloud.get(k,me.repId).then(x=>x?[x]:[]):Promise.resolve([])):cloud.list(k)));
 check(cloud.identity()?.uid===me.uid&&cloud.identity()?.email===me.email,'The live account changed; reopen the page.');
 return {me,collections:Object.fromEntries(collections.map((k,i)=>[k,values[i]]))};
}
export async function loadLiveDataset(cloud=globalThis.NexCloud){const input=await loadLiveInputs(cloud);return projectLiveInputs(input);}
export function projectLiveInputs(input){
 const {me,collections:{users:rawUsers,repSlots:rawSlots=[],products:rawProducts,entities:rawEntities,sales,targets}}=input;
 const territoryAreas=Object.fromEntries((rawSlots||[]).filter(x=>typeof x.coverageAreas==='string').map(x=>[x.repId,parseCoverage(x.coverageAreas)]));
 const who={...me,repId:me.repId||me.rep,person:me.person||me.email};
 const users=[...rawUsers.map(doc).filter(x=>x.email!==who.email&&(!who.uid||x.uid!==who.uid)),who];
 const reps=users.filter(u=>repRole(u.role)&&u.repId&&!u.replacedBy).map(u=>({id:u.repId,name:u.person||u.email,team:u.team||'NEX Commercial',supervisor:'NEX Commercial',active:u.active!==false}));
 for(const slot of rawSlots||[])if(!slot.email&&slot.name&&!reps.some(r=>r.id===slot.repId)){reps.push({id:slot.repId,name:slot.name,team:'NEX Commercial',supervisor:'NEX Commercial',active:true,pendingAccess:true});}
 const displayUsers=new Map(users.filter(x=>x.active!==false).map(u=>[u.role,u]));
 const profileOf=u=>({id:u.role,uid:u.uid||'',employeeUid:u.employeeUid||u.uid||'',person:u.person||u.email,label:u.role==='country'?'GM':u.role==='supervisor'?'Commercial Supervisor':'Sales Representative',...(repRole(u.role)?{repId:u.repId}:{}),...(u.role==='supervisor'?{supervisor:'NEX Commercial'}:{})});
 const roles=[...displayUsers.values()].map(profileOf);
 const peopleProfiles=users.filter(u=>!u.replacedBy&&(u.employeeUid||u.uid)).map(u=>({...profileOf(u),active:u.active!==false}));
 const products=rawProducts.map(doc).map(p=>({...p,price:Number(p.price),unit:p.unit||'commercial',category:p.category||'Products'}));
 const allEntities=rawEntities.map(doc).map(e=>({...e,repId:e.repId||e.rep,type:e.type||'pharmacy',segment:e.segment||'',area:e.area||'',governorate:e.governorate||''}));
 const entities=allEntities.filter(e=>!e.aliasOf);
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
 return {products,reps,roles,peopleProfiles,territoryAreas,customers,entities,allEntities,rows,targets:plan,asOf,years,live:true};
}
const pick=(rows,id)=>rows.find(x=>x.id===id);
const nameKey=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/[\u0640\u064b-\u065f]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[\p{P}\p{Z}]/gu,'');
const pharmacyKey=v=>nameKey(v).replace(/^(صيدليه|صيدليات|pharmacy|صيدله|صيدبيه)/,'');
const canLink=(a,b)=>a&&b&&a.id!==b.id&&a.type==='pharmacy'&&b.type==='pharmacy'&&a.repId===b.repId&&nameKey(a.area)===nameKey(b.area)&&pharmacyKey(a.name)===pharmacyKey(b.name)&&!b.aliasOf&&b.active!==false;
const linkRefs=['sales','orders','visits','forecasts','gifts'];
const isReferenced=(r,id)=>[r.customerId,r.entityId].includes(id);

const canonical=v=>JSON.stringify(Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])));
export const importFields={
 sales:['id','date','customerId','productId','repId','units','bonus','value','orderRef'],
 targets:['repId','month','sales','visits','productId','governorate','area','targetUnits'],
 repSlots:['id','name'],
 entityAliases:['id','canonicalId'],
 products:['id','name','category','unit','price','publicPrice'],
 entities:['id','type','name','repId','governorate','area','contact','phone','address','bestTime','frequency','interval','segment','notes','specialty','sourceSample','sourceStatus']
};
const optionalFields={sales:['bonus','orderRef'],targets:['visits','productId','governorate','area','targetUnits'],products:['publicPrice'],repSlots:[],entityAliases:[],entities:['governorate','contact','phone','address','bestTime','frequency','interval','segment','notes','specialty','sourceSample','sourceStatus']};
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
   // An import cannot use references to live orders (legacy UUID or new sequence).
   check(!/^(?:NW-|[A-Z]{2}-[0-9]+$)/i.test(ref),'Live order IDs cannot be imported; they post from the order workflow');
   row={id:x.id,date:x.date,year:+x.date.slice(0,4),productId:x.productId,customerId:x.customerId,repId:x.repId,units:u,bonus:b,value:v/1000,orderRef:ref};
  } else if(kind==='targets'){
   check(monthOK(x.month),'Invalid target month');
   check(dataset.reps.some(r=>r.id===x.repId&&r.id!=='ONLINE'&&r.active!==false),'Unknown or inactive representative');
   const detailed=[x.productId,x.area,x.governorate,x.targetUnits].some(v=>v!==undefined&&v!==null&&String(v).trim()!=='');
   if(detailed){
    check(x.visits===undefined||x.visits===null||String(x.visits).trim()==='','Visit target belongs on a separate representative/month row.');
    row=recordDetailedTarget(existing,{...x,rep:x.repId,areaKey:JSON.stringify([x.governorate||'',x.area||''])},{...dataset,role:'country'}).at(-1);
   }else{
    const v=money(x.sales), visits=int(x.visits);
    check(v!==null&&v>=0&&visits!==null&&visits>=0,'Invalid target values');
    row={id:x.repId+'__'+x.month,repId:x.repId,rep:x.repId,month:x.month,sales:v,visits};
   }
  } else if(kind==='products'){
   check(idOK(x.id)&&required(x.name)&&required(x.category)&&required(x.unit),'Valid SKU, name, category and unit required');
   const price=money(x.price);check(price!==null&&price>0,'Positive trade price (JOD) required');
   row={id:x.id,name:x.name.trim(),category:x.category.trim(),unit:x.unit.trim(),price:price/1000,active:true};
   if(x.publicPrice!==undefined&&x.publicPrice!==null&&String(x.publicPrice).trim()!==''){const retail=money(x.publicPrice);check(retail!==null&&retail>0,'Positive public price (JOD) required');row.publicPrice=retail/1000;}
  } else if(kind==='entityAliases'){
   check(idOK(x.id)&&idOK(x.canonicalId),'Valid alias and canonical IDs required');
   const a=pick(dataset.allEntities||dataset.entities,x.id),b=pick(dataset.allEntities||dataset.entities,x.canonicalId);
   check(canLink(a,b),'Alias must be the same pharmacy, representative and area');
   check(!a.aliasOf||a.aliasOf===b.id,'Alias already linked elsewhere');
   if(a.aliasOf===b.id){result.skip++;return;}
   check(![...seen.values()].some(z=>z.id===x.canonicalId||z.canonicalId===x.id),'Alias chains are prohibited');
   row={id:x.id,canonicalId:x.canonicalId};
  } else if(kind==='repSlots'){
   check(/^NE-0[1-4]$/.test(x.id)&&required(x.name),'Valid unused representative slot and name required');
   check(![...dataset.reps,...seen.values()].some(r=>r.id!==x.id&&r.name.trim().toLowerCase()===x.name.trim().toLowerCase()),'Representative is already registered under another slot');
   row={id:x.id,repId:x.id,name:x.name.trim()};
  } else if(kind==='entities'){
   check(idOK(x.id)&&x.id!=='ONLINE','Valid stable entity code required');
   check(dataset.reps.some(r=>r.id===x.repId&&r.id!=='ONLINE'&&r.active!==false),'Unknown or inactive assigned representative');
   check(Object.hasOwn(entityTypes,x.type)&&required(x.area,160)&&required(x.name,120),'Valid entity type, name and area required');
   const optionalText=(v,max,label)=>{if(v===undefined||v===null||v==='')return '';check(typeof v==='string'&&v.trim().length<=max,'Invalid '+label);return v.trim();};
   const segment=optionalText(x.segment,1,'segment');check(segment===''||['A','B','C'].includes(segment),'Invalid segment');
   const phone=optionalText(x.phone,32,'phone'),bestTime=optionalText(x.bestTime,5,'preferred time'),interval=optionalText(x.interval,5,'visit period');
   const frequency=x.frequency===undefined||x.frequency===null||x.frequency===''?null:int(x.frequency);
   check(phone===''||(/^\+?[0-9 ()-]{7,24}$/.test(phone)&&phone.replace(/\D/g,'').length>=7),'Invalid supplied phone');
   check(bestTime===''||/^([01]\d|2[0-3]):[0-5]\d$/.test(bestTime),'Invalid supplied preferred time');
   check((frequency===null&&interval===''&&(x.frequency===undefined||x.frequency===null||x.frequency===''))||(Number.isInteger(frequency)&&frequency>=1&&frequency<=99&&['week','month'].includes(interval)),'Supply both visit frequency and period, or leave both blank');
   row={id:x.id,type:x.type,name:x.name.trim(),repId:x.repId,rep:x.repId,governorate:optionalText(x.governorate,100,'governorate'),area:x.area.trim(),contact:optionalText(x.contact,100,'contact'),phone,address:optionalText(x.address,160,'address'),bestTime,frequency,interval,segment,notes:optionalText(x.notes,2000,'notes'),specialty:optionalText(x.specialty,200,'specialty'),sourceSample:optionalText(x.sourceSample,1000,'sample detail'),sourceStatus:optionalText(x.sourceStatus,200,'source status')};
  } else throw Error('Unknown import type');
  const pending=seen.get(row.id),prior=pending||old.get(row.id);
  if(prior){const cmp=Object.fromEntries(Object.keys(row).map(k=>[k,k==='active'?prior[k]!==false:prior[k]]));
   if(canonical(cmp)===canonical(row)){result.skip++;return;}
   if(!pending&&['products','entities','targets'].includes(kind)){result.preserved++;return;}
   check(false,'Conflicting duplicate ID '+row.id);
  }
  if(kind==='entities'){
   const norm=v=>String(v).normalize('NFKC').toLowerCase().replace(/[\u0640\u064b-\u065f]/g,'').replace(/[أإآٱ]/g,'ا').replace(/[\p{P}\p{Z}]/gu,'');
   check(![...old.values(),...seen.values()].some(o=>o.type===row.type&&(row.type==='pharmacy'?pharmacyKey(o.name)===pharmacyKey(row.name):norm(o.name)===norm(row.name))&&norm(o.governorate)===norm(row.governorate)&&norm(o.area)===norm(row.area)),'Entity name and area already registered with another ID');
  }
  seen.set(row.id,row);result.records.push(row);
 }catch(e){result.errors.push('Row '+(i+1)+': '+e.message);}});
 return result;
}
export async function commitImport(cloud,plan){
 check(importer(cloud.identity()),'Workspace owner access required');check(plan&&importFields[plan.kind]&&!plan.errors.length,'Fix all errors before importing');
 if(plan.kind==='entityAliases'){
  check(typeof cloud.transaction==='function','Transactional cloud connection required');
  // Linking is a non-destructive master-only migration. A referenced alias
  // requires an explicit historical migration rather than silently changing IDs.
  const refs=(await Promise.all(linkRefs.map(k=>cloud.list(k)))).flat();let saved=0;
  for(const pair of plan.records){
   check(!refs.some(r=>isReferenced(r,pair.id)),'Alias already has activity; explicit historical migration required: '+pair.id);
   saved+=await cloud.transaction(async tx=>{
    const a=await tx.get('entities',pair.id),b=await tx.get('entities',pair.canonicalId);
    check(canLink(a,b),'Alias changed; run validation again');
    if(a.aliasOf===b.id)return 0;check(!a.aliasOf,'Alias already linked elsewhere');
    const aliasDetails=Array.isArray(b.aliasDetails)?b.aliasDetails:[];
    check(aliasDetails.length<30,'Too many existing aliases; review manually');
    const keepDetail={id:a.id,name:a.name,contact:a.contact||'',phone:a.phone||'',notes:a.notes||'',specialty:a.specialty||'',sourceSample:a.sourceSample||'',sourceStatus:a.sourceStatus||'',address:a.address||'',segment:a.segment||'',bestTime:a.bestTime||'',frequency:a.frequency??null,interval:a.interval||''};
    tx.put('entities',b.id,{...b,aliasDetails:[...aliasDetails,keepDetail]});
    tx.put('entities',a.id,{...a,aliasOf:b.id,active:false});return 1;
   });
  }return saved;
 }

 const compare=(row,prior)=>{if(plan.kind==='sales'||plan.kind==='repSlots'){const cmp=Object.fromEntries(Object.keys(row).map(k=>[k,k==='active'?prior[k]!==false:prior[k]]));check(canonical(cmp)===canonical(row),'Conflicting duplicate '+row.id);}};
 let saved=0;
 // A bounded group uses one Firestore transaction. Every fresh read happens
 // before writes, and an existing record is never overwritten on a retry.
 if(typeof cloud.transaction==='function'){
  for(let i=0;i<plan.records.length;i+=40){
   const chunk=plan.records.slice(i,i+40);
   saved+=await cloud.transaction(async tx=>{
    const existing=await Promise.all(chunk.map(row=>tx.get(plan.kind,row.id)));
    const missing=[];for(let n=0;n<chunk.length;n++){if(existing[n])compare(chunk[n],existing[n]);else missing.push(chunk[n]);}
    for(const row of missing)tx.put(plan.kind,row.id,row);
    return missing.length;
   });
  }
 }else for(const row of plan.records){
  const prior=await cloud.get(plan.kind,row.id);
  if(prior){compare(row,prior);continue;}
  if(typeof cloud.create==='function')await cloud.create(plan.kind,row.id,row);else await cloud.put(plan.kind,row.id,row);saved++;
 }
 return saved;
}
const opts=(rows,placeholder='Select')=>'<option value="">'+esc(placeholder)+'</option>'+rows.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.name)+'</option>').join('');
const field=(label,html)=>'<label class="field"><span>'+esc(label)+'</span>'+html+'</label>';
export function mountLiveImport(root,{cloud=globalThis.NexCloud,onChanged=()=>{}}={}){
 if(!importer(cloud.identity())){root.textContent='Workspace owner access required';return;}
 let plan=null,revision=0,busy=false;
 root.innerHTML='<div class="nf"><header class="nf-head"><h1>Import approved company data</h1><p>Excel (.xlsx), CSV (UTF-8) or JSON · stable source IDs · dry run · no sample data written</p></header><section class="nf-card"><label>Data type <select id="nx-imp-kind"><option value="products">Product master</option><option value="repSlots">Representative directory (no login)</option><option value="entities">Client master</option><option value="entityAliases">Client aliases (link, do not delete)</option><option value="sales">Historical sales</option><option value="targets">Monthly targets (legacy or by SKU / area)</option></select></label><p><small id="nx-imp-template"></small></p><div class="nf-tabs"><button type="button" class="button ghost" id="nx-imp-excel">Download empty Excel template</button><button type="button" class="button ghost" id="nx-imp-download">Download empty CSV template</button></div><input type="file" accept=".xlsx,.csv,.json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,application/json" id="nx-imp-file"><textarea id="nx-imp-text" rows="9" placeholder="Paste CSV or JSON rows here, or select an Excel file above"></textarea><div class="nf-tabs"><button class="button ghost" id="nx-imp-check">Dry run</button><button class="button primary" disabled id="nx-imp-save">Import validated records</button></div><pre id="nx-imp-status" role="status" aria-live="polite"></pre></section></div>';
 const q=id=>root.querySelector('#nx-imp-'+id),status=q('status'),save=q('save');
 function reset(){revision++;plan=null;save.disabled=true;status.textContent='';q('template').textContent='Exact column names: '+importFields[q('kind').value].join(', ')+' · JOD · dates YYYY-MM-DD, months YYYY-MM · IDs and phones as Text. One worksheet, values only, up to 1000 rows. Existing master/target corrections are preserved.'+(q('kind').value==='targets'?' · Legacy row: leave productId, governorate, area and targetUnits empty, fill visits. Detailed row: fill productId, governorate, area and targetUnits, leave visits blank.':'');}
 function lock(v){busy=v;for(const id of ['kind','file','text','check'])q(id).disabled=v;save.disabled=true;}
 q('kind').onchange=()=>{q('file').value='';q('text').value='';reset();};q('text').oninput=()=>{q('file').value='';reset();};reset();
 const download=(blob,name)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500);};
 q('download').onclick=()=>{const k=q('kind').value;download(new Blob(['\uFEFF'+importFields[k].join(',')+'\r\n'],{type:'text/csv;charset=utf-8'}),'NEX-'+k+'-template.csv');};
 q('excel').onclick=async()=>{const k=q('kind').value;try{const {buildWorkbook}=await import('./xlsx.mjs?v=2027010207');const cols=importFields[k].map(x=>({label:x,kind:['price','value','sales'].includes(x)?'money':['units','bonus','visits','frequency','targetUnits'].includes(x)?'int':'text',width:20}));download(await buildWorkbook({title:'NEX · '+k,subtitle:'Enter values under the exact headers. IDs, phone and dates as text.',columns:cols,rows:[],template:true}),'NEX-'+k+'-template.xlsx');}catch(e){status.textContent=e.message;}};
 q('file').onchange=async()=>{const f=q('file').files[0],k=q('kind').value;q('text').value='';reset();if(!f)return;const rev=revision;lock(true);try{check(f.size<=2e6,'File exceeds 2 MB');let value;if(/\.xlsx$/i.test(f.name)){const {readXlsxRows}=await import('./nex-excel-import.mjs?v=2027010207');const x=await readXlsxRows(await f.arrayBuffer(),importFields[k]);check(importFields[k].filter(h=>!optionalFields[k].includes(h)).every(h=>x.headers.includes(h)),'Missing required Excel columns.');value=JSON.stringify(x.rows,null,2);}else{check(/\.(csv|json)$/i.test(f.name),'Choose XLSX, CSV or JSON.');value=await f.text();}if(rev!==revision)return;q('text').value=value;status.textContent='File read locally. Run Dry run to validate before saving.';}catch(e){if(rev===revision)status.textContent=e.message;}finally{lock(false);}};
 q('check').onclick=async()=>{if(busy)return;reset();const rev=revision,k=q('kind').value,input=q('text').value;lock(true);status.textContent='Validating against current cloud records…';try{const d=await loadLiveDataset(cloud),old=k==='entityAliases'?[]:await cloud.list(k),p=parseImport(input,k,d,old);if(rev!==revision)return;plan=p;status.textContent=[p.records.length+' new, '+p.skip+' unchanged, '+p.preserved+' preserved (existing corrections), '+p.errors.length+' invalid',...p.errors].join('\n');}catch(e){if(rev===revision)status.textContent=e.message;}finally{lock(false);if(rev===revision&&plan)save.disabled=!!plan.errors.length||!plan.records.length;}};
 save.onclick=async()=>{if(busy||!plan)return;const p=plan;lock(true);status.textContent='Saving validated records…';try{const count=await commitImport(cloud,p);status.textContent=count+' records saved. Re-import is safe for identical IDs.';plan=null;await onChanged();}catch(e){plan=null;status.textContent='Import stopped: '+e.message+'; run dry validation again. Previously confirmed rows remain.';}finally{lock(false);}};
}
// Field-level updates keep unrelated concurrent corrections and reject a stale
// conflicting edit. No historical documents or IDs are removed.
export async function updateMasterFields(cloud,kind,id,expected,patch){
 check(manager(cloud.identity()?.role),'Manager required');
 check(['products','entities'].includes(kind)&&idOK(id),'Invalid master record');
 const fields=kind==='products'?['price','publicPrice']:['repId','rep','name','area','governorate'];
 check(canWriteScreen(cloud.identity(),kind==='products'?'settings':'accounts'),'Manager edit access required');
 for(const k of ['area','governorate'])if(Object.hasOwn(patch,k))check(required(patch[k],100)===patch[k],'Enter a valid area and governorate.');
 check(Object.keys(patch).length>0&&Object.keys(patch).every(k=>fields.includes(k)&&Object.hasOwn(expected,k)),'Invalid master correction');
 if(kind==='products')for(const k of Object.keys(patch))check(typeof patch[k]==='number'&&money(patch[k])>0,'Enter a positive price in JOD.');
 return cloud.transaction(async tx=>{
  const row=await tx.get(kind,id);
  check(!Object.hasOwn(patch,'name')||(kind==='entities'&&manager(cloud.identity()?.role)&&canWriteScreen(cloud.identity(),'accounts')&&required(patch.name,120)===patch.name),'Valid client name and manager directory edit access required');
  check(row && !row.aliasOf && (kind!=='entities'||row.active!==false),'Master record is no longer available');
  for(const k of Object.keys(patch)){
   const old=k==='price'?Number(row[k]):k==='publicPrice'?publicPriceFor(row):['area','governorate'].includes(k)?row[k]||'':row[k]??null,prior=['area','governorate'].includes(k)?expected[k]||'':expected[k]??null;
   check(old===prior||old===patch[k],'Another user changed this record. Review the latest value before saving.');
  }
  tx.put(kind,id,{...row,...patch});
 });
}
const editableEntityFields=['name','contact','phone','address','bestTime','frequency','interval','specialty','visitAvailability'];
const entityValue=(row,k)=>k==='visitAvailability'?JSON.stringify(visitAvailabilityRows(row)):k==='frequency'?(row[k]==null||row[k]===''?null:Number(row[k])):String(row[k]??'');
const repOwnsEntity=(actor,row)=>repEntityEditing(actor)&&row&&row.repId===(actor.repId||actor.rep)&&repEntityTypes.has(row.type)&&row.active!==false&&!row.aliasOf;
const cleanText=(v,max)=>{const text=String(v??'').trim().replace(/\s+/g,' ');check(text.length<=max,'Field exceeds maximum length.');return text;};
export function repEntityPatch(actor,row,form){
 check(repOwnsEntity(actor,row),'You may only edit active pharmacies, doctors and clinics in your assigned territory.');
 const fields=editableEntityFields.filter(k=>k!=='visitAvailability'&&(k!=='specialty'||row.type==='doctor'));
 const values={name:cleanText(form.name,120),contact:cleanText(form.contact,100),phone:cleanText(form.phone,32),address:cleanText(form.address,160),bestTime:cleanText(form.bestTime,5),frequency:form.frequency===''||form.frequency==null?null:Number(form.frequency),interval:String(form.interval??''),specialty:cleanText(form.specialty,120)};
 const patch={};for(const k of fields)if(Object.hasOwn(form,k)&&values[k]!==entityValue(row,k))patch[k]=values[k];
 const availability=readAvailabilityForm(form);
 if(availability!==undefined){check(visitAvailabilityTypes.has(row.type),'Weekly visiting hours are not available for this client type.');if(JSON.stringify(availability)!==entityValue(row,'visitAvailability'))patch.visitAvailability=availability;}
 if(Object.hasOwn(patch,'name'))check(patch.name.length>=3,'Enter a valid client name.');
 if(Object.hasOwn(patch,'contact'))check(!patch.contact||patch.contact.length>=2,'Enter at least two characters for contact.');
 if(Object.hasOwn(patch,'phone'))check(!patch.phone||(/^\+?[0-9 ()-]{7,24}$/.test(patch.phone)&&patch.phone.replace(/\D/g,'').length>=7),'Enter a valid phone number.');
 if(Object.hasOwn(patch,'bestTime'))check(!patch.bestTime||/^([01]\d|2[0-3]):[0-5]\d$/.test(patch.bestTime),'Enter a valid visit time.');
 if(Object.hasOwn(patch,'frequency')||Object.hasOwn(patch,'interval'))check((values.frequency===null&&!values.interval)||(Number.isInteger(values.frequency)&&values.frequency>=1&&values.frequency<=99&&['week','month'].includes(values.interval)),'Enter a visit frequency and its period, or leave both blank.');
 return patch;
}
const archiveEntityTypes=new Set(['doctor','pharmacy','clinic','center']);
export const canArchiveEntity=(actor,row)=>Boolean(row&&archiveEntityTypes.has(row.type)&&row.active!==false&&!row.aliasOf&&(repOwnsEntity(actor,row)||(manager(actor?.role)&&canWriteScreen(actor,'accounts'))));
export const canRestoreEntity=(actor,row)=>Boolean(row?.active===false&&row.archivedAt&&!row.aliasOf&&archiveEntityTypes.has(row.type)&&manager(actor?.role)&&canWriteScreen(actor,'accounts'));
export async function archiveEntity(cloud,expected,{now=new Date()}={}){
 const actor=cloud.identity();
 check(!cloud.previewing?.()&&actor?.uid&&canArchiveEntity(actor,expected),'Client removal is disabled or unavailable in this territory.');
 // Removal must not interrupt an order awaiting approval/delivery/invoicing.
 // Query only the actor's allowed orders; security rules still enforce ownership.
 check(typeof cloud.readAllowed!=='function'||cloud.readAllowed('orders'),'Ask the GM to remove this client because open orders cannot be verified with your current access.');
 const orders=await cloud.list('orders');
 check(!orders.some(o=>o.customerId===expected.id&&!['posted','rejected'].includes(o.status)),'This client has an unfinished order. Complete or reject the order before removing the client.');
 return cloud.transaction(async tx=>{
  const row=await tx.get('entities',expected.id),fresh=cloud.identity();
  check(fresh?.uid===actor.uid&&canArchiveEntity(fresh,row)&&row.repId===expected.repId,'This client is no longer available in your territory. Refresh and review.');
  tx.put('entities',expected.id,{...row,active:false,archivedAt:now.toISOString(),archivedByUid:actor.uid});return true;
 });
}
export async function restoreEntity(cloud,expected,{now=new Date()}={}){
 const actor=cloud.identity();
 check(!cloud.previewing?.()&&actor?.uid&&canRestoreEntity(actor,expected),'Manager directory edit access is required to restore a client.');
 return cloud.transaction(async tx=>{
  const row=await tx.get('entities',expected.id),fresh=cloud.identity();
  check(fresh?.uid===actor.uid&&canRestoreEntity(fresh,row)&&row.repId===expected.repId,'This client is no longer archived. Refresh and review.');
  tx.put('entities',expected.id,{...row,active:true,restoredAt:now.toISOString(),restoredByUid:actor.uid});return true;
 });
}
export async function updateRepEntity(cloud,expected,patch){
 const me=cloud.identity();
 check(!cloud.previewing?.()&&repOwnsEntity(me,expected),'Client-directory edits are disabled or unavailable for this account.');
 check(Object.keys(patch).every(k=>editableEntityFields.includes(k)&&(k!=='specialty'||expected.type==='doctor')&&(k!=='visitAvailability'||visitAvailabilityTypes.has(expected.type))),'This client field cannot be changed.');
 if(Object.hasOwn(patch,'visitAvailability'))patch={...patch,visitAvailability:normalizeVisitAvailability(patch.visitAvailability)};
 if(!Object.keys(patch).length)return false;
 return cloud.transaction(async tx=>{
  const row=await tx.get('entities',expected.id);
  check(repOwnsEntity(cloud.identity(),row)&&row.type===expected.type,'This client is no longer available in your territory.');
  for(const k of Object.keys(patch))check(entityValue(row,k)===entityValue(expected,k)||entityValue(row,k)===(k==='visitAvailability'?JSON.stringify(patch[k]):patch[k]),'Another user changed this client. Review the latest value before saving.');
  tx.put('entities',expected.id,{...row,...patch});return true;
 });
}
export async function updateManagerVisitAvailability(cloud,expected,availability){
 const actor=cloud.identity();
 check(!cloud.previewing?.()&&manager(actor?.role)&&canWriteScreen(actor,'accounts')&&expected?.active!==false&&visitAvailabilityTypes.has(expected?.type),'Manager directory edit access required.');
 const ranges=normalizeVisitAvailability(availability);
 return cloud.transaction(async tx=>{
  const row=await tx.get('entities',expected.id),fresh=cloud.identity();
  check(row&&row.active!==false&&!row.aliasOf&&row.type===expected.type&&fresh?.uid===actor.uid&&manager(fresh.role)&&canWriteScreen(fresh,'accounts'),'This client is no longer available. Refresh and review.');
  check(entityValue(row,'visitAvailability')===entityValue(expected,'visitAvailability')||entityValue(row,'visitAvailability')===JSON.stringify(ranges),'Another user changed the weekly visiting hours. Review the latest values before saving.');
  tx.put('entities',row.id,{...row,visitAvailability:ranges});return true;
 });
}
// Type corrections change the directory record only. Linked IDs, snapshots and
// history remain intact. Rep edits deliberately cannot change classification.
export const canChangeEntityType=(actor,row)=>Boolean(row&&row.active!==false&&!row.aliasOf&&manager(actor?.role)&&canWriteScreen(actor,'accounts'));
export async function changeEntityType(cloud,expected,type){
 const actor=cloud.identity();
 check(!cloud.previewing?.()&&actor?.uid&&canChangeEntityType(actor,expected),'Manager directory edit access required.');
 check(Object.hasOwn(entityTypes,type)&&type!==expected.type,'Choose a different valid client type.');
 const pharmacyBoundary=(expected.type==='pharmacy')!==(type==='pharmacy');
 const warehouseBoundary=type==='warehouse';
 if(pharmacyBoundary||warehouseBoundary){
  // A pharmacy change would invalidate existing pharmacy-only financial
  // projections or forecast drafts. Do not mutate the linked history to fit.
  check(typeof cloud.readAllowed!=='function'||['orders','sales','forecasts'].every(c=>cloud.readAllowed(c)),'Ask the GM to change this type because linked history cannot be verified with your current access.');
  const linked=await Promise.all(['orders','sales','forecasts'].map(c=>cloud.list(c)));
  check(!linked.some(rows=>rows.some(x=>x.customerId===expected.id)),'This client has linked orders, sales or forecasts. Its type cannot be changed without reviewing the linked history.');
  check(!(expected.aliasDetails||[]).length,'This client has linked source aliases. Ask the GM to review the classification.');
 }
 return cloud.transaction(async tx=>{
  const row=await tx.get('entities',expected.id),fresh=cloud.identity();
  check(fresh?.uid===actor.uid&&canChangeEntityType(fresh,row)&&row.type===expected.type&&row.repId===expected.repId,'This client changed. Refresh and review before changing its type.');
  check(type!=='warehouse'||!visitAvailabilityRows(row).length,'Remove weekly visiting hours before changing this client to Warehouse.');
  tx.put('entities',expected.id,{...row,type});return true;
 });
}
// A new client can be registered directly from an order. No visit is required or created.
export async function createOrderPharmacy(cloud,form,dataset,{id=()=>crypto.randomUUID()}={}){
 const me=cloud.identity(),rep=me?.repId||me?.rep;
 check(!cloud.previewing?.()&&repEntityEditing(me)&&rep,'Client-directory additions are disabled for this representative.');
 const entityType=form.entityType||'pharmacy';
 check(['pharmacy','clinic'].includes(entityType),'Choose Pharmacy or Clinic for a trade account.');
 const draft=updateFoundation({entities:[],audit:[],assignments:{}},{type:'add',entityType,name:form.name,area:form.area},{role:me.role,rep,reps:dataset.reps,legacy:dataset.entities||dataset.customers,person:me.person,areaOptions:assignedAreaOptions(dataset,rep)},{id});
 const row=draft.entities[0];
 await cloud.create('entities',row.id,row);return row;
}
export function territoryGroups(entities){
 const groups=new Map();
 for(const x of entities){if(x.active===false||x.aliasOf||!x.repId)continue;
  const key=JSON.stringify([x.repId,x.governorate||'',x.area||'']);
  if(!groups.has(key))groups.set(key,{key,repId:x.repId,governorate:x.governorate||'',area:x.area||'',rows:[]});
  groups.get(key).rows.push(x);
 }
 return [...groups.values()].sort((a,b)=>a.area.localeCompare(b.area,'ar')||a.repId.localeCompare(b.repId));
}
export async function transferTerritory(cloud,group,dest,activeReps){
 check(!cloud.previewing?.()&&canManageRepEntityEditing(cloud.identity()),'Manager directory edit access required.');
 check(group&&group.rows.length&&group.rows.length<=400&&dest!==group.repId&&activeReps.some(r=>r.id===dest&&r.active!==false&&r.id!=='ONLINE'),'Select a different active representative; transfer at most 400 clients.');
 return cloud.transaction(async tx=>{
  const rows=await Promise.all(group.rows.map(x=>tx.get('entities',x.id)));
  check(rows.every(r=>r&&!r.aliasOf&&r.active!==false&&r.repId===group.repId&&(r.area||'')===group.area&&(r.governorate||'')===group.governorate),'A client assignment changed. Refresh and review the latest territory.');
  for(let i=0;i<rows.length;i++)tx.put('entities',group.rows[i].id,{...rows[i],repId:dest,rep:dest});
  return rows.length;
 });
}
const formInput=(label,key,value='',attrs='')=>field(label,'<input name="'+key+'" value="'+esc(value)+'" '+attrs+'>');
const visitFields=(row={})=>formInput('Preferred visit time','bestTime',row.bestTime||'','type="text" placeholder="HH:MM" maxlength="5"')+
 formInput('Frequency','frequency',row.frequency??'','type="number" min="1" max="99"')+
 field('Period','<select name="interval">'+[['','Not specified'],['month','Monthly'],['week','Weekly']].map(([v,l])=>'<option value="'+v+'" '+((row.interval||'')===v?'selected':'')+'>'+l+'</option>').join('')+'</select>');
const clientFields=(row={})=>formInput('Client name','name',row.name||'','required minlength="3" maxlength="120" dir="auto"')+
 formInput('Contact','contact',row.contact||'','maxlength="100" dir="auto"')+
 formInput('Phone','phone',row.phone||'','maxlength="32" type="tel"')+
 formInput('Address','address',row.address||'','maxlength="160" dir="auto"')+visitFields(row);
const repEditForm=row=>'<details class="nf-card"><summary>Edit client details</summary><p>Territory, type and historical records are protected.</p><form class="nf-grid" data-live="edit-entity"><input type="hidden" name="id" value="'+esc(row.id)+'">'+clientFields(row)+availabilityEditorMarkup(row)+(row.type==='doctor'?formInput('Specialty','specialty',row.specialty||'','maxlength="120" dir="auto"'):'')+'<button class="button primary">Save client details</button></form></details>';
const toggleMarkup=(u,editable)=>{
 const enabled=repEntityEditing(u);
 const state=enabled?'Enabled':'Disabled';
 return '<article class="nf-entry"><strong>'+esc(u.person||u.email)+'</strong><small>'+esc(u.repId)+' · Client, doctor & clinic additions and edits</small>'+
 (editable?'<form data-live="rep-toggle" class="nf-inline"><input type="hidden" name="email" value="'+esc(u.email)+'"><input type="hidden" name="enabled" value="'+(!enabled)+'"><button type="submit" role="switch" class="button '+(enabled?'primary':'ghost')+'" aria-label="Allow '+esc(u.person||u.email)+' to add and edit clients" aria-checked="'+enabled+'"><span aria-hidden="true">'+(enabled?'●':'○')+'</span> '+state+'</button></form>':'<p>'+state+'</p>')+'</article>';
};
export function mountLiveMaster(root,{cloud=globalThis.NexCloud,onChanged=()=>{},settings=false}={}){
 let data,input,query='',directoryFilter={},flash='',busy=false,clientPage=1;
 const expandedClients=new Set();
 const clientPageSize=16;
 const q=s=>root.querySelector(s);
 async function render({cached=false}={}){
  try{
   if(!cached||!data){input=await loadLiveInputs(cloud);data=projectLiveInputs(input);}
   const me=cloud.identity(),admin=manager(me.role),screen=settings?'settings':'accounts',adminEdit=admin&&canWriteScreen(me,screen),repId=me.repId||me.rep;
   const rs=data.reps.filter(r=>r.id!=='ONLINE'&&r.active!==false);
   const allowedTypes=Object.entries(entityTypes).filter(([k])=>adminEdit||repEntityTypes.has(k));
   const productForm=adminEdit?'<form data-live="product" class="nf-grid">'+field('SKU / ID','<input required name="id" maxlength="100">')+field('Product name','<input required name="name" maxlength="120">')+field('Category','<input required name="category">')+field('Commercial unit','<input required name="unit">')+field('Trade price (JOD)','<input required type="number" min="0.001" step="0.001" name="price">')+field('Public price (JOD)','<input type="number" min="0.001" step="0.001" name="publicPrice" placeholder="Optional">')+'<button class="button primary">Create product</button></form>':'';
   const mayAdd=adminEdit||repId&&repEntityEditing(me);
   const entityForm=mayAdd?'<section class="nf-card nx-directory-add" id="nx-dir-add"><h2>Add entity</h2><form data-live="entity" class="nf-grid">'+field('Type','<select required name="entityType">'+opts(allowedTypes.map(([id,name])=>({id,name})))+'</select>')+field('Area','<select required name="area">'+opts(adminEdit?[]:assignedAreaOptions(data,repId))+'</select>')+field('Representative',adminEdit?'<select required name="repId">'+opts(rs)+'</select>':'<input readonly value="'+esc(repId)+'" name="repId">')+clientFields()+availabilityEditorMarkup({},true)+'<button class="button primary">Add entity</button></form></section>':(!admin?'<section class="nf-card"><h2>Directory access</h2><p>View only · Your supervisor has disabled adding and editing clients. Existing records remain available.</p></section>':'');
   const products='<div class="nx-price-grid">'+data.products.map(p=>{const retail=publicPriceFor(p);return '<article class="nf-entry nx-price-card"><header><span class="nx-price-sku">'+esc(p.id)+'</span><strong dir="auto">'+esc(p.name)+'</strong><small>'+esc(p.category)+'</small></header>'+(adminEdit?'<form data-live="price"><input type="hidden" name="id" value="'+esc(p.id)+'"><div class="nx-price-columns"><label>Trade price <span>Pharmacies · JOD</span><input required name="price" type="number" min="0.001" step="0.001" value="'+esc(p.price)+'"></label><label>Public price <span>Website &amp; Instagram · JOD</span><input name="publicPrice" type="number" min="0.001" step="0.001" value="'+esc(retail??'')+'" placeholder="Not configured"></label></div><button class="button primary">Save prices</button></form>':'<div class="nx-price-columns"><div>Trade · JOD<strong>'+esc(p.price.toFixed(3))+'</strong></div><div>Public · JOD<strong>'+esc(retail===null?'Not configured':retail.toFixed(3))+'</strong></div></div>')+'</article>'}).join('')+'</div>';
   const directoryFields={...(admin?{rep:x=>x.repId}:{}),governorate:x=>x.governorate,area:x=>x.area,type:x=>x.type};
   const activeDirectory=data.entities.filter(x=>x.active!==false);
   const matchesSearch=x=>nameKey([x.name,x.area,x.governorate,x.contact,x.phone].join(' ')).includes(nameKey(query));
   const directoryRows=activeDirectory.filter(matchesSearch);
   directoryFilter=reconcileFacets(activeDirectory,directoryFields,directoryFilter);
   const directoryOptions=facetOptions(activeDirectory,directoryFields,directoryFilter,{rep:x=>rs.find(r=>r.id===x.repId)?.name||x.repId,type:x=>entityTypes[x.type]||x.type});
   const directoryControls='<div class="nf-grid">'+Object.entries(directoryOptions).map(([k,items])=>field({rep:'Representative',governorate:'Governorate',area:'Area',type:'Entity type'}[k],'<select data-directory-facet="'+k+'"><option value="">All</option>'+items.map(a=>'<option value="'+esc(a.id)+'" '+(a.id===directoryFilter[k]?'selected':'')+'>'+esc(a.name)+'</option>').join('')+'</select>')).join('')+'</div>';
   const renderClientRows=rows=>rows.map(e=>'<article class="nf-entry nx-client-card"><details class="nx-client-expander" data-client-expander="'+esc(e.id)+'" '+(expandedClients.has(e.id)?'open':'')+'><summary class="nx-client-summary" aria-label="'+esc(e.name)+' · Client details"><span class="nx-client-overview"><span class="nx-client-title"><strong dir="auto">'+esc(e.name)+'</strong></span><small><bdi>'+esc(e.area)+'</bdi> · <bdi>'+esc(rs.find(r=>r.id===e.repId)?.name||e.repId)+'</bdi></small></span><span class="nx-client-type" data-type="'+esc(e.type)+'">'+esc(entityTypes[e.type]||e.type)+'</span><span class="nx-client-expand-icon" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></span></summary><div class="nx-client-expanded"><p>'+[e.contact,e.phone].filter(Boolean).map(esc).join(' · ')+'</p>'+([e.address,e.bestTime,visitAvailabilityText(e),e.frequency?e.frequency+' / '+e.interval:'',e.specialty,e.sourceStatus,e.sourceSample,e.notes].filter(Boolean).map(x=>'<p dir="auto">'+esc(x)+'</p>').join(''))+((e.aliasDetails||[]).map(a=>'<details><summary>Source alias: '+esc(a.name)+'</summary>'+[a.contact,a.phone,a.address,a.specialty,a.sourceStatus,a.sourceSample,a.notes].filter(Boolean).map(v=>'<p dir="auto">'+esc(v)+'</p>').join('')+'</details>').join(''))+(adminEdit?'<form class="nf-inline" data-live="rename"><input type="hidden" name="id" value="'+esc(e.id)+'"><label>Client name <input name="name" required maxlength="120" value="'+esc(e.name)+'"></label><button class="button ghost">Save name</button></form>':'')+(adminEdit&&e.active!==false?'<details class="nf-card"><summary>Edit territory / assignment</summary><form class="nf-grid" data-live="assign"><input type="hidden" name="id" value="'+esc(e.id)+'">'+formInput('Governorate','governorate',e.governorate||e.area||'','required maxlength="100" dir="auto"')+formInput('Area','area',e.area,'required maxlength="100" dir="auto"')+field('Assigned representative','<select required name="repId">'+rs.map(r=>'<option value="'+esc(r.id)+'" '+(r.id===e.repId?'selected':'')+'>'+esc(r.name)+'</option>').join('')+'</select>')+'<button class="button primary">Save territory</button></form><small>Existing orders and historical sales stay with their original representative.</small></details>':'')+(canChangeEntityType(me,e)&&!cloud.previewing?.()?'<details class="nf-card nx-client-type-edit"><summary>Change Type</summary><p>Correct the classification without changing this client ID, territory or records. Clients linked to orders, sales or forecasts cannot cross the pharmacy/warehouse boundary.</p><form class="nf-inline" data-live="change-type"><input type="hidden" name="id" value="'+esc(e.id)+'">'+field('Client type','<select required name="type">'+Object.entries(entityTypes).map(([v,label])=>'<option value="'+esc(v)+'" '+(v===e.type?'selected':'')+'>'+esc(label)+'</option>').join('')+'</select>')+'<button class="button ghost">Save type</button></form></details>':'')+(repOwnsEntity(me,e)?repEditForm(e):'')+(adminEdit&&visitAvailabilityTypes.has(e.type)?'<details class="nf-card"><summary>Edit weekly visiting hours</summary><form data-live="availability"><input type="hidden" name="id" value="'+esc(e.id)+'">'+availabilityEditorMarkup(e)+'<button class="button primary">Save visiting hours</button></form></details>':'')+(canArchiveEntity(me,e)&&!cloud.previewing?.()?'<form class="nf-inline" data-live="archive-entity"><input type="hidden" name="id" value="'+esc(e.id)+'"><button type="submit" class="button ghost">Remove '+esc(entityTypes[e.type]?.toLowerCase()||e.type)+'</button></form>':'')+'</div></details></article>').join('');
   const renderClients=rows=>{const all=facetRows(rows,directoryFields,directoryFilter),pages=Math.max(1,Math.ceil(all.length/clientPageSize));clientPage=Math.min(Math.max(clientPage,1),pages);const start=(clientPage-1)*clientPageSize,shown=all.slice(start,start+clientPageSize);return '<div class="nx-directory-count" role="status">'+(all.length?'Showing '+(start+1)+'–'+(start+shown.length)+' of '+all.length+' clients':'No matching clients')+'</div>'+renderClientRows(shown)+(pages>1?'<nav class="nx-directory-pagination" aria-label="Client result pages"><button type="button" class="button ghost" data-directory-page="prev" '+(clientPage===1?'disabled':'')+'>Previous</button><span>Page '+clientPage+' of '+pages+'</span><button type="button" class="button ghost" data-directory-page="next" '+(clientPage===pages?'disabled':'')+'>Next</button></nav>':'');};
   const entities=renderClients(directoryRows),archivedClients=admin?data.entities.filter(x=>x.active===false&&x.archivedAt):[];
   const archivePanel=archivedClients.length?'<details class="nf-card" id="nx-dir-archive"><summary>Archived clients ('+archivedClients.length+')</summary><p>Removed from the active directory. Original records and linked history are retained.</p>'+archivedClients.map(x=>'<article class="nf-entry"><strong><bdi>'+esc(x.name)+'</bdi> · '+esc(entityTypes[x.type]||x.type)+'</strong><small>'+esc(x.area)+' · '+esc(rs.find(r=>r.id===x.repId)?.name||x.repId)+'</small>'+(canRestoreEntity(me,x)&&!cloud.previewing?.()?'<form class="nf-inline" data-live="restore-entity"><input type="hidden" name="id" value="'+esc(x.id)+'"><button type="submit" class="button ghost">Restore client</button></form>':'')+'</article>').join('')+'</details>':'';
   const boundUsers=admin?input.collections.users.filter(u=>repRole(u.role)&&u.active&&!u.deleted&&input.collections.repSlots.some(s=>s.repId===u.repId&&s.email===u.email)):[];
   const groups=territoryGroups(data.entities).filter(g=>rs.some(r=>r.id===g.repId));
   const territoryPanel=adminEdit?'<section class="nf-card" id="nx-dir-territories"><h2>Representative territories</h2><p>Transfer existing clients by area to another representative. Historical orders and sales are not changed. Review any pending orders before transferring clients. For individual corrections use Edit territory / assignment below.</p><form data-live="territory-transfer" class="nf-grid">'+field('Current representative / area','<select required name="group">'+opts(groups.map(g=>({id:g.key,name:(rs.find(r=>r.id===g.repId)?.name||g.repId)+' · '+(g.governorate||'—')+' / '+(g.area||'—')+' ('+g.rows.length+')'})))+'</select>')+field('New representative','<select required name="repId">'+opts(rs)+'</select>')+'<button class="button primary">Transfer area clients</button></form></section>':'';
   const coveragePanel='<section class="nf-card nx-directory-coverage" id="nx-dir-areas"><h2>Assigned areas</h2><p>Official coverage list, including areas without existing customers. Historical client assignments are unchanged.</p>'+rs.filter(r=>admin||r.id===repId).map(r=>{const slot=input.collections.repSlots?.find(s=>s.repId===r.id),configured=data.territoryAreas[r.id];return '<article class="nf-entry"><strong>'+esc(r.name)+'</strong><small>'+ (configured?configured.length+' assigned areas':'No coverage list configured')+'</small>'+(configured?'<p dir="auto">'+configured.map(x=>esc(x.name)).join(' · ')+'</p>':'')+(adminEdit&&slot?'<details><summary>Edit assigned areas</summary><form data-live="coverage"><input type="hidden" name="repId" value="'+esc(r.id)+'"><label>Governorate / Area, one per line; optional display label after |<textarea name="areas" rows="8" maxlength="6000" dir="auto">'+esc(slot.coverageAreas||'')+'</textarea></label><button class="button primary">Save assigned areas</button></form></details>':'')+'</article>'}).join('')+'</section>';
   const accessPanel=admin?'<section class="nf-card" id="nx-dir-access"><h2>Representative directory editing</h2><p>Enable or disable each representative’s permission to add and edit their own clients and doctors. Their existing records remain visible.</p><div class="nf-list">'+boundUsers.map(u=>toggleMarkup(u,canManageRepEntityEditing(me))).join('')+'</div></section>':'';
   const directoryJump=(id,label,primary=false)=>'<button class="button '+(primary?'primary':'ghost')+'" type="button" data-directory-jump="'+id+'">'+label+'</button>';
   const quickNav='<nav class="nx-directory-quick" aria-label="Directory shortcuts">'+(mayAdd?directoryJump('nx-dir-add','+ Add entity',true):'')+directoryJump('nx-dir-find','Find clients')+directoryJump('nx-dir-areas','Assigned areas')+(territoryPanel?directoryJump('nx-dir-territories','Transfer area'):'')+(accessPanel?directoryJump('nx-dir-access','Directory permissions'):'')+(archivePanel?directoryJump('nx-dir-archive','Archived clients'):'')+'</nav>';
   root.innerHTML='<div class="nf '+(settings?'':'nx-directory-view')+'"><header class="nf-head"><small>NEX WELLNESS · MASTER DATA</small><h1>'+(settings?'Product master':'Client directory')+'</h1><p>'+(settings?'Manage trade and public prices independently. Existing online quotes are retained.':'Find, add and maintain your clients and assigned territories.')+'</p></header><p class="nf-feedback" role="status" aria-live="polite">'+esc(flash)+'</p>'+(settings?'<section class="nf-card"><h2>Products</h2>'+products+(productForm?'<details class="nx-product-create"><summary>+ Add a product</summary>'+productForm+'</details>':'')+'</section>':quickNav+'<section class="nf-card nx-directory-find" id="nx-dir-find"><h2>Find and manage clients</h2><p>Search or filter by name, type or area. Edit client details or remove a client without losing its history.</p><label class="nx-directory-search">Search <input type="search" id="nx-live-search" placeholder="Name, area or contact" dir="auto" value="'+esc(query)+'"></label>'+directoryControls+'<div class="nf-list" data-client-list>'+entities+'</div></section>'+entityForm+coveragePanel+territoryPanel+accessPanel+archivePanel)+'</div>';
   const addForm=q('[data-live="entity"]');if(adminEdit&&addForm){const repSelect=addForm.elements.repId,areaSelect=addForm.elements.area;repSelect.onchange=()=>{areaSelect.innerHTML=opts(assignedAreaOptions(data,repSelect.value));};}
   syncAvailabilityEditors(root);
   const repaintClients=()=>{q('[data-client-list]').innerHTML=renderClients(activeDirectory.filter(matchesSearch));};
   const search=q('#nx-live-search');if(search)search.oninput=()=>{query=search.value;clientPage=1;repaintClients();};
   root.onclick=e=>{const jump=e.target.closest('[data-directory-jump]'),pager=e.target.closest('[data-directory-page]');if(jump){const target=q('#'+jump.dataset.directoryJump);if(target){if(target.tagName==='DETAILS')target.open=true;target.scrollIntoView({block:'start',behavior:'auto'});target.querySelector('h2,summary')?.setAttribute('tabindex','-1');target.querySelector('h2,summary')?.focus({preventScroll:true});}return;}if(pager&&!pager.disabled){clientPage+=pager.dataset.directoryPage==='next'?1:-1;repaintClients();q('#nx-dir-find')?.scrollIntoView({block:'start',behavior:'auto'});q('[data-directory-page='+pager.dataset.directoryPage+']')?.focus({preventScroll:true});}};
   for(const select of root.querySelectorAll('[data-directory-facet]'))select.onchange=()=>{directoryFilter=reconcileFacets(activeDirectory,directoryFields,directoryFilter,{[select.dataset.directoryFacet]:select.value});clientPage=1;void render({cached:true});};
  }catch(e){root.textContent='Live data not loaded: '+e.message;}
 }
 bindAvailabilityEditors(root);
 root.addEventListener('toggle',e=>{const card=e.target;if(card.matches?.('[data-client-expander]')){if(card.open)expandedClients.add(card.dataset.clientExpander);else expandedClients.delete(card.dataset.clientExpander);}},true);
 root.onsubmit=async e=>{
  const action=e.target.dataset.live;if(!action)return;e.preventDefault();if(busy)return;
  busy=true;const f=Object.fromEntries(new FormData(e.target));const button=e.submitter;if(button)button.disabled=true;
  try{
   const me=cloud.identity(),admin=manager(me.role),adminEdit=admin&&canWriteScreen(me,settings?'settings':'accounts');
   check(!cloud.previewing?.(),'Owner preview is read-only.');
   if(action==='product'||action==='price'){
    check(adminEdit,'Manager edit access required');const price=money(f.price),retail=String(f.publicPrice??'').trim()===''?null:money(f.publicPrice);check(price!==null&&price>0,'Invalid trading price');check(String(f.publicPrice??'').trim()===''||retail!==null&&retail>0,'Invalid public price');let row;
    if(action==='product'){check(idOK(f.id)&&required(f.name)&&required(f.category)&&required(f.unit),'Complete valid product fields');check(!pick(data.products,f.id),'SKU already exists');row={id:f.id,name:f.name.trim(),category:f.category.trim(),unit:f.unit.trim(),price:price/1000,active:true,...(retail!==null?{publicPrice:retail/1000}:{})};}
    else{const p=pick(data.products,f.id);check(p,'Product unavailable');const currentPublic=publicPriceFor(p);check(retail!==null||currentPublic===null,'Enter the public price or keep the existing value.');const patch={...(price/1000!==p.price?{price:price/1000}:{}),...(retail!==null&&retail/1000!==currentPublic?{publicPrice:retail/1000}:{})};if(Object.keys(patch).length)await updateMasterFields(cloud,'products',p.id,{price:p.price,publicPrice:currentPublic},patch);}
    if(action==='product')await cloud.create('products',row.id,row);
   }else if(action==='entity'){
    check(adminEdit||(repEntityEditing(me)&&repEntityTypes.has(f.entityType)&&f.repId===(me.repId||me.rep)),'Client-directory edits are disabled or this assignment/type is not allowed.');
    const s=updateFoundation({entities:[],audit:[],assignments:{}},{type:'add',...f},{role:me.role,rep:f.repId,reps:data.reps,legacy:data.entities,person:me.person,areaOptions:assignedAreaOptions(data,f.repId)},{id:()=>crypto.randomUUID()});
    const row=s.entities[0];await cloud.put('entities',row.id,row);
   }else if(action==='edit-entity'){
    const row=pick(data.entities,f.id);check(row,'Client unavailable');
    const patch=repEntityPatch(me,row,f);
    if(Object.hasOwn(patch,'name'))check(!data.entities.some(x=>x.id!==row.id&&x.type===row.type&&(x.type==='pharmacy'?pharmacyKey(x.name)===pharmacyKey(patch.name):nameKey(x.name)===nameKey(patch.name))&&nameKey(x.area)===nameKey(row.area)&&(!x.governorate||nameKey(x.governorate)===nameKey(row.governorate))),'An entity with this type, name and area already exists.');
    await updateRepEntity(cloud,row,patch);
   }else if(action==='change-type'){
    const row=pick(data.entities,f.id);check(canChangeEntityType(me,row),'Manager directory edit access required.');
    check(!data.entities.some(x=>x.id!==row.id&&x.active!==false&&x.type===f.type&&nameKey(x.area)===nameKey(row.area)&&nameKey(x.governorate)===nameKey(row.governorate)&&(f.type==='pharmacy'?pharmacyKey(x.name)===pharmacyKey(row.name):nameKey(x.name)===nameKey(row.name))),'An active client with the same type, name and area already exists. Review it first.');
    await changeEntityType(cloud,row,f.type);expandedClients.add(row.id);flash='Client type updated. Linked history remains unchanged.';await onChanged();await render();return;
   }else if(action==='availability'){
    const row=pick(data.entities,f.id),availability=readAvailabilityForm(f);check(adminEdit&&row&&availability!==undefined,'Manager directory edit access required.');
    await updateManagerVisitAvailability(cloud,row,availability);flash='Weekly visiting hours saved.';await onChanged();await render();return;
   }else if(action==='archive-entity'||action==='restore-entity'){
    const row=pick(data.entities,f.id),restore=action==='restore-entity';check(restore?canRestoreEntity(me,row):canArchiveEntity(me,row),'This directory action is disabled or unavailable.');
    if(!confirm(restore?'Restore '+row.name+' to the active directory?':'Remove '+row.name+' from the active directory? Existing sales, orders and visits stay in the history.')){if(button)button.disabled=false;return;}
    if(restore){await restoreEntity(cloud,row);flash='Client restored to active directory.';}else{await archiveEntity(cloud,row);flash='Client removed from active directory.';}
    await onChanged();await render();return;
   }else if(action==='rep-toggle'){
    check(canManageRepEntityEditing(me)&&['true','false'].includes(f.enabled),'Not authorized to manage directory access.');
    const current=input.collections.users.find(u=>u.email===f.email&&repRole(u.role)&&u.active&&!u.deleted);check(current,'Representative unavailable');
    await cloud.setRepEntityEditing(f.email,f.enabled==='true');
    flash=(current.person||current.email)+': client-directory editing '+(f.enabled==='true'?'enabled.':'disabled.');
    await onChanged();await render();return;
   }else if(action==='rename'){
    const row=pick(data.entities,f.id);check(adminEdit&&row&&required(f.name,120),'Valid client name and manager directory edit access required');await updateMasterFields(cloud,'entities',row.id,{name:row.name},{name:f.name.trim()});
   }else if(action==='coverage'){
    check(adminEdit&&canManageRepEntityEditing(me),'Manager directory edit access required.');
    const slot=input.collections.repSlots.find(s=>s.repId===f.repId);check(slot&&slot.email,'Choose an active bound representative.');
    const raw=String(f.areas||'').trim();check(raw.length<=6000,'Area list too long.');parseCoverage(raw);
    await cloud.setRepCoverage(slot.repId,slot.coverageAreas||'',raw);
    flash='Assigned areas saved.';await onChanged();await render();return;
   }else if(action==='territory-transfer'){
    check(adminEdit,'Manager edit access required.');
    const group=territoryGroups(data.entities).find(g=>g.key===f.group);
    check(group&&f.repId!==group.repId,'Choose an area and a different representative.');
    const dest=data.reps.find(r=>r.id===f.repId&&r.active!==false&&r.id!=='ONLINE');check(dest,'Invalid representative');
    if(!confirm('Transfer '+group.rows.length+' clients in '+group.area+' to '+dest.name+'? Existing orders and sales are not reassigned.')){if(button)button.disabled=false;return;}
    const n=await transferTerritory(cloud,group,dest.id,data.reps);flash=n+' clients transferred.';await onChanged();await render();return;
   }else if(action==='assign'){
    check(adminEdit&&data.reps.some(r=>r.id===f.repId&&r.active!==false),'Invalid representative');const row=pick(data.entities,f.id);check(row,'Entity unavailable');const area=required(f.area,100),governorate=required(f.governorate,100);check(area&&governorate,'Enter an area and governorate.');await updateMasterFields(cloud,'entities',row.id,{repId:row.repId,rep:row.rep,area:row.area,governorate:row.governorate},{repId:f.repId,rep:f.repId,area,governorate});
   }else throw Error('Unknown directory action.');
   flash='Saved to cloud';await onChanged();await render();
  }catch(err){
   flash=err.message;const status=q('[role=status]');if(status)status.textContent=flash;
   if(button)button.disabled=false;
  }finally{busy=false;}
 };
 return render();
}
