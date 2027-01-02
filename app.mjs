import {canReadScreen,canWriteScreen,canReadCollection,repEntityEditing} from './nex-access.mjs?v=2027010206';
import {mountMigrationReview} from './nex-migration-review.mjs?v=2027010206';
import {mountBackup} from './nex-backup.mjs?v=2027010206';
import {cloud,isLive,mountUserAdmin} from './nex-cloud.mjs?v=2027010206';
import {loadLiveInputs,projectLiveInputs,mountLiveMaster,mountLiveImport,createOrderPharmacy} from './nex-live-data.mjs?v=2027010206';
const live=isLive();
import {mountLiveOperations} from './live-operations.mjs?v=2027010206';
import {pharmacyReceiptKpi,pharmacyCollectionPanel,orderFinanceProjection} from './nex-pharmacy-collections.mjs?v=2027010206';
import {renderExecutiveDashboard} from './nex-executive-dashboard.mjs?v=2027010206';
import {createKpiRoller} from './kpi-roll.mjs?v=2027010206';
import {startProductCarousel} from './product-carousel.mjs?v=2027010206';
import {createNotifications} from './notifications.mjs?v=2027010206';
import {generateDataset} from './data.mjs?v=2027010206';
import {catalog,routine,store,catalogForProduct} from './brand.mjs?v=2027010206';
import {createAnalytics} from './analytics.mjs?v=2027010206';
import {createOrderDB} from './order-db.mjs?v=2027010206';
import {orderRows,orderVisible} from './order-model.mjs?v=2027010206';
import {buildOrderStudio,buildNexStock} from './order-studio.mjs?v=2027010206';

import {teamRoles,defaultNames,isRep} from './team.mjs?v=2027010206';

import {mountNexCrm,getVisits} from './nex-crm.mjs?v=2027010206';
import {installAutocomplete} from './nex-filters.mjs?v=2027010206';
import {mountField} from './nex-field.mjs?v=2027010206';
import {mountOnline,mountPerformance} from './nex-performance.mjs?v=2027010206';
import {mountPeople} from './nex-people.mjs?v=2027010206';
import {mountReleaseNotes} from './nex-whats-new.mjs?v=2027010206';
import {approvedPharmacies} from './nex-pharmacies.mjs?v=2027010206';
import {mountFoundation,readFoundation,directoryRows,foundationKey} from './nex-foundation.mjs?v=2027010206';

const $=id=>document.getElementById(id);
const kpiRoller=createKpiRoller($("view"));
const searchKey=value=>String(value??'').toLowerCase().normalize('NFKC').replace(/[\u0640\u064b-\u065f\u0670]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').trim();
const directoryPageSize=12;
const movementPageSize=50;
const arabicName=value=>`<bdi lang="ar">${E(value)}</bdi>`;
const E=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const fmt=new Intl.NumberFormat('en-JO',{maximumFractionDigits:0});
const dec=new Intl.NumberFormat('en-JO',{maximumFractionDigits:1});
const money=v=>v==null?'—':`JOD ${fmt.format(v)}`;
const units=v=>v==null?'—':fmt.format(v);
const pct=v=>v==null?'—':`${dec.format(v*100)}%`;
const signed=v=>v==null?'—':`${v>0?'+':''}${pct(v)}`;
const icons={
 dashboard:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 opportunities:'M12 22a10 10 0 1 1 10-10 M8 13l3 3 8-9 M15 3h6v6',
 follow:'M5 3h14v18H5z M8 8h8 M8 12h8 M8 16h5',
 orders:'M6 3h9l3 3v15H6z M14 3v4h4 M9 11h6 M9 15h6',
 catalog:'M3 4h18v15H3z M3 9h18 M12 9v10 M8 14h8',
 customer:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2',
 accounts:'M3 21V5h18v16z M8 9h8 M12 6v6 M7 16h3m4 0h3',
 visits:'M12 21s6-4 6-10a6 6 0 0 0-12 0c0 6 6 10 6 10z M12 8v6m-3-3h6',
 finance:'M4 5h16v14H4z M8 10h8m-8 4h5',
 stock:'M3 7l9-4 9 4v10l-9 4-9-4z M3 7l9 4 9-4 M12 11v10 M7 5l10 4',
 more:'M5 6h14 M5 12h14 M5 18h14',
 filter:'M3 5h18l-7 8v6l-4 2v-8z', arrow:'M4 12h15m-6-6 6 6-6 6'
};
const icon=name=>`<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]||icons.dashboard}"/></svg>`;
const pages=[
 ['dashboard','Sales Dashboard','Sales','Net sales, target attainment and performance by product or territory.'],
 ['opportunities','Sales Opportunities','Gaps','Spot pharmacies with no positive sales under your current filters.'],
 ['follow','Follow-up Priorities','Actions','Turn declines and missed coverage into a field action list.'],
 ['customer','Pharmacy Profile','Pharmacies','Review one pharmacy, its order history and product mix.'],
 ['catalog','Product Edit','Catalog','The products in the NEX Wellness collection.'],
 ['orders','Orders','Orders','Trade orders, payment terms and approvals.'],
 ['accounts','Client Directory','Clients','Add and assign pharmacies, doctors, warehouses and health centers.'],
 ['settings','Workspace Settings','Settings','Manage product prices and demo profiles.'],
 ['stock','Stock','Stock','Warehouse availability across the NEX product line.'],
 ['finance','Finance and Collections','Finance','Invoice balances, COD, receivables and supporting documents.'],
 ['visits','Field Visits','Visits','Log pharmacy visits and track commercial follow-up.'],
 ['plan','Monthly Field Plan','Field Plan','Plan visits by territory and frequency.'],
 ['gifts','Gift Register','Gifts','Track your gifts and their monthly internal cost.'],
 ['online','Online Orders','Online','Record orders from Instagram and the website.'],
 ['forecast','Sales Forecast','Forecast','Forecast sales for each pharmacy and product.'],
 ['targets','Targets and Performance','Targets','Track sales and visit targets separately.'],
 ['people','People and Payroll','People','Manage leave, salaries, commission and social security.'], ['users','User access','Users','Manage approved Google accounts.'],['import','Import business data','Import','Import real source data.'],['migration','Historical migration review','Migration review','Review imported evidence without operational postings.'],['backup','Backup & recovery','Backup','Export a private checked copy and compare recovery records.']
];
const names=defaultNames.slice();
const selectable=id=>live?cloud.identity()?.role===id:id==='country'||!readFoundation().inactive[id];
let roleSeeds=teamRoles(names).map(r=>[r.id,r.label,r.description,r.person]);
let selectedRole='country';
const workspaces={
 mr:{title:'My Sales Dashboard',kicker:'MY TERRITORY',description:'Start with your own target, pharmacies and products.',rank:['item','area','customer'],quick:null,locked:['team','supervisor','rep'],tone:'territory'},
 supervisor:{title:'Commercial Supervisor',kicker:'COMMERCIAL TEAM',description:'Track performance, review orders and coach your team.',rank:['rep','area','item','customer'],quick:'rep',locked:['supervisor'],tone:'team'},
 country:{title:'GM Dashboard',kicker:'BUSINESS OVERVIEW',description:'Lead the commercial team and make final order and payment decisions.',rank:['unit','team','rep','area','item','customer','category'],quick:'unit',locked:[],tone:'national'}
};
const canOpenOrders=()=>isRep(role)||['supervisor','country'].includes(role);
const canViewPage=id=>canOpenOrders()&&(live?canReadScreen(cloud.identity(),id):(!['users','import','backup','migration','finance'].includes(id)&&(id!=='online'||['supervisor','country'].includes(role))));
const firstPage=()=>pages.find(([id])=>canViewPage(id))?.[0]||'no-access';
const readOnlyView=()=>live&&(cloud.previewing()||!canWriteScreen(cloud.identity(),page));
const mutators='form[data-live],form[data-live-op],form[data-people-form],form[data-online-form],form[data-nxcrm-entry],form[data-gift-form],form[data-sales-form],[data-gift-issue],[data-pharmacy-sync],form#nx-new-user,[data-ow="new"],[data-ow="edit"],[data-ow="save"],[data-ow="decide"],[data-nxcrm-toggle],[data-online-edit],[data-action="edit"],[data-action="toggle"],[data-action="delete"],[data-action="restore"],[data-bind],#nua-add';
function enforceReadOnly(){
 if(!readOnlyView())return;
 // View-only supervision removes mutation controls; owner preview retains
 // controls for an edit-capable target, disabled so the owner can inspect them.
 const inspect=cloud.previewing()&&canWriteScreen(cloud.identity(),page);
 $('view').querySelectorAll(mutators).forEach(x=>{
  if(!inspect){x.hidden=true;return;}
  x.querySelectorAll('input,button,select,textarea').forEach(y=>y.disabled=true);
  if(x.matches('button,input,select,textarea'))x.disabled=true;
 });
}
if(live){
 const gate=e=>{if(readOnlyView()&&e.target.closest?.(mutators)){e.preventDefault();e.stopImmediatePropagation();}};
 $('view').addEventListener('submit',gate,true);
 $('view').addEventListener('click',gate,true);
 new MutationObserver(enforceReadOnly).observe($('view'),{subtree:true,childList:true});
}

const workspace=()=>workspaces[isRep(role)?'mr':role]||workspaces.country;
const buRole=()=>false;
const rankLabels={item:'Products',area:'Areas',team:'Teams',rep:'Representatives',category:'Categories',customer:'Pharmacies',unit:'Business units'};
const roleCopy={
 mr:{opportunities:'Find your next pharmacy visit and see where your products have not sold.',follow:'Prioritize your own pharmacies for the next field visit.',customer:'Review a pharmacy assigned to your territory.'},
 supervisor:{opportunities:'Identify pharmacy coverage gaps across your representatives.',follow:'Compare representatives and see which accounts need coaching or follow-up.',customer:'Review an account across your district and see its assigned representative.'},
 country:{opportunities:'See coverage gaps across Jordan and narrow them by unit or territory.',follow:'Prioritize below-plan teams and compare national recovery opportunities.',customer:'Review a Jordan account and its performance across both portfolios.'}
};
function resetRank(){rank=workspace().rank[0]}
function roleRoute(id){
 const u=new URL(location.href);
 if(id)u.searchParams.set('role',id);else u.searchParams.delete('role');
 history.replaceState(null,'',u);
}
function roleMetrics(secondary=false){
 const k=result.kpis, reps=result.groups.rep||[], teams=result.groups.team||[], items=result.groups.item||[];
 const below=rows=>rows.filter(x=>x.target>0&&x.net<x.target).length;
 const sale=kpi(isRep(role)?'My net sales':'Net sales',money(k.net),!k.transactions?'No recorded sales lines':k.previous==null?'No previous-year dataset':`${signed(k.growth)} vs matched period`,k.growth==null?'':k.growth<0?'red':'green');
 const plan=kpi('Target achievement',pct(k.achievement),k.target>0?`Target ${money(k.target)}`:'No matched value target configured',k.achievement==null?'':k.achievement<1?'red':'green');
 const coverage=kpi('Coverage',pct(k.coverage),`${units(k.active)} of ${units(k.eligible)} eligible pharmacies`,k.coverage==null?'':k.coverage<.5?'red':'green');
 const customers=kpi(isRep(role)?'My active pharmacies':'Active pharmacies',units(k.active),`${units(k.transactions)} sales and return lines`);
 let extra;
 if(isRep(role))extra=kpi('Opportunities',units(result.opportunities.length),'Pharmacies without a purchase')+kpi('Net units',filters.item?units(k.units):'—',filters.item?'Returns included':'Select one product');
 else if(role==='supervisor')extra=kpi('Representatives in scope',units(reps.length),'With activity or an assigned target')+kpi('Reps below target',units(below(reps)),'Coaching priority',below(reps)?'red':'green');
 else if(buRole())extra=kpi('Bonus %',pct(k.bonusRate),`${units(k.bonus)} bonus units ÷ ${units(k.units)} net units`)+kpi('Products sold',units(items.filter(x=>x.net>0).length),'Positive net sales in this portfolio');
 else extra=kpi('Business units',units((result.groups.unit||[]).length),'Commercial portfolios in scope')+kpi('Teams below target',units(below(teams)),`${units(teams.length)} teams in current scope`,below(teams)?'red':'green');
 return secondary?`<div class="summary-grid role-signals">${extra}</div>`:`<div class="summary-grid dashboard-kpis">${sale}${plan}${customers}${coverage}</div>`;
}
function comparison(key,title,sub){
 const list=result.groups[key]||[];
 return panel(title,sub,list.length?`<div class="table-wrap"><table class="comparison-table"><thead><tr><th>Scope</th><th>Target</th><th>Achievement</th><th>YoY</th>${buRole()?'<th>Bonus %</th>':''}<th>Net sales</th></tr></thead><tbody>${list.slice(0,12).map(x=>{
 const achievement=x.target>0?x.net/x.target:null,growth=x.previous>0?(x.net-x.previous)/x.previous:null;
 return `<tr><td><button type="button" class="text-link" data-drill="${key}" data-value="${E(x.id)}">${E(x.label)}</button></td><td>${E(money(x.target))}</td><td><span class="badge ${achievement==null?'':achievement<1?'red':'green'}">${E(pct(achievement))}</span></td><td>${E(signed(growth))}</td>${buRole()?`<td>${E(pct(x.units>0?x.bonus/x.units:null))}</td>`:''}<td>${E(money(x.net))}</td></tr>`;
 }).join('')}</tbody></table></div>`:empty('No matching performance for this scope.'));
}
function personalTarget(){
 return panel('Sales vs Target','Your matched sales and assigned target by reporting period.',`<div class="table-wrap"><table class="comparison-table"><thead><tr><th>Period</th><th>Target</th><th>Achievement</th><th>Net sales</th></tr></thead><tbody>${result.trend.map(x=>`<tr><td>${E(x.label)}</td><td>${E(money(x.target))}</td><td><span class="badge ${x.target>0&&x.net<x.target?'red':'green'}">${E(pct(x.target>0?x.net/x.target:null))}</span></td><td>${E(money(x.net))}</td></tr>`).join('')}</tbody></table></div>`);
}
function portfolio(){
 const list=result.groups.category||[],headline='Portfolio mix';
 const total=Math.max(0,result.kpis.net);
 return panel(headline,'Category share within this business unit. Select a category to explore.',list.length?`<div class="rankings portfolio-mix">${list.map((c,i)=>`<button class="rank-row" type="button" data-drill="category" data-value="${E(c.id)}"><span>${String(i+1).padStart(2,'0')}</span><div><strong>${E(c.label)}</strong><span class="rank-track"><i style="width:${Math.min(100,Math.max(0,total?100*c.net/total:0))}%"></i></span></div><b>${E(pct(total?c.net/total:null))}</b></button>`).join('')}</div>`:empty('No matching categories.'));
}
function roleAnalysis(){
 if(isRep(role))return personalTarget();
 if(role==='supervisor')return comparison('rep','Representative sales comparison','Your district representatives. Select a rep to filter the workspace.');
 if(role==='country')return comparison('unit','Business unit sales comparison','Compare country-level commercial portfolios, or open a unit to drill down.')
 + `<div class="dash-grid role-grid-detail">${comparison('team','Team sales comparison','National team performance and target achievement.')}${comparison('rep','Representative sales comparison','Top representatives across Jordan in this selection.')}</div>`;
 return `<div class="dash-grid role-grid-detail">${portfolio()}${comparison('team','Team sales comparison','Teams selling products from this portfolio.')}</div>`
 + comparison('rep','Representative sales comparison','Field team performance, including weighted bonus % for this unit.');
}
const facetNames={governorate:'Governorate',area:'Area',segment:'Account tier',unit:'Business unit',category:'Category',item:'Product',supervisor:'Supervisor',team:'Team',rep:'Representative',customer:'Pharmacy'};
const facets=Object.keys(facetNames);
const monthNames=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const initial=()=>({year:live?new Date().getFullYear():2026,period:'YTD',month:live?new Date().getMonth()+1:12});
let data, analytics, result, baseResult, role='country', page='dashboard', rank='item', linePage=1;
const releaseNotes=mountReleaseNotes({dialog:$('nx-release-notes'),trigger:$('open-release-notes'),getProfile:()=>$('shell').hidden?'':role,storage:(()=>{if(live)return null;try{return localStorage}catch{return null}})()});
let filters=initial(), filterDraft=null, search='', order='net', ascending=false, prompt=null, saved={};
let dashboardTab='overview',quickOpen=false,directorySearch='',directoryLimit=directoryPageSize;
let movementPage=1,movementMonth=0,exporting=false;
let orderDB, orderStudio, stockStudio, notificationCenter, orderState, postedKey='',baseCustomers=[],basePrices=[];
const specialtyPages=new Set(['orders','accounts','visits','stock','finance','catalog','settings','plan','gifts','online','forecast','targets','people','users','import','backup','migration']);
const inboxPages=new Set(['dashboard','orders','accounts','stock','visits']);
const demoContext=()=>({role,rep:roleEntry()?.repId,person:roleEntry()?.person,customers:data.customers,reps:data.reps,supervisorName:data.roles.find(x=>x.id==='supervisor')?.person,gmName:data.roles.find(x=>x.id==='country')?.person,demoExamples:!live,live,cloud,products:data.products,orders:orderState||{orders:[]},profiles:data.roles,salesRows:data.rows,postedRows:orderRows(orderState||{orders:[]}),territoryAreas:data.territoryAreas,entities:currentEntities().filter(x=>x.type!=='pharmacy')});
function legacyEntities(){const ids=new Set(baseCustomers.map(x=>x.id));return [...baseCustomers,...approvedPharmacies().filter(x=>!ids.has(x.id))];}
function currentEntities(){if(live)return data?.entities||data?.customers||[];return directoryRows(readFoundation(),legacyEntities());}
function foundationContext(){return {...demoContext(),legacy:legacyEntities(),products:data.products,orders:orderState||{orders:[]},profiles:data.roles};}
function syncFoundationProfiles(){if(live)return;
 const f=readFoundation(), roles=teamRoles(defaultNames);
 roles.forEach((r,i)=>{names[i]=f.profiles[r.id]||r.person;roleSeeds[i][3]=names[i];});
 if(!data)return;
 data.roles.forEach((r,i)=>r.person=names[i]);
 data.reps.forEach((r,i)=>r.name=names[i]);
 data.products.forEach((p,i)=>p.price=Object.hasOwn(f.prices,p.id)?f.prices[p.id]/1000:basePrices[i]);
}
function mergeApprovedPharmacies(){if(live)return false;
 const directory=currentEntities(),changedDirectory=JSON.stringify(data.orderEntities||[])!==JSON.stringify(directory);
 data.orderEntities=directory;
 const next=data.orderEntities.filter(x=>x.type==='pharmacy'&&data.reps.some(r=>r.id===x.repId)).map(x=>({...x,segment:x.segment||'B',governorate:x.governorate||x.area}));
 if(!changedDirectory&&JSON.stringify(data.customers)===JSON.stringify(next))return false;
 data.customers.splice(0,data.customers.length,...next);
 postedKey='';
 reloadSales(orderState||{orders:[]});
 return true;
}
let liveInputs=null,liveRevision={},liveSubscriptions=[];
function applyLiveInputs(){
 if(!liveInputs||!data)return;
 const d=projectLiveInputs(liveInputs);Object.assign(data,d);baseCustomers=data.customers.slice();basePrices=data.products.map(p=>p.price);postedKey='';reloadSales(orderState||{orders:[]});if(orderState){updateNotifications(orderState);if(page==='orders')orderStudio?.masterChanged();}if(!$('shell').hidden&&!specialtyPages.has(page))refresh();
}
async function refreshPharmacyWorkspace(){
 if(!data)return;
 if(live){try{const before={...liveRevision},fresh=await loadLiveInputs(cloud);for(const [k,rows] of Object.entries(fresh.collections))if(before[k]===liveRevision[k])liveInputs.collections[k]=rows;liveInputs.me=fresh.me;applyLiveInputs();}catch(err){$('live-status').textContent='Unable to refresh cloud data: '+err.message;}return;}
 syncFoundationProfiles();
 const changed=mergeApprovedPharmacies();
 if($('shell').hidden)return;
 if(changed&&page==='customer')refresh();
 else navView();
}
function updateNotifications(state){orderState=state;notificationCenter?.sync(orderState,role)}
function reloadSales(state){
 const posted=orderRows(state), next=JSON.stringify(posted);
 if(next===postedKey&&analytics)return;
 postedKey=next;
 analytics=createAnalytics({...data,rows:live?data.rows:data.rows.concat(posted)});
}
const canRepAddPharmacy=()=>live&&!cloud.previewing()&&repEntityEditing(cloud.identity());
async function addRepPharmacy(form){
 const fresh=await loadLiveInputs(cloud),dataset=projectLiveInputs(fresh);
 const row=await createOrderPharmacy(cloud,form,dataset);
 if(!liveInputs.collections.entities.some(x=>x.id===row.id))liveInputs.collections.entities.push(row);
 applyLiveInputs();return row;
}
async function initOrderStudio(){
 notificationCenter=createNotifications({
  data,dialog:$('nx-notifications'),trigger:$('open-notifications'),badge:$('nx-notification-badge'),
  summary:$('nx-notification-summary'),list:$('nx-notifications-list'),markAll:$('nx-notifications-mark'),
  extraNotices(forRole){
   const list=(orderState?.orders||[]).filter(o=>o.source&&(live?['commercial','approved','delivered'].includes(o.status):o.status==='commercial'));
   return forRole==='country'&&list.length?[{id:'online-review',key:'online-review:'+list.map(x=>x.id+':'+x.version).join(','),title:'Online orders to review',description:'Open Online Orders to review, deliver or invoice.',pharmacy:list.length+' pending',amount:'',action:true,at:'',section:'online'}]:[];
  },
  openOrder(id,forRole,section){
    if(section==='online'&&forRole===role){goto('online');return;}

    if(section==='accounts'&&forRole===role){goto('accounts');return;}
    if(forRole!==role||!canOpenOrders())return;
    goto('orders');orderStudio.focusOrder(id,role);
  }
 });
 orderDB=createOrderDB(data,async()=>{
  try{const state=await orderDB.read();const before=postedKey,collectionsChanged=live&&JSON.stringify([state.pharmacyCollections,state.pharmacyReceipts])!==JSON.stringify([orderState?.pharmacyCollections,orderState?.pharmacyReceipts]);reloadSales(state);orderStudio.remote(state);updateNotifications(state);if(!$('shell').hidden&&page==='stock')stockStudio.render(state);if(!$('shell').hidden&&['online','targets'].includes(page)&&(!live||page!=='online'||!$('view').querySelector('#nx-online-root[data-nx-dirty=true]')))render();if((before!==postedKey||collectionsChanged&&['dashboard','customer'].includes(page))&&page!=='orders'&&!specialtyPages.has(page)&&!$('shell').hidden)refresh()}catch{/* keep last successfully loaded view */}
 },{...data,customers:baseCustomers,products:data.products.map((p,i)=>({...p,price:basePrices[i]}))});
 orderStudio=buildOrderStudio({
  data,host:$('view'),read:()=>orderDB.read(),actor:()=>live?cloud.identity():null,canManageOrders:()=>live&&canWriteScreen(cloud.identity(),'orders'),
  canReadOrderFinance:()=>live&&canReadCollection(cloud.identity(),'financeAccounts'),
  readOrderFinance:async o=>live&&canReadCollection(cloud.identity(),'financeAccounts')?orderFinanceProjection(o,await cloud.get('financeAccounts',o.id)):null,
  canAddPharmacy:canRepAddPharmacy,
  addPharmacy:addRepPharmacy,
  async save(command){const update=await orderDB.mutate(command,role);reloadSales(update.state);updateNotifications(update.state);return update},
  showSale(o){
   if(!canOpenOrders())return;
   filters={...initial(),customer:o.customerId,orderRef:o.id};
   dashboardTab='movements';goto('dashboard');
  }
 });
 stockStudio=buildNexStock({data,host:$('view'),read:()=>orderDB.read(),stockCommand:cmd=>orderDB.stockCommand(cmd),financeCommand:cmd=>orderDB.financeCommand(cmd),orderCommand:cmd=>orderDB.mutate(cmd,role)});
 try{const state=await orderDB.read();reloadSales(state);orderStudio.prime(state);updateNotifications(state)}
 catch{analytics=createAnalytics(data)}
}
const session={get(){if(live)return null;try{return sessionStorage.getItem('nex-wellness-demo-role-v2')}catch{}},set(v){if(live)return;try{v?sessionStorage.setItem('nex-wellness-demo-role-v2',v):sessionStorage.removeItem('nex-wellness-demo-role-v2')}catch{}}};
const roleEntry=()=>data?.roles.find(x=>x.id===role);
const labelFor=k=>data?.roles.find(r=>r.id===k)?.label||roleSeeds.find(x=>x[0]===k)?.[1]||k;
const profileIcons={
 sales:'M4 8h16v12H4z M9 8V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2 M12 11v6 M9 14h6',
 supervisor:'M12 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6 M6 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2 M4 7a2 2 0 0 0 0 4 M20 7a2 2 0 0 1 0 4',
 country:'M3 7l5 4 4-6 4 6 5-4-2 11H5z M8 21h8'
};
function roleGlyph(id){
 return `<span class="nx-role-icon nx-role-${id}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${profileIcons[id]}"/></svg></span>`;
}
const repTerritories=['Amman Territory','Northern Territory','Central & East Territory','Southern Territory'];
const repInitials=name=>name.split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase();
function repItems(){return Array.from($('nx-rep-options')?.querySelectorAll('[data-rep-choice]')||[]);}
function setRepMenu(open,{focus=false,last=false}={}){
 const trigger=$('nx-rep-picker'), tray=$('nx-rep-tray'),list=$('nx-rep-options');
 if(!trigger||!tray||!list)return;
 trigger.setAttribute('aria-expanded',String(open));
 tray.dataset.open=String(open);
 list.inert=!open;
 tray.setAttribute('aria-hidden',String(!open));
 if(focus){
  if(!open){trigger.focus({preventScroll:true});return;}
  const items=repItems();
  const item=last?items.at(-1):items.find(x=>x.dataset.repChoice===selectedRole)||items[0];
  requestAnimationFrame(()=>{if(trigger.getAttribute('aria-expanded')==='true')item?.focus({preventScroll:true});});
 }
}
function syncProfilePicker(){
 const rep=$('nx-rep-picker'),selected=roleSeeds.find(([id])=>id===selectedRole&&isRep(id)&&selectable(id));
 if(rep){
  rep.dataset.picked=String(Boolean(selected));
  $('nx-rep-value').textContent=selected?selected[3]:'Choose a representative';
  $('nx-rep-current-icon').textContent=selected?repInitials(selected[3]):'';
  repItems().forEach(btn=>btn.setAttribute('aria-selected',String(btn.dataset.repChoice===selectedRole)));
 }
 $('roles').querySelectorAll('[data-role]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.role===selectedRole)));
}
function rolesView(){
 if(!selectable(selectedRole))selectedRole='country';
 const reps=roleSeeds.filter(([id])=>isRep(id)&&selectable(id)), managers=roleSeeds.filter(([id])=>!isRep(id)&&selectable(id));
 $('roles').innerHTML=`
 <section class="nx-profile-section nx-profile-section--sales" id="nx-rep-section" aria-label="Field sales">
  <p class="nx-demo-label" id="nx-rep-caption">Sales representative</p>
  <button type="button" id="nx-rep-picker" class="nx-rep-trigger" aria-haspopup="listbox" aria-expanded="false" aria-controls="nx-rep-options" aria-labelledby="nx-rep-caption nx-rep-value"><span class="nx-rep-trigger-icon" aria-hidden="true">${roleGlyph('sales')}<span id="nx-rep-current-icon"></span></span><span id="nx-rep-value"></span><span class="nx-rep-trigger-caret" aria-hidden="true"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m6 9 6 6 6-6"/></svg></span></button>
  <div id="nx-rep-tray" class="nx-rep-tray" data-open="false" aria-hidden="true"><div class="nx-rep-mask"><div class="nx-rep-panel">
   <div class="nx-rep-panel-top" aria-hidden="true"><span><i></i> FIELD TEAM</span><b>0${reps.length} TERRITORIES</b></div>
   <div id="nx-rep-options" class="nx-rep-options" role="listbox" aria-labelledby="nx-rep-caption" inert>${reps.map(([id,,,name],n)=>`<button type="button" class="nx-rep-option" role="option" tabindex="-1" data-rep-choice="${id}" aria-selected="false" aria-label="${E(name)}" style="--nx-rep-step:${n}"><span class="nx-rep-monogram" aria-hidden="true">${E(repInitials(name))}</span><span class="nx-rep-identity"><strong>${E(name)}</strong><small>${E(repTerritories[roleSeeds.findIndex(r=>r[0]===id)])}</small></span><span class="nx-rep-tick" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m5 12 4 4 10-10"/></svg></span></button>`).join('')}</div>
  </div></div></div>
 </section>
 <section class="nx-profile-section nx-profile-section--management" aria-label="Management"><p class="nx-demo-label">Or choose management</p><div class="role-grid" role="group" aria-label="Management profiles">
 ${managers.map(([id,label,description,name])=>`<button type="button" class="role-card" data-role="${id}" aria-pressed="false">${roleGlyph(id)}<span><strong>${E(name)}</strong><small title="${E(description)}">${E(label)}</small></span><span class="role-dot" aria-hidden="true"></span></button>`).join('')}
 </div></section>`;
 syncProfilePicker();
}
const DEMO_PASSWORD='123456';
function passwordVisible(visible){
 const field=$('nx-demo-password'), eye=$('nx-demo-eye');
 field.type=visible?'text':'password';
 eye.setAttribute('aria-pressed',String(visible));
 eye.setAttribute('aria-label',visible?'Hide password':'Show password');
}
function profileError(message=''){
 const node=$('nx-demo-error');
 node.textContent=message;node.hidden=!message;
 $('nx-demo-password').setAttribute('aria-invalid',String(Boolean(message)));
}
function resetProfileForm(){
 $('select-profile').reset();profileError();passwordVisible(false);
}
async function logOut(){
 if(live){clearTimeout(liveRefreshTimer);for(const unsubscribe of liveSubscriptions)unsubscribe?.();liveSubscriptions=[];orderDB?.close?.();await cloud.signOut();location.replace(new URL('./',location.href).href);return;}
 session.set(null);
 const url=new URL('./',location.href);if(new URLSearchParams(location.search).get('demo')==='1')url.searchParams.set('demo','1');location.replace(url.href);
}
async function openProfiles(){
 if(live){const b=$('open-roles'),remember=$('remember-me');b.disabled=true;remember.disabled=true;try{const p=await cloud.signIn(()=>location.reload(),{remember:remember.checked});roleSeeds=[[p.role,labelFor(p.role),'Approved account',p.person]];await enter(p.role);}catch(e){$('gate-error').hidden=false;$('gate-error').textContent=e.message;}finally{b.disabled=false;remember.disabled=false;}return;}
 const dialog=$('roles-dialog');
 if(dialog.open)return;
 selectedRole=role;rolesView();resetProfileForm();
 dialog.showModal();$('nx-rep-picker').focus({preventScroll:true});
}
function navView(){
 notificationCenter?.sync(orderState,role);
 const badge=0;
 const navButton=([id,title,short],mobile)=>`<button type="button" class="nav-link" data-page="${id}" ${page===id?'aria-current="page"':''}>${icon(id)}<span>${E(mobile?short:title)}</span>${id==='accounts'&&badge?`<b class="nx-nav-badge" aria-label="${badge} pending">${badge}</b>`:''}</button>`;
 const routes=pages.filter(([id])=>canViewPage(id));
 const bar=$('nx-preview-strip');
 if(bar){bar.hidden=!cloud.previewing();if(cloud.previewing())bar.querySelector('span').textContent='Owner preview · '+cloud.identity().person+' · '+(cloud.identity().role==='country'?'GM':cloud.identity().role==='supervisor'?'Commercial Supervisor':'Sales Representative')+' · Read only';}
 $('sidebar-nav').innerHTML=routes.map(x=>navButton(x,false)).join('');
 $('mobile-nav').innerHTML=routes.filter(([id])=>inboxPages.has(id)).map(x=>navButton(x,true)).join('')+
  `<button type="button" class="nav-link" id="nx-mobile-more" aria-haspopup="dialog" ${!inboxPages.has(page)?'aria-current="page"':''}>${icon('more')}<span>More</span></button>`;
 $('nx-more-list').innerHTML=routes.filter(([id])=>!inboxPages.has(id)).map(x=>navButton(x,false)).join('');
 $('nx-mobile-more')?.addEventListener('click',()=>{$('nx-more-dialog').showModal();$('nx-more-list').scrollTop=0;});
 const r=roleEntry(),name=r?.person||roleSeeds.find(x=>x[0]===role)?.[3]||labelFor(role);$('side-user').innerHTML=`<div class="side-account"><i>${E(name.split(' ').slice(0,2).map(w=>w[0]).join(''))}</i><div><strong>${E(name)}</strong><small>${E(labelFor(role))}</small></div></div>`;

}
const pauseFor=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function enter(id,remember=true){
 const seed=roleSeeds.find(x=>x[0]===id), boot=$('boot');
 if(!seed||!selectable(id)||!boot.hidden)return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 $('gate-error').hidden=true;
 $('export-notice').hidden=true;
 if(!$('shell').hidden)saved[role]={...filters};
 role=id; selectedRole=id; movementPage=1;movementMonth=0; directorySearch=''; directoryLimit=directoryPageSize; filters={...initial(),...saved[id],orderRef:''};page='dashboard';dashboardTab='overview';quickOpen=false;resetRank();roleRoute(id);linePage=1;search='';
 boot.dataset.role=id;
 $('boot-name').textContent=(remember?'Welcome, ':'Welcome back, ')+seed[3];
 $('boot-role').textContent=seed[1];
 const minSceneMs=reduced?0:remember?2650:900;
 boot.style.setProperty('--boot-scene', minSceneMs+'ms');
 boot.classList.remove('is-leaving');
 if($('roles-dialog').open)$('roles-dialog').close();
 boot.hidden=false;$('gate').hidden=true;$('shell').inert=true;
 const shown=performance.now();
 delete document.documentElement.dataset.resume;
 try{
  // Paint the welcome scene before the first local dataset calculation.
  await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);
  if(!data){if(live){liveInputs=await loadLiveInputs(cloud);data=projectLiveInputs(liveInputs);}else data=generateDataset(names);baseCustomers=data.customers.slice();basePrices=data.products.map(p=>p.price);syncFoundationProfiles();mergeApprovedPharmacies();await initOrderStudio();if(live)subscribeWorkspace();}
  refresh({keepScroll:false});$('shell').hidden=false;window.scrollTo(0,0);if(remember)session.set(role);
  if(!reduced){
   await pauseFor(Math.max(0,minSceneMs-(performance.now()-shown)));
   boot.classList.add('is-leaving');
   await pauseFor(230);
  }
 }catch(error){
  console.error(error);$('shell').hidden=true;$('gate').hidden=false;$('gate-error').hidden=false;$('gate-error').textContent='The workspace could not load. Refresh and try again.';
 }finally{
  boot.hidden=true;boot.classList.remove('is-leaving');$('shell').inert=false;
  if(!$('shell').hidden){$('view').focus({preventScroll:true});if(!live)releaseNotes.open({automatic:true});}
 }
}
function subscribeWorkspace(){
 const collections=['products','entities','sales','targets'];if(['country','supervisor'].includes(role))collections.push('users','repSlots');
 const me=cloud.identity();
 for(const c of collections)if(cloud.readAllowed(c))liveSubscriptions.push(cloud.watch(c,rows=>{if(cloud.identity()?.email===me.email)scheduleLiveRefresh(c,rows)},{onError:err=>{if(cloud.identity()?.email===me.email)$('live-status').textContent=err.message}}));
}
let switchingPreview=false;
async function switchPreview(email){
 if(!live||!cloud.actualOwner()||switchingPreview)return;
 switchingPreview=true;$('shell').inert=true;
 try{
  clearTimeout(liveRefreshTimer);for(const unsubscribe of liveSubscriptions)unsubscribe?.();liveSubscriptions=[];liveRevision={};
  notificationCenter?.resetActor?.();orderDB?.close?.();
  if(email)await cloud.beginPreview(email);else cloud.endPreview();
  const me=cloud.identity();
  role=me.role;selectedRole=me.role;filters=initial();dashboardTab='overview';page=email?firstPage():'users';rank=workspace().rank[0];directorySearch='';directoryLimit=directoryPageSize;search='';movementPage=1;linePage=1;
  liveInputs=await loadLiveInputs(cloud);Object.assign(data,projectLiveInputs(liveInputs));baseCustomers=data.customers.slice();basePrices=data.products.map(p=>p.price);
  postedKey='';const state=await orderDB.read();orderStudio.resetScope?.();orderStudio.prime(state);reloadSales(state);updateNotifications(state);orderDB.resetScope?.();subscribeWorkspace();
  refresh({keepScroll:false});window.scrollTo(0,0);
 }catch(e){console.error(e);$('live-status').textContent='Preview could not be loaded. Returning to your own workspace.';if(cloud.previewing())cloud.endPreview();location.reload();}
 finally{switchingPreview=false;$('shell').inert=false;}
}
if(live)$('nx-preview-exit')?.addEventListener('click',()=>switchPreview(null));
let liveRefreshTimer;function scheduleLiveRefresh(collection,rows){
 if(!liveInputs||!cloud.identity()||!Array.isArray(rows))return;
 liveInputs.collections[collection]=rows;liveRevision[collection]=(liveRevision[collection]||0)+1;clearTimeout(liveRefreshTimer);liveRefreshTimer=setTimeout(()=>{try{applyLiveInputs();}catch(err){$('live-status').textContent='Unable to refresh cloud data: '+err.message;}},300);
}
const queryAnalytics=(criteria)=>analytics.query(role,{...criteria,strictFacets:!['opportunities','follow'].includes(page)});
function refresh({keepScroll=true}={}){
 if(live&&!canViewPage(page))page=firstPage();const before=window.scrollY;
 if(page!=='no-access'&&!specialtyPages.has(page))result=queryAnalytics(filters);
 if(page==='customer')baseResult=filters.customer?queryAnalytics({...filters,customer:''}):result;
 navView();render();
 if(keepScroll&&window.scrollY!==before)window.scrollTo(0,before);
}
// Keep the most recently changed facet. Reapply compatible filters, clearing stale dependent selections.
function cascadeAnalytics(previous,patch){
 const next={...previous,...patch}, chosen=Object.fromEntries(Object.entries(next).filter(([k])=>!facets.includes(k)));
 const priority=[...new Set([...Object.keys(patch).filter(k=>facets.includes(k)),...facets])];
 for(const key of priority){
  const v=next[key];if(!v)continue;
  const options=queryAnalytics(chosen).facets?.[key]||[];
  if(options.some(o=>o.value===String(v)))chosen[key]=v;
 }
 return chosen;
}
function dataChange(patch){
 filters=cascadeAnalytics(filters,patch);linePage=1;movementPage=1;refresh();
}
function panel(title,sub,content,extra=''){return `<section class="panel"><div class="panel-head"><div><h2>${/^صيدلية /.test(title)?arabicName(title):E(title)}</h2><p>${E(sub)}</p></div>${extra}</div>${content}</section>`}
function kpi(label,value,sub,variant=''){return `<div class="kpi ${variant}"><span>${E(label)}</span><strong data-kpi-key="${E(label)}">${E(value)}</strong><small>${E(sub)}</small></div>`}
function empty(text){return `<div class="empty"><strong>Nothing to show yet</strong><p>${E(text)}</p><button class="button ghost" data-reset type="button">Clear filters</button></div>`}
function render(){
 if(page==='no-access'){$('view').innerHTML='<section class="panel"><h2>No screens assigned</h2><p>Your GM has not enabled any workspace screens for this account.</p></section>';return;}
 const previousKpis=kpiRoller.before(JSON.stringify([role,page,dashboardTab]),JSON.stringify([filters.year,filters.month,filters.period,filters.orderRef,...facets.map(key=>filters[key]||null)]));
 hideSalesTip();
 const [,baseTitle,,baseDesc]=pages.find(x=>x[0]===page),w=workspace();
 const title=page==='dashboard'?w.title:baseTitle,desc=page==='dashboard'?w.description:roleCopy[isRep(role)?'mr':role]?.[page]||baseDesc;
 $('shell').dataset.workspace=role;$('shell').dataset.page=page;document.title=`${title} | NEX Wellness Sales`;
 if(live&&page==='migration'){$('view').innerHTML='<div id="nx-migration-review"></div>';mountMigrationReview($('nx-migration-review'),{cloud});return;}
 if(live&&page==='backup'){$('view').innerHTML='<div id="nx-live-backup" class="nf"></div>';mountBackup($('nx-live-backup'),{cloud});return;}
 if(live&&page==='users'){ $('view').innerHTML='<div id="nx-live-users"></div>';mountUserAdmin($('nx-live-users'),{onChanged:refreshPharmacyWorkspace,onPreview:email=>switchPreview(email)});return;}
 if(live&&page==='import'){$('view').innerHTML='<div id="nx-live-import"></div>';mountLiveImport($('nx-live-import'),{cloud,onChanged:refreshPharmacyWorkspace});return;}
 if(live&&['accounts','settings'].includes(page)){$('view').innerHTML='<div id="nx-live-master"></div>';mountLiveMaster($('nx-live-master'),{cloud,onChanged:refreshPharmacyWorkspace,settings:page==='settings'});return;}
 if(page==='orders'){orderStudio.render(role);return;}
 if(page==='stock'){stockStudio.render(orderState);return;}
 if(live&&page==='finance'){$('view').innerHTML='<div id="nx-finance-root"></div>';mountLiveOperations($('nx-finance-root'),{data,stockCommand:cmd=>orderDB.stockCommand(cmd),financeCommand:cmd=>orderDB.financeCommand(cmd),orderCommand:cmd=>orderDB.mutate(cmd,role),reload:async()=>{},initial:'finance',standalone:true});return;}
 if(page==='visits'){$('view').innerHTML='<div id="nx-crm-root"></div>';mountNexCrm($('nx-crm-root'),{getContext:demoContext});return;}
 if(page==='people'){
  $('view').innerHTML='<div id="nx-people-root"></div>';mountPeople($('nx-people-root'),{context:()=>({...demoContext(),profiles:live?(data.peopleProfiles||data.roles):data.roles})});return;
 }
 if(page==='online'){
  $('view').innerHTML='<div id="nx-online-root"></div>';mountOnline($('nx-online-root'),{context:demoContext,async save(cmd){const update=await orderDB.mutate(cmd,role);reloadSales(update.state);updateNotifications(update.state);return update;}});return;
 }
 if(page==='forecast'||page==='targets'){
  $('view').innerHTML='<div id="nx-performance-root"></div>';mountPerformance($('nx-performance-root'),{context:demoContext,visits:()=>getVisits(),kind:page,canAddPharmacy:canRepAddPharmacy,addPharmacy:addRepPharmacy});return;
 }
 if(page==='plan'||page==='gifts'){
  $('view').innerHTML='<div id="nx-field-root"></div>';mountField($('nx-field-root'),{context:demoContext,visits:()=>getVisits(),kind:page,issueGift:live?async giftId=>orderDB.stockCommand({type:'gift-issue',giftId}):null});return;
 }
 if(page==='accounts'||page==='settings'){
  $('view').innerHTML='<div id="nx-foundation-root"></div>';
  mountFoundation($('nx-foundation-root'),{context:foundationContext,onChanged:refreshPharmacyWorkspace,settings:page==='settings'});
  return;
 }
 if(page==='catalog'){ $('view').innerHTML=catalogPage(); return; }
 const filterCount=facets.filter(k=>filters[k]).length;
 const r=roleEntry();
 const head=`<header class="title-row nx-page-hero"><div><div class="nx-overline"><span>${icon(page)}</span><span class="eyebrow title-kicker">${E(w.kicker)}</span></div><h1>${E(title)}</h1><p>${E(desc)}</p></div><div class="workspace-receipt"><span>VIEWING AS</span><strong>${E(r?.person||labelFor(role))}</strong><small>${E(labelFor(role))}</small></div></header>
 <div class="control-deck"><div class="primary-controls">
 <label class="year-control"><span>Year</span><select data-year aria-label="Sales year">${(live?(data.years||[new Date().getFullYear()]):[2026,2025]).map(y=>`<option value="${y}" ${filters.year===y?'selected':''}>${y}</option>`).join('')}</select></label>
 <div class="period-switch nx-period" role="group" aria-label="Reporting period">${[['MTD','MTD'],['YTD','YTD'],['FULL','Full year']].map(([key,label])=>`<button type="button" data-period="${key}" aria-pressed="${filters.period===key}">${label}</button>`).join('')}</div>
 <span class="date-caption">${E(result.periodLabel||filters.period)}</span><button class="button ghost filter-trigger" data-filters type="button">${icon('filter')} Filters${filterCount?` <b>${filterCount}</b>`:''}</button></div>
 ${inlineFilters()}</div>`;
 const priority=page==='dashboard'?rolePriority():'';
 const scope=filters.orderRef?`<div class="nex-order-scope"><span>Sales for internal order <strong>${E(filters.orderRef)}</strong></span><button type="button" class="button ghost" data-clear-order-sale>Clear order filter</button></div>`:'';
 $('view').innerHTML=head+priority+floatingControls()+scope+({dashboard,opportunities,follow,customer}[page])();
 kpiRoller.after(previousKpis);

}
function catalogPage(){
 if(live){const cards=data.products.filter(p=>p.active!==false).map(p=>{const b=catalogForProduct(p.id);return `<article class="nex-product-card" style="--product:${E(b?.accent||'#A34438')};--product-paper:${E(b?.surface||'#FCFAF9')}">${b?`<figure><img src="${E(b.card)}" alt="${E(p.name)}" loading="lazy"></figure>`:''}<div><span class="eyebrow">${E(p.category)} · ${E(p.id)}</span><h2>${E(p.name)}</h2><div class="product-meta"><span>Approved trade price</span><strong>${Number.isFinite(p.price)?'JOD '+p.price.toFixed(3):'Not configured'}</strong></div></div></article>`}).join('');return `<header class="title-row nex-catalog-intro"><div><span class="eyebrow title-kicker">LIVE PRODUCT MASTER</span><h1>Products</h1><p>Approved company records only. Public catalog reference prices are not used for orders.</p></div></header>${cards?`<section class="nex-catalog-grid">${cards}</section>`:empty('The manager has not added any approved products yet.')}`;}
 const links=catalog.map((p,i)=>`<article class="nex-product-card" style="--product:${E(p.accent)};--product-paper:${E(p.surface)}">
  <figure><img src="${E(p.card)}" alt="${E(p.short)}" loading="lazy" referrerpolicy="no-referrer"><span>${String(i+1).padStart(2,'0')} / 05</span></figure>
  <div><span class="eyebrow">${E(p.category)} · ${E(p.brand)}</span><h2>${E(p.short)}</h2><p>${E(p.name)}</p>
  <div class="product-meta"><span>${E(p.detail)}</span><strong>JOD ${(data.products.find(q=>q.id===p.id)?.price??0).toFixed(3)}</strong></div>
  <a href="${E(p.url)}" target="_blank" rel="noopener noreferrer">View at NEX Wellness <span aria-hidden="true">↗</span></a></div></article>`).join('');
 return `<header class="title-row nex-catalog-intro"><div><span class="eyebrow title-kicker">THE PRODUCT EDIT</span><h1>The skincare collection.</h1><p>Explore the NEX Wellness skincare collection. The price shown on each product card is the current workspace unit price.</p></div><a class="button ghost" href="${E(store)}" target="_blank" rel="noopener noreferrer">Visit official store ↗</a></header>
 <nav class="nex-ritual" aria-label="NEX Wellness routine">${routine.map(([id,label],i)=>`<a href="${E(catalog.find(p=>p.id===id).url)}" target="_blank" rel="noopener noreferrer"><small>0${i+1}</small><strong>${label}</strong></a>`).join('')}</nav>
 <section class="nex-catalog-grid" aria-label="Five NEX Wellness products">${links}</section>
 <p class="nex-source-note">Catalog and imagery: <a href="${E(store)}" target="_blank" rel="noopener noreferrer">NEX Wellness</a>. Reference snapshot: December 15, 2026. </p>`;
}
function showHeroProduct(id){
 const product=catalog.find(item=>item.id===id)||catalog[0];
 const frame=$('hero-product-image');
 frame.src=product.hero;frame.alt=product.short;
 $('hero-product-category').textContent=product.category+' · '+product.detail;
 $('hero-product-name').textContent=product.short;
 frame.closest('figure').style.setProperty('--product',product.accent);
 frame.closest('figure').style.setProperty('--product-paper',product.surface);
 const stage=frame.closest('.nx-launch-stage');
 if(stage){
  stage.style.setProperty('--launch-product',product.accent);
  $('nx-edition-index').textContent=String(catalog.indexOf(product)+1).padStart(2,'0');
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
   frame.getAnimations().forEach(animation=>animation.cancel());
   frame.animate([{opacity:.48,transform:'scale(1.035)'},{opacity:1,transform:'scale(1)'}],{duration:570,easing:'cubic-bezier(.23,.75,.2,1)'});
   stage.querySelectorAll('.nx-orbit-signal animate, .nx-orbit-signal animateMotion').forEach(track=>track.beginElement?.());
   stage.querySelectorAll('.nx-trace').forEach(trace=>{
    trace.getAnimations().forEach(animation=>animation.cancel());
    trace.animate([{strokeDasharray:'0 1',opacity:.15},{strokeDasharray:'1 1',opacity:1}],{duration:1100,easing:'cubic-bezier(.2,.7,.2,1)'});
   });
  }
 }
 $('hero-products').querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.heroProduct===product.id)));
}
$('hero-products').innerHTML=catalog.map((p,i)=>`<button type="button" data-hero-product="${p.id}" aria-label="${E(p.short)}" aria-pressed="false"><span style="--swatch:${p.accent}"></span><small>0${i+1}</small><strong>${E(['Brighten','Firm','Hydrate','Eye mask','Cleanse'][i]||p.short)}</strong></button>`).join('');
const productCarousel=startProductCarousel({
 products:catalog,gate:$('gate'),scene:$('hero-products').closest('.nx-launch-stage'),profileDialog:$('roles-dialog'),
 toggle:$('nx-carousel-toggle'),render:showHeroProduct,announce:name=>{$('live-status').textContent='Featured product: '+name}
});
const dashboardTabs=[['overview','Overview'],['charts','Charts'],['analysis','Role analysis'],['movements','Movements']];
function rolePriority(){
 const rep=isRep(role),supervisor=role==='supervisor',gm=role==='country';
 if((!rep&&!supervisor&&!gm)||!canOpenOrders())return '';
 const orderAllowed=canViewPage('orders'),visitAllowed=rep&&canViewPage('visits');
 if(!orderAllowed&&!visitAllowed&&!supervisor)return '';
 const stage=supervisor?'supervisor':'commercial';
 const pending=orderAllowed?(orderState?.orders||[]).filter(o=>o.status===stage&&orderVisible(role,o,data)).length:0;
 const title=rep?'Field desk':supervisor?'Team review':'Decision desk';
 const line=rep?(orderAllowed&&visitAllowed?'Start an order or record your next visit.':orderAllowed?'Open your order workspace.':'Record your next visit.'):supervisor?(orderAllowed?'Review incoming orders and see how your team is tracking.':'See how your team is tracking.'):'Review final approvals and keep the sales picture in view.';
 const action=rep?(live&&(cloud.previewing()||!canWriteScreen(cloud.identity(),'orders'))?'View orders':'New order'):supervisor?'Review team orders':'Open final approvals';
 const secondary=visitAllowed?'<button class="button nx-role-secondary" data-page="visits" type="button">Field visits</button>':supervisor?'<button class="button nx-role-secondary" data-role-team type="button">Team performance</button>':'';
 return `<section class="nx-role-priority" aria-label="${title}"><div class="nx-role-copy"><span class="eyebrow">${title}</span><p>${line}</p></div>
 ${gm?`<div class="nx-role-net"><span>Net sales · ${E(result.periodLabel||filters.period)}</span><strong>${E(money(result.kpis.net))}</strong></div>`:''}
 <div class="nx-role-actions">${orderAllowed?`<button class="button nx-role-primary" type="button" data-role-orders>${icon('orders')}${action}${rep?'':`<b aria-label="${pending} pending">${pending}</b>`}</button>`:''}${secondary}</div></section>`;
}
function dashboard(){
 const tabs=`<nav class="dashboard-tabs" aria-label="Dashboard sections">${dashboardTabs.map(([id,title])=>`<button type="button" data-tab="${id}" aria-pressed="${dashboardTab===id}">${title}</button>`).join('')}</nav>`;
 if(dashboardTab==='charts')return tabs+chartCollection();
 if(dashboardTab==='analysis')return tabs+roleMetrics(true)+roleAnalysis()+additionalRanking();
 if(dashboardTab==='movements')return tabs+movementPanel('Sales movements');
 const actual=live&&orderState?.pharmacyReceipts!==undefined&&(!['supervisor','country'].includes(role)||canViewPage('finance'))?pharmacyReceiptKpi({receipts:orderState?.pharmacyReceipts,summaries:orderState?.pharmacyCollections,orders:orderState?.orders,customers:data.customers,reps:data.reps,filters,start:result.periodStart,end:result.periodEnd,actor:cloud.identity()}):null;
 return tabs+(actual?'<div class="nx-collection-banner">'+kpi('Actual pharmacy collections',actual.value,actual.subtitle,'nx-collection-kpi')+'</div>':'')+renderExecutiveDashboard({result,products:data.products,filters,role,live,permitted:canViewPage,kpi,metrics:roleMetrics,trend,coverage:coverageChart,plan:planChart});
}
function actionCard(){
 const below=result.groups.team.filter(x=>x.target>0&&x.net<x.target).length;
 return `<section class="panel nx-next" aria-label="Next actions"><span class="eyebrow">WHAT TO DO NEXT</span><h2>Put the numbers<br>to work.</h2>
 ${canOpenOrders()?`<button type="button" data-page="orders"><span class="nx-action-icon">${icon('orders')}</span><span><strong>Open orders</strong><small>Manage trade orders</small></span>${icon('arrow')}</button>`:' '}
 <button type="button" data-page="opportunities"><span class="nx-action-icon">${icon('opportunities')}</span><span><strong>Review coverage gaps</strong><small>${units(result.opportunities.length)} accounts without a sale</small></span>${icon('arrow')}</button>
 <button type="button" data-page="visits"><span class="nx-action-icon">${icon('visits')}</span><span><strong>${isRep(role)?'Log a pharmacy visit':'Review field visits'}</strong><small>${below?`${below} ${below===1?'team':'teams'} below target`:'Plan the next follow-up'}</small></span>${icon('arrow')}</button></section>`;
}
function additionalRanking(){
 const dimensions=workspace().rank.filter(key=>!['item','area','customer'].includes(key));
 if(!dimensions.length)return '';
 const active=dimensions.includes(rank)?rank:dimensions[0];
 return panel(`Net sales by ${rankLabels[active].toLowerCase()}`,'Select a row to drill down.',rankings(active),`<select class="compact-select" data-rank aria-label="Ranking dimension">${dimensions.map(v=>`<option value="${v}" ${active===v?'selected':''}>${rankLabels[v]}</option>`).join('')}</select>`);

}
function planChart(rows){
 if(!rows.length)return empty('No sales or target in this selection.');
 const W=600,H=246,left=56,right=581,top=20,bottom=196,
  min=Math.min(0,...rows.map(r=>r.net||0)),max=Math.max(1,...rows.flatMap(r=>[r.target||0,r.net||0]));
 const slot=(right-left)/rows.length,bar=Math.max(2,Math.min(24,slot*.29));
 const y=v=>bottom-(v-min)*(bottom-top)/(max-min),zero=y(0);
 const rect=(x,val,color)=>`<rect x="${x}" y="${Math.min(y(val),zero)}" width="${bar}" height="${Math.abs(zero-y(val))}" rx="1.5" fill="${color}" aria-hidden="true"/>`;
 const step=Math.max(1,Math.ceil(rows.length/7));
 return `<div class="trend-chart added-chart"><svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Sales and allocated target by period. Use Tab to explore.">
 ${[0,1,2,3].map(i=>{const n=max-(max-min)*i/3;return `<line x1="${left}" x2="${right}" y1="${y(n)}" y2="${y(n)}" stroke="#e3dbe0" stroke-dasharray="3 4"/><text x="${left-7}" y="${y(n)+4}" text-anchor="end">${new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(n)}</text>`}).join('')}
 ${rows.map((r,i)=>{const center=left+slot*(i+.5);return rect(center-bar-1,r.net||0,'#b2204c')+rect(center+1,r.target||0,'#a9a4b2')+(i%step===0?`<text x="${center}" y="221" text-anchor="middle">${E(r.label)}</text>`:'')}).join('')}
 ${rows.map((r,i)=>{const tip=[`${r.label} · ${filters.year}`,`Net sales: ${preciseMoney.format(r.net||0)}`,`Allocated target: ${preciseMoney.format(r.target||0)}`,r.target>0?`Attainment: ${pct(r.net/r.target)}`:''].filter(Boolean).join('\n');return `<rect class="trend-hit" tabindex="0" role="img" x="${left+slot*i}" y="${top-4}" width="${slot}" height="${bottom-top+8}" fill="transparent" aria-label="${E(r.label)} sales and target" data-tip="${E(tip)}"/>`}).join('')}</svg>
 <div class="legend"><span>Net sales</span><span>Allocated target</span></div></div>`;
}
function coverageChart(){
 const k=result.kpis;
 if(!k.eligible)return empty('No eligible pharmacies in this scope.');
 const series=[{name:'Active pharmacies',value:k.active,color:'#A34438'},{name:'Coverage gap',value:k.eligible-k.active,color:'#F5EFEC'}];
 return `<div class="coverage-chart"><svg viewBox="0 0 180 180" role="img" aria-label="${E(pct(k.coverage))} pharmacy coverage">
 <circle cx="90" cy="90" r="65" fill="none" stroke="#F5EFEC" stroke-width="19"/>
 <circle cx="90" cy="90" r="65" fill="none" stroke="#A34438" stroke-width="19" pathLength="100" stroke-dasharray="${(k.coverage||0)*100} 100" transform="rotate(-90 90 90)"/>
 <text x="90" y="91" text-anchor="middle" class="coverage-percent">${E(pct(k.coverage))}</text><text x="90" y="109" text-anchor="middle" class="coverage-caption">COVERAGE</text></svg>
 <div class="coverage-values">${series.map(x=>`<div><i style="--legend-color:${x.color}"></i><span>${x.name}</span><strong>${units(x.value)}</strong></div>`).join('')}</div></div>`;
}
function attainmentChart(){
 const key=isRep(role)?'area':role==='supervisor'?'rep':'team';
 const list=(result.groups[key]||[]).filter(x=>x.target>0).slice(0,8).map(x=>({...x,ratio:x.net/x.target}));
 if(!list.length)return empty('No matched target for this selection.');
 const cap=Math.max(1.05,...list.map(x=>x.ratio)),goal=100/cap;
 return `<div class="goal-chart"><div class="goal-note"><span>${E(rankLabels[key])}</span><span>Benchmark: 100%</span></div>
 ${list.map(x=>`<button type="button" data-drill="${key}" data-value="${E(x.id)}" data-tip="${E(rankTip(x))}" class="goal-row"><strong>${E(x.label)}</strong><span class="goal-track"><i class="${x.ratio<1?'':'on-plan'}" style="width:${Math.max(0,x.ratio/cap*100)}%"></i><em style="left:${goal}%"></em></span><b>${pct(x.ratio)}</b></button>`).join('')}</div>`;
}
function chartCollection(){
 const dimension=role==='country'?'unit':role==='supervisor'?'rep':buRole()?'category':'item';
 const rows=(result.groups[dimension]||[]).filter(x=>x.net>0).slice(0,7);
 const total=result.kpis.net;
 return `<div class="dash-grid chart-collection">
 ${panel('Sales vs allocated target','Sales and plan shown on the same scale.',planChart(result.trend))}
 ${panel('Pharmacy coverage','Active accounts and the remaining coverage gap.',coverageChart())}
 ${panel('Target attainment','Select a row to apply the scope as a filter.',attainmentChart())}
 ${panel('Sales contribution',`Top ${rankLabels[dimension].toLowerCase()} by share of selected net sales.`,rows.length?`<div class="rankings contribution-rank">${rows.map((r,i)=>{const share=total>0?r.net/total:null;return `<button type="button" class="rank-row" data-drill="${dimension}" data-value="${E(r.id)}" data-tip="${E(rankTip(r))}"><span>${String(i+1).padStart(2,'0')}</span><div><strong>${E(r.label)}</strong><span class="rank-track"><i style="width:${Math.min(100,Math.max(0,(share||0)*100))}%"></i></span></div><b>${pct(share)}</b></button>`}).join('')}</div>`:empty('No positive sales in this selection.'))}
 </div>`;
}
function trendTip(point){
 const hasPrior=Number.isFinite(point.previous), delta=hasPrior?point.net-point.previous:null;
 return [`${point.label} · ${filters.year}`,`Net sales: ${preciseMoney.format(point.net)}`,hasPrior?`Matched period ${filters.year-1}: ${preciseMoney.format(point.previous)}`:'No prior-year data for this period.',hasPrior?`Change: ${preciseMoney.format(delta)}${point.previous>0?` (${signed(delta/point.previous)})`:''}`:''].filter(Boolean).join('\n');
}
function trend(rows=[]){
 if(!rows.length)return empty('No movements match these filters.');
 const W=700,H=230,left=52,top=14,bottom=190,right=682;
 const vals=rows.flatMap(x=>[x.net,x.previous]).filter(Number.isFinite);
 const min=Math.min(0,...vals),max=Math.max(1,...vals);
 const x=i=>rows.length===1?(left+right)/2:left+(right-left)*i/(rows.length-1);
 const y=v=>bottom-(v-min)*(bottom-top)/(max-min);
 const line=key=>rows.map((p,i)=>[p[key],i]).filter(([v])=>Number.isFinite(v)).map(([v,i])=>`${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
 const prior=rows.some(r=>r.previous!=null), points=line('net');
 const stride=Math.max(1,Math.ceil(rows.length/7));
 const compact=v=>Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(v);
 return `<div class="trend-chart"><svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Net sales trend. Use Tab to explore points."
 xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="salesGlow" x2="0" y2="1"><stop stop-color="#bc1743" stop-opacity=".21"/><stop offset="1" stop-color="#bc1743" stop-opacity="0"/></linearGradient></defs>
 ${[0,1,2,3,4].map(i=>{const ypos=top+(bottom-top)*i/4;return `<path d="M${left} ${ypos} H${right}" stroke="#d9dbe1" stroke-dasharray="3 5"/><text x="${left-8}" y="${ypos+4}" text-anchor="end">${compact(max-(max-min)*i/4)}</text>`}).join('')}
 ${points&&rows.length>1?`<polygon points="${x(0)},${y(0)} ${points} ${x(rows.length-1)},${y(0)}" fill="url(#salesGlow)"/>`:''}
 ${prior?`<polyline points="${line('previous')}" fill="none" stroke="#748094" stroke-width="2" stroke-dasharray="5 4"/>`:''}
 <polyline points="${points}" fill="none" stroke="#b31741" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
 ${rows.map((p,i)=>`<circle cx="${x(i)}" cy="${y(p.net||0)}" r="3.5" fill="#b31741"></circle>${(i%stride===0||i===rows.length-1)?`<text x="${x(i)}" y="216" text-anchor="middle">${E(p.label)}</text>`:''}`).join('')}
 ${rows.map((p,i)=>{const from=i===0?left-7:(x(i-1)+x(i))/2,to=i===rows.length-1?right+7:(x(i)+x(i+1))/2;
  return `<rect class="trend-hit" tabindex="0" role="img" x="${from}" y="${top-6}" width="${to-from}" height="${bottom-top+12}" fill="transparent" aria-label="${E(p.label)}: ${E(money(p.net))}" data-tip="${E(trendTip(p))}"/>`;
 }).join('')}</svg>
 <p class="trend-guide">Hover, tap or tab through the chart to see period details.</p><div class="legend"><span>Selected period</span>${prior?'<span>Previous year</span>':''}</div></div>`;
}
const preciseMoney=new Intl.NumberFormat('en-JO',{style:'currency',currency:'JOD',minimumFractionDigits:2,maximumFractionDigits:2});
function rankTip(g){
 const share=result.kpis.net>0?g.net/result.kpis.net:null;
 return [g.label,`Net sales: ${preciseMoney.format(g.net)}`,share==null?'':`${pct(share)} of selected net sales`,g.target>0?`Target: ${preciseMoney.format(g.target)} · ${pct(g.net/g.target)} achieved`:'','Select to filter.'].filter(Boolean).join('\n');
}
function rankings(dimension){
 const groups=(result.groups[dimension]||[]).slice(0,8);
 if(!groups.length)return empty('No groups match the current selection.');
 const max=Math.max(1,...groups.map(x=>Math.abs(x.net||0)));
 return `<div class="rankings">${groups.map((g,i)=>`<button type="button" class="rank-row" data-drill="${E(dimension)}" data-value="${E(g.id)}" data-tip="${E(rankTip(g))}"><span>${String(i+1).padStart(2,'0')}</span><div><strong>${E(g.label)}</strong><span class="rank-track"><i ${g.net<0?'data-negative':''} style="width:${Math.min(100,Math.abs(g.net||0)/max*100)}%"></i></span></div><b>${E(money(g.net))}</b></button>`).join('')}</div>`;
}
function areaColumns(){
 const rows=(result.groups.area||[]).slice(0,8);
 if(!rows.length)return empty('No areas match the current selection.');
 const min=Math.min(0,...rows.map(x=>x.net)),max=Math.max(1,...rows.map(x=>x.net)),pctOf=n=>100*(n-min)/(max-min);
 const zero=pctOf(0);
 return `<div class="area-plot" style="--zero-ratio:${zero/100};--columns:${rows.length}">
 ${rows.map((x,i)=>`<button class="area-column ${x.net<0?'negative':''}" type="button" data-drill="area" data-value="${E(x.id)}" data-tip="${E(rankTip(x))}" aria-label="${E(x.label)}: ${E(money(x.net))}" style="--base:${Math.min(zero,pctOf(x.net))}%;--height:${Math.abs(pctOf(x.net)-zero)}%"><i></i><span aria-hidden="true">${i+1}</span></button>`).join('')}</div>
 <div class="area-key">${rows.map((x,i)=>`<button type="button" data-drill="area" data-value="${E(x.id)}" data-tip="${E(rankTip(x))}"><small>${i+1}</small><strong>${E(x.label)}</strong><b>${E(money(x.net))}</b></button>`).join('')}</div>`;
}
function pharmacyLeaders(){
 const [lead,...rest]=(result.groups.customer||[]).slice(0,8);
 if(!lead)return empty('No pharmacies match the current selection.');
 return `<div class="pharmacy-leaders"><button type="button" class="pharmacy-feature" data-drill="customer" data-value="${E(lead.id)}" data-tip="${E(rankTip(lead))}"><span>TOP ACCOUNT</span><strong>${arabicName(lead.label)}</strong><b>${E(money(lead.net))}</b></button>
 ${rest.map((x,i)=>`<button type="button" class="pharmacy-line" data-drill="customer" data-value="${E(x.id)}" data-tip="${E(rankTip(x))}"><small>${String(i+2).padStart(2,'0')}</small><strong>${arabicName(x.label)}</strong><b>${E(money(x.net))}</b></button>`).join('')}</div>`;
}
function salesBreakdown(){
 return [
  ['products','01 / PRODUCT MIX','Ranked by net sales. Select a product to filter.',rankings('item')],
  ['areas','02 / TERRITORY','Compare net sales across areas. Select an area to filter.',areaColumns()],
  ['accounts','03 / CUSTOMER LEADERS','Top accounts by net sales. Select a pharmacy to filter.',pharmacyLeaders()]
 ].map(([key,kicker,sub,body])=>`<section class="panel insight-panel insight-${key}"><header class="insight-header"><span>${kicker}</span><h2>Net sales by ${key}</h2><p>${sub}</p></header>${body}</section>`).join('');
}
function movements(rows=[]){
 return rows.length?`<div class="table-wrap movement-table" tabindex="0" role="region" aria-label="Sales movements table"><table><thead><tr><th>Date</th><th>Customer</th><th>Product</th><th>Area</th><th>Net units</th><th>Bonus</th>${buRole()?'<th>Bonus %</th>':''}<th>Net sales</th><th>Source</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${E(r.date)}</td><td>${arabicName(r.customer)}</td><td>${E(r.product)}</td><td>${E(r.area)}</td><td>${E(units(r.units))}</td><td>${E(units(r.bonus))}</td>${buRole()?`<td>${E(pct(r.units>0?r.bonus/r.units:null))}</td>`:''}<td>${E(r.orderRef||r.sourceLabel?'JOD '+r.value.toFixed(3):money(r.value))}</td><td>${r.orderRef?'<span class="nw-state nw-posted">'+E(r.orderRef)+'</span>':E(r.sourceLabel||'Sales entry')}</td></tr>`).join('')}</tbody></table></div>`:empty('Try another period or clear narrower filters.');
}
function exportButton(kind){return `<button type="button" class="button excel-export" data-export="${kind}" ${exporting?'disabled':''}><span aria-hidden="true">↧</span> ${exporting?'Preparing Excel…':'Export Excel'}</button>`}
function movementPanel(title){
 if(movementMonth&&!result.movementMonths.includes(movementMonth))movementMonth=0;
 const stats=result.movementStats(movementMonth),pages=Math.max(1,Math.ceil(stats.count/movementPageSize));
 movementPage=Math.min(pages,Math.max(1,movementPage));
 const start=(movementPage-1)*movementPageSize;
 const rows=Array.from(result.movementRows(movementMonth,start,movementPageSize));
 const controls=`<div class="movement-tools"><label class="field">Month<select data-movement-month aria-label="Movement month"><option value="0">${result.movementMonths.length===1?'Current period':'All months in reporting period'}</option>${result.movementMonths.map(m=>`<option value="${m}" ${movementMonth===m?'selected':''}>${monthNames[m-1]} ${result.year}</option>`).join('')}</select></label>
 <p class="movement-count" aria-live="polite">${stats.count?`${units(start+1)}–${units(start+rows.length)} of ${units(stats.count)} movements`:'0 movements'} <span> · Net sales <strong>${E(money(stats.net))}</strong></span></p></div>`;
 const pager=pages>1?`<nav class="movement-pages" aria-label="Movement pages">
  <button class="button ghost" type="button" data-movement-page="1" ${movementPage===1?'disabled':''}>First</button>
  <button class="button ghost" type="button" data-movement-page="${movementPage-1}" ${movementPage===1?'disabled':''}>Previous</button>
  <label class="movement-page-number">Page <input type="number" inputmode="numeric" data-movement-page-input min="1" max="${pages}" value="${movementPage}" aria-label="Movement page number"> of ${units(pages)}</label>
  <button class="button ghost" type="button" data-movement-page="${movementPage+1}" ${movementPage===pages?'disabled':''}>Next</button>
  <button class="button ghost" type="button" data-movement-page="${pages}" ${movementPage===pages?'disabled':''}>Last</button>
 </nav>`:'';
 return panel(title,'All matching sales and returns. Export includes every matching row.',controls+movements(rows)+pager,exportButton('movements'));
}
function opportunities(){
 const k=result.kpis, list=result.opportunities||[];
 const title=isRep(role)?'My pharmacy opportunities':role==='supervisor'?'Team pharmacy opportunities':'Pharmacies to unlock nationally';
 return `<div class="summary-grid">${kpi('Eligible pharmacies',units(k.eligible),'After all current filters')}${kpi('Sales opportunities',units(list.length),'No positive net purchases')}${kpi('Coverage',pct(k.coverage),`${units(k.active)} active pharmacies`,k.coverage==null?'':k.coverage<.5?'red':'green')}${kpi('Indicative potential',money(list.reduce((s,x)=>s+(x.potential||0),0)),'Estimated from purchase history and comparable pharmacies')}</div>`+panel(title,'Open a pharmacy to review its purchase history and product mix.',listRows(list,'opportunities'),exportButton('opportunities'));
}
function follow(){
 const list=result.followUp||[], k=result.kpis, personal=isRep(role),lead=role==='supervisor';
 const scope=lead?'rep':'team', rows=result.groups[scope]||[];
 const under=personal?[]:rows.filter(x=>x.target>0&&x.net<x.target);
 const gap=under.reduce((sum,x)=>sum+x.target-x.net,0);
 const sumPotential=list.reduce((sum,x)=>sum+(x.potential||0),0);
 const headline=personal?'My follow-up list':lead?'Representative follow-up':buRole()?'Portfolio follow-up':'Priority pharmacy list';
 const details=personal?'Pharmacies in your territory, ranked by money to recover.':'Matched prior sales and estimated opportunity size.';
 const kpis=personal?
  kpi('My follow-ups',units(list.length),'Pharmacies assigned to you')
  +kpi('Estimated recovery',money(sumPotential),'Based on the matching prior period')
  +kpi('My coverage',pct(k.coverage),`${units(k.active)} active pharmacies`,k.coverage==null?'':k.coverage<.5?'red':'green')
  +kpi('My net sales',money(k.net),`${signed(k.growth)} vs prior year`):
  kpi('Pharmacies to follow up',units(list.length),'Prioritized by impact')
  +kpi(lead?'Reps below target':'Teams below target',units(under.length),`${units(rows.length)} ${lead?'reps':'teams'} in scope`,under.length?'red':'green')
  +kpi(lead?'Representative target gap':'Team target gap',money(gap),'Cumulative shortfall',gap?'red':'green')
  +(buRole()?kpi('Portfolio bonus %',pct(k.bonusRate),'Bonus units ÷ net units'):kpi('Net sales',money(k.net),`${signed(k.growth)} vs prior year`));
 return `<div class="summary-grid">${kpis}</div>`
 + (under.length?panel(lead?'Representatives to coach':'Teams to coach',lead?'Select a representative to narrow this follow-up list.':'Select a team to narrow the workspace.',`<div class="rankings">${under.slice(0,5).map(x=>`<button class="rank-row" type="button" data-drill="${scope}" data-value="${E(x.id)}"><span class="badge red">Below plan</span><div><strong>${E(x.label)}</strong><small>Target ${E(money(x.target))}</small></div><b>${E(pct(x.net/x.target))}</b></button>`).join('')}</div>`):'')
 +panel(headline,details,listRows(list,'follow'),exportButton('follow'));
}
function matchingAccountRows(rows){
 const q=searchKey(search),visible=rows.filter(r=>!q||searchKey(`${r.label} ${r.area} ${r.reason||''}`).includes(q));
 return visible.sort((a,b)=>{const v=order==='label'?a.label.localeCompare(b.label):(Number(a[order]||0)-Number(b[order]||0));return ascending?v:-v});
}
function listRows(rows,kind){
 const teamView=!isRep(role);
 const sorted=matchingAccountRows(rows),visible=sorted;
 const size=12,max=Math.max(1,Math.ceil(sorted.length/size));linePage=Math.min(linePage,max);
 const head=(k,l)=>`<button type="button" data-sort="${k}">${l}${order===k?(ascending?' ↑':' ↓'):''}</button>`;
 return `<div class="table-tools"><label class="field">Search pharmacies<input data-search dir="auto" type="search" value="${E(search)}" placeholder="Search by pharmacy or area"></label><span aria-live="polite">${units(visible.length)} matches</span></div>`+
 (sorted.length?`<div class="table-wrap account-table" tabindex="0" role="region" aria-label="Pharmacy results table"><table><thead><tr><th>${head('label','Pharmacy')}</th><th>Area</th>${teamView?'<th>Representative</th>':''}${kind==='follow'?'<th>Reason</th>':''}<th>${head('previous','Prior sales')}</th><th>${head('potential','Potential')}</th><th>${head('net','Net sales')}</th></tr></thead><tbody>${sorted.slice((linePage-1)*size,linePage*size).map(r=>`<tr><td><button type="button" class="text-link" data-customer="${E(r.id)}">${arabicName(r.label)}</button></td><td>${E(r.area)}</td>${teamView?`<td>${E(r.rep||'—')}</td>`:''}${kind==='follow'?'<td><span class="badge">'+E(r.reason||'Review')+'</span></td>':''}<td>${E(money(r.previous))}</td><td>${E(money(r.potential))}</td><td>${E(money(r.net))}</td></tr>`).join('')}</tbody></table></div><div class="pager"><button class="button ghost" type="button" data-step="-1" ${linePage===1?'disabled':''}>Previous</button><span>${linePage} of ${max}</span><button class="button ghost" type="button" data-step="1" ${linePage===max?'disabled':''}>Next</button></div>`:empty('No pharmacies match this view.'));
}
function directoryResults(){
 const needle=searchKey(directorySearch);
 if(needle.replace(/\s/g,'').length<2)return '<p class="directory-hint" role="status">Type at least two characters to see matching pharmacies.</p>';
 const known=new Map((baseResult?.facets?.customer||[]).map(x=>[x.value,x]));
 for(const c of data.customers){
  if(isRep(role)&&(c.repId||c.rep)!==roleEntry()?.repId)continue;
  if(filters.rep&&filters.rep!==(c.repId||c.rep))continue;
  if(filters.area&&filters.area!==c.area)continue;
  if(filters.governorate&&filters.governorate!==c.governorate)continue;
  if(!known.has(c.id)&&!c.id.startsWith('NX-ENTITY-')&&!c.id.startsWith('NX-NEW-'))continue;
  if(!known.has(c.id))known.set(c.id,{value:c.id,label:c.name});
 }
 const list=Array.from(known.values()).filter(c=>searchKey(c.label).includes(needle));
 const matches=list.slice(0,directoryLimit);
 return `<p class="directory-count" role="status">${list.length?`${units(list.length)} matching pharmacies`:'No matching pharmacies in your current filters.'}</p>
 ${matches.length?`<ul class="directory-results" aria-label="Matching pharmacies">${matches.map(c=>{
 const account=data.customers.find(x=>x.id===c.value);
 return `<li><button type="button" data-directory-choice="${E(c.value)}"><span class="directory-result-icon" aria-hidden="true">${icon('customer')}</span><span><strong>${arabicName(c.label)}</strong><small>${E(account?.area||'')}${account?.governorate&&account.governorate!==account.area?` · ${E(account.governorate)}`:''}</small></span><span class="directory-arrow" aria-hidden="true">›</span></button></li>`;
 }).join('')}</ul>`:''}
 ${list.length>directoryLimit?`<button type="button" class="button ghost" data-directory-more>Show more</button>`:''}`;
}
function customer(){
 const selected=result.profile||data.customers.find(c=>filters.customer===c.id&&(!isRep(role)||c.repId===roleEntry()?.repId));
 const select=`<div class="directory-search-wrap">
 <label class="field">Search pharmacies<input data-directory-search type="search" dir="auto" value="${E(directorySearch)}" placeholder="Type a pharmacy name" autocomplete="off" aria-controls="directory-results"></label>
 <div id="directory-results">${directoryResults()}</div></div>`;
 if(!selected)return panel('Customer directory','Select an approved pharmacy by name.',select,`<button type="button" class="button primary" data-page="accounts">${isRep(role)?'Add a pharmacy':'Review pharmacy requests'}</button>`);
 const owner=data.reps.find(r=>r.id===selected.repId),k=result.kpis;
 return panel(selected.name,`${selected.area} · ${selected.governorate} · ${selected.segment} · ${owner?.name||''}`,select+`<div class="profile-summary summary-grid">${kpi('Net sales',money(k.net),'Selected period')}${kpi('Prior sales',money(k.previous),signed(k.growth))}${kpi('Purchase lines',units(k.transactions),'Returns included')}</div>`)
 +`<div class="dash-grid">${panel('Purchase trend','Matched-period sales.',trend(result.trend))}${panel('Products purchased','Performance ranked by product.',`<div class="rankings">${(result.groups.item||[]).slice(0,8).map(g=>`<div class="rank-row"><div><strong>${E(g.label)}</strong></div><b>${E(money(g.net))}</b></div>`).join('')||'<p class="empty">No purchases for this period.</p>'}</div>`)}</div>`+(live&&orderState&&(!['country','supervisor'].includes(role)||canViewPage('finance'))?pharmacyCollectionPanel({customer:selected,orders:orderState.orders,summaries:orderState.pharmacyCollections,receipts:orderState.pharmacyReceipts,actor:cloud.identity()}):'')+movementPanel('Pharmacy transaction history');
}
function floatingControls(){
 const chips=facets.filter(k=>filters[k]).map(k=>{
  const value=filters[k], option=result.facets?.[k]?.find(x=>x.value===value);
  const fallback=k==='item'?data.products.find(x=>x.id===value)?.name:k==='customer'?data.customers.find(x=>x.id===value)?.name:k==='rep'?data.reps.find(x=>x.id===value)?.name:null;
  return `<button type="button" class="floating-chip" data-clear="${k}" data-tip="Remove ${E(facetNames[k])} from all charts: ${E(option?.label||fallback||value)}" aria-label="Remove ${E(facetNames[k])} filter"><span>${E(facetNames[k])}: <strong>${k==='customer'?arabicName(option?.label||fallback||value):E(option?.label||fallback||value)}</strong></span><b aria-hidden="true">×</b></button>`;
 });
 return chips.length?`<div class="nx-active-filters floating-filters" aria-label="Selected filters">${chips.join('')}</div>`:'';
}
function clearFloatingFilter(button,key){
 if(button.classList.contains('floating-chip')&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&button.animate){
  const rect=button.getBoundingClientRect(),ghost=button.cloneNode(true);
  ghost.removeAttribute('data-clear');ghost.tabIndex=-1;ghost.setAttribute('aria-hidden','true');ghost.classList.add('chip-ghost');
  Object.assign(ghost.style,{position:'fixed',top:rect.top+'px',left:rect.left+'px',width:rect.width+'px',zIndex:45,pointerEvents:'none'});
  document.body.append(ghost);
  ghost.animate([{opacity:1,transform:'none'},{opacity:0,transform:'translate(12px,-15px) scale(.86)',filter:'blur(2px)'}],{duration:230,easing:'ease-out'}).finished.finally(()=>ghost.remove());
 }
 dataChange({[key]:''});
 $('view').querySelector('.floating-chip, .period-fabs [aria-pressed="true"], .period-fabs button')?.focus({preventScroll:true});
}
function filterOptions(key,values,picked,{hint=false}={}){
 const opts=[...(values||[])];
 if(picked&&!opts.some(x=>x.value===picked)){
  const known=key==='item'?data.products.find(x=>x.id===picked)?.name:key==='customer'?data.customers.find(x=>x.id===picked)?.name:key==='rep'?data.reps.find(x=>x.id===picked)?.name:null;
  opts.unshift({value:picked,label:known||picked});
 }
 const base=key==='item'?'All products':key==='area'?'All areas':'All in role';
 return `<option value="">${base}</option>${opts.map(o=>`<option value="${E(o.value)}" ${o.value===picked?'selected':''}>${E(o.label)}${hint&&o.count===0?' · no lines':''}</option>`).join('')}`;
}
function inlineFilters(){
 const n=facets.filter(k=>filters[k]).length,quick=workspace().quick;
 return `<div class="quick-filter-shell"><button type="button" class="button ghost quick-toggle" data-quick-toggle aria-expanded="${quickOpen}" aria-controls="quick-filters-inline">Quick filters ${quickOpen?'−':'+'}</button>
 <div class="quick-filters ${quick?'has-role-quick':''} ${quickOpen?'is-open':''}" id="quick-filters-inline">
 ${[...(quick?[quick]:[]),'area','item'].map(k=>`<label class="field"><span>${E(facetNames[k])}</span><select data-quick-facet="${k}" aria-label="Quick ${E(facetNames[k])}">${filterOptions(k,result.facets?.[k],filters[k])}</select></label>`).join('')}
 ${n?`<button type="button" class="button ghost quick-reset" data-reset>Clear</button>`:''}</div></div>`;
}
function periodOnly(from){return {...initial(),year:from.year,period:from.period,month:from.month}}
function filterView(){
 if(!filterDraft)return;
 const preview=queryAnalytics(filterDraft),k=preview.kpis,n=facets.filter(key=>filterDraft[key]).length;
 $('filter-preview').innerHTML=`<div><span>IF APPLIED</span><strong>${E(money(k.net))}</strong></div><div><span>SALES LINES</span><strong>${E(units(k.transactions))}</strong></div><div><span>ELIGIBLE ACCOUNTS</span><strong>${E(units(k.eligible))}</strong></div>`;
 const grid=$('filter-grid');
 if(!grid.children.length){
  grid.innerHTML=`<label class="field">Reporting month<select data-month>${monthNames.map((m,i)=>`<option value="${i+1}">${m}</option>`).join('')}</select></label>`+facets.map(key=>`<label class="field">${E(facetNames[key])}<select data-facet="${E(key)}"></select><small class="filter-scope" hidden>Fixed by your role</small></label>`).join('');
 }
 const month=grid.querySelector('[data-month]');
 month.disabled=filterDraft.period!=='MTD';month.value=String(filterDraft.month);
 for(const key of facets){
  const select=grid.querySelector(`[data-facet="${key}"]`),options=preview.facets?.[key]||[];
  const next=filterOptions(key,options,filterDraft[key],{hint:true});
  // Keep the actual select node stable; do not reopen/reset the native picker.
  if(select.innerHTML!==next)select.innerHTML=next;
  select.value=filterDraft[key]||'';
  const roleFixed=workspace().locked.includes(key);
  select.disabled=roleFixed;
  select.nextElementSibling.hidden=!roleFixed;
 }
 $('apply-filters').textContent=n?`Apply filters (${n})`:'Apply filters';
}
function openFilters(){
 filterDraft={...filters};filterView();$('filter-dialog').showModal();
}
function applyFilters(){
 if(!filterDraft)return;
 const next=filterDraft;filterDraft=null;
 $('filter-dialog').close();
 filters=next;linePage=1;refresh();
 $('live-status').textContent=`Filters applied. ${units(result.kpis.transactions)} matching sales lines.`;
 $('view').querySelector('[data-filters]')?.focus({preventScroll:true});
}
$('filter-dialog').addEventListener('close',()=>{filterDraft=null});
function goto(id){if(!canViewPage(id))return;if($('nx-more-dialog').open)$('nx-more-dialog').close();if(id!=='dashboard'&&filters.orderRef)filters=initial();if(!pages.some(x=>x[0]===id))return;$('export-notice').hidden=true;page=id;linePage=1;movementPage=1;movementMonth=0;quickOpen=false;search='';order=id==='follow'||id==='opportunities'?'potential':'net';ascending=false;refresh({keepScroll:false});window.scrollTo(0,0);$('view').focus({preventScroll:true})}
let exportNoticeTimer;
function exportNotice(text,error=false){
 const toast=$('export-notice');
 toast.textContent=text;toast.classList.toggle('error',error);toast.hidden=false;
 clearTimeout(exportNoticeTimer);exportNoticeTimer=setTimeout(()=>{toast.hidden=true},4500);
}
async function exportExcel(kind){
 if(exporting)return;
 const snapshot=result, yr=filters.year, month=kind==='movements'?movementMonth:0, includeBonus=buRole();
 const c=(label,width,kind)=>({label,width,kind});
 const scope=[snapshot.periodLabel,month?monthNames[month-1]+' movements':'',...(filters.orderRef?['Order '+filters.orderRef]:[]),...facets.filter(k=>filters[k]).map(k=>facetNames[k]+': '+(snapshot.facets[k]?.find(x=>x.value===filters[k])?.label||filters[k]))].filter(Boolean).join('  |  ');
 let title,columns,rows,total,count;
 if(kind==='movements'){
  const stats=snapshot.movementStats(month);count=stats.count;
  title='Sales Movements';
  columns=[c('Date',15,'date'),c('Customer',32),c('Product',30),c('Area',25),c('Net units',14,'int'),c('Bonus',13,'int'),...(includeBonus?[c('Bonus %',13,'pct')]:[]),c('Net sales (JOD)',21,'money'),c('Source / order reference',25)];
  rows=(function*(){for(const r of snapshot.movementRows(month))yield [r.date,r.customer,r.product,r.area,r.units,r.bonus,...(includeBonus?[r.units>0?r.bonus/r.units:null]:[]),r.value,r.orderRef||r.sourceLabel||'Sales entry']})();
  total=['TOTAL',null,null,null,stats.units,stats.bonus,...(includeBonus?[stats.units>0?stats.bonus/stats.units:null]:[]),stats.net];
 }else{
  const list=matchingAccountRows(kind==='follow'?snapshot.followUp:snapshot.opportunities);
  count=list.length;title=kind==='follow'?'Follow-up Priorities':'Sales Opportunities';
  columns=[c('Pharmacy',32),c('Area',25),c('Representative',27),c('Prior sales (JOD)',19,'money'),c('Estimated potential (JOD)',24,'money'),c('Net sales (JOD)',20,'money'),c('Reason',52)];
  rows=(function*(){for(const r of list)yield [r.label,r.area,r.rep,r.previous,r.potential,r.net,r.reason]})();
  const sum=k=>list.some(r=>r[k]!=null)?list.reduce((n,r)=>n+(r[k]||0),0):null;
  total=['TOTAL',null,null,sum('previous'),sum('potential'),sum('net'),null];
 }
 if(!count){exportNotice('No matching rows to export.');return}
 exporting=true;
 const buttons=()=>Array.from(document.querySelectorAll('[data-export]'));
 for(const b of buttons()){b.disabled=true;b.textContent='Preparing Excel…'}
 try{
  const {buildWorkbook}=await import('./xlsx.mjs?v=2027010206');
  const blob=await buildWorkbook({title,subtitle:`NEX WELLNESS  ·  ${scope}  ·  ${units(count)} rows`,columns,rows,total});
  const url=URL.createObjectURL(blob), a=document.createElement('a');
  a.href=url;a.download=`nex-wellness-${kind}-${yr}${month?`-${String(month).padStart(2,'0')}`:''}.xlsx`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  exportNotice(`Excel ready · ${units(count)} rows`);
 }catch(error){console.error(error);exportNotice('Could not prepare the Excel file. Please try again.',true);}
 finally{exporting=false;for(const b of buttons()){b.disabled=false;b.innerHTML='<span aria-hidden="true">↧</span> Export Excel'}}
}
function installHint(){
 const ua=navigator.userAgent;
 const ios=/iPhone|iPad|iPod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const android=/Android/i.test(ua);
 const tips=ios?['Open this site in Safari. Tap Share, then Add to Home Screen, and Add. If offered, keep Open as Web App enabled.','افتح الموقع من Safari، اضغط مشاركة (Share)، ثم إضافة إلى الشاشة الرئيسية (Add to Home Screen)، وبعدها إضافة (Add).']:android?['Open this site in Chrome. Tap the three-dot menu ⋮, then Install app or Add to home screen, and confirm.','افتح الموقع من Chrome، اضغط على الثلاث نقاط ⋮، ثم تثبيت التطبيق (Install app) أو إضافة إلى الشاشة الرئيسية، وأكد التثبيت.']:['In Chrome or Edge, use the app install icon in the address bar or the browser menu, then choose Install app.','من Chrome أو Edge، اضغط أيقونة التثبيت بجانب عنوان الموقع أو من قائمة المتصفح، واختر Install app.'];
 $('install-instructions').textContent=tips[0];$('install-instructions-ar').textContent=tips[1];
 if(!$('install-dialog').open)$('install-dialog').showModal();
}
async function install(){
 if(standalone())return;
 if($('nx-more-dialog').open)$('nx-more-dialog').close();
 if(!prompt)return installHint();
 const event=prompt;prompt=null;
 try{await event.prompt();const choice=await event.userChoice;if(choice?.outcome==='dismissed')installVisibility()}catch{installHint()}
}
let tipAnchor=null,tipNode=null,tipLeaveTimer=0,tipOrigin='';
function clearSalesTipLeave(){clearTimeout(tipLeaveTimer);tipLeaveTimer=0;}
function hideSalesTip(){
 clearSalesTipLeave();
 if(tipAnchor){
  const references=(tipAnchor.getAttribute('aria-describedby')||'').split(/\s+/).filter(id=>id&&id!==tipNode?.id);
  if(references.length)tipAnchor.setAttribute('aria-describedby',references.join(' '));
  else tipAnchor.removeAttribute('aria-describedby');
 }
 if(tipNode){if(typeof tipNode.hidePopover==='function'&&tipNode.matches(':popover-open'))tipNode.hidePopover();tipNode.hidden=true;}
 tipAnchor=null;tipOrigin='';
}
function deferSalesTipHide(){clearSalesTipLeave();tipLeaveTimer=setTimeout(hideSalesTip,155);}
function tipText(tag,value,cls){const node=document.createElement(tag);node.className=cls;node.textContent=value;node.dir='auto';return node;}
function fillSalesTip(anchor){
 const [title,...details]=String(anchor.dataset.tip||'').split('\n').filter(Boolean);
 tipNode.replaceChildren(tipText('div',title||'', 'sales-tooltip-title'));
 details.forEach((item,index)=>{
  if(!item.includes(': ')){tipNode.append(tipText('div',item,index===details.length-1&&item==='Select to filter.'?'sales-tooltip-hint':'sales-tooltip-note'));return;}
  const colon=item.indexOf(': '),label=item.slice(0,colon),value=item.slice(colon+2),main=index===0&&label==='Net sales';
  const row=document.createElement('div');row.className=main?'sales-tooltip-metric sales-tooltip-metric-primary':'sales-tooltip-metric';
  row.append(tipText('span',label,'sales-tooltip-label'),tipText('strong',value,'sales-tooltip-value'));
  tipNode.append(row);
 });
}
function placeSalesTip(){
 if(!tipAnchor?.isConnected||!tipNode||tipNode.hidden)return;
 const r=tipAnchor.getBoundingClientRect(),v=window.visualViewport;
 const vx=v?.offsetLeft||0,vy=v?.offsetTop||0,edge=10,gap=8;
 const x0=vx+edge,x1=vx+(v?.width||document.documentElement.clientWidth)-edge;
 const y0=vy+edge,y1=vy+(v?.height||innerHeight)-edge;
 if(r.bottom<=vy||r.top>=y1+edge||r.right<=vx||r.left>=x1+edge){hideSalesTip();return;}
 tipNode.style.maxWidth=Math.max(1,x1-x0)+'px';
 tipNode.style.maxHeight=Math.max(1,y1-y0)+'px';
 const box=tipNode.getBoundingClientRect(),w=box.width,h=box.height;
 const centerX=(r.left+r.right-w)/2,centerY=(r.top+r.bottom-h)/2;
 const clamp=(n,lo,hi)=>Math.max(lo,Math.min(Math.max(lo,hi),n));
 const xs=clamp(centerX,x0,x1-w),ys=clamp(centerY,y0,y1-h);
 const candidates=[['above',xs,r.top-gap-h],['below',xs,r.bottom+gap],['right',r.right+gap,ys],['left',r.left-gap-w,ys]];
 const selected=candidates.find(([,x,y])=>x>=x0&&x+w<=x1+.25&&y>=y0&&y+h<=y1+.25)
  || candidates.map(([side,x,y])=>{const cx=clamp(x,x0,x1-w),cy=clamp(y,y0,y1-h);const overlap=Math.max(0,Math.min(cx+w,r.right)-Math.max(cx,r.left))*Math.max(0,Math.min(cy+h,r.bottom)-Math.max(cy,r.top));return {point:[side,cx,cy],score:overlap+Math.abs(x-cx)+Math.abs(y-cy)}}).sort((a,b)=>a.score-b.score)[0].point;
 tipNode.style.left=selected[1]+'px';tipNode.style.top=selected[2]+'px';tipNode.dataset.placement=selected[0];
}
function showSalesTip(anchor,origin='pointer'){
 clearSalesTipLeave();
 if(anchor===tipAnchor){if(origin!=='pointer')tipOrigin=origin;placeSalesTip();return;}
 hideSalesTip();
 if(!tipNode){
  tipNode=document.createElement('div');tipNode.id='sales-tooltip';tipNode.className='sales-tooltip';tipNode.setAttribute('role','tooltip');
  if(typeof tipNode.showPopover==='function')tipNode.setAttribute('popover','manual');
  tipNode.addEventListener('pointerenter',clearSalesTipLeave);
  tipNode.addEventListener('pointerleave',e=>{if(tipOrigin==='pointer'&&!tipAnchor?.contains(e.relatedTarget))deferSalesTipHide();});
  document.body.append(tipNode);
 }
 tipAnchor=anchor;tipOrigin=origin;fillSalesTip(anchor);tipNode.hidden=false;
 tipNode.showPopover?.();
 const references=new Set((anchor.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean));
 references.add(tipNode.id);anchor.setAttribute('aria-describedby',[...references].join(' '));
 placeSalesTip();
}
document.addEventListener('pointerover',e=>{const a=e.target.closest?.('[data-tip]');if(a&&(e.pointerType==='mouse'||e.pointerType==='pen'))showSalesTip(a)});
document.addEventListener('pointerout',e=>{if(tipOrigin==='pointer'&&tipAnchor?.contains(e.target)&&!tipAnchor.contains(e.relatedTarget)&&!tipNode?.contains(e.relatedTarget))deferSalesTipHide()});
document.addEventListener('focusin',e=>{if(e.target.matches?.('[data-tip]:focus-visible'))showSalesTip(e.target,'focus');else if(tipAnchor!==e.target)hideSalesTip()});
document.addEventListener('focusout',e=>{if(e.target===tipAnchor)hideSalesTip()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')hideSalesTip()});
document.addEventListener('pointerdown',e=>{if(tipAnchor&&!tipAnchor.contains(e.target)&&!tipNode?.contains(e.target))hideSalesTip()});
window.addEventListener('scroll',e=>{if(e.target!==tipNode)placeSalesTip()},{passive:true,capture:true});
window.addEventListener('resize',hideSalesTip,{passive:true});
window.visualViewport?.addEventListener('resize',placeSalesTip,{passive:true});
document.addEventListener('click',e=>{
 const point=e.target.closest?.('.trend-hit');if(point){showSalesTip(point,'tap');return}
 const b=e.target.closest('button');if(!b)return;
 const d=b.dataset;
 if(d.heroProduct){productCarousel.select(d.heroProduct);return}
 if(b.id==='open-roles'){openProfiles();return}
 if(b.id==='log-out'){logOut();return}
 if(b.id==='nx-rep-picker'){const open=b.getAttribute('aria-expanded')!=='true';setRepMenu(open,{focus:true});return}
 if(b.dataset.repChoice&&isRep(b.dataset.repChoice)){selectedRole=b.dataset.repChoice;syncProfilePicker();setRepMenu(false,{focus:true});return}
 if(b.id==='close-roles'){$('roles-dialog').close();return}
 if(d.role&&roleSeeds.some(([id])=>id===d.role)){
   selectedRole=d.role;
   syncProfilePicker();
   return;
 }
 if(d.appInstall!==undefined){void install();return}
 if(d.installClose!==undefined){$('install-dialog').close();return}
 if(d.close!==undefined){$('filter-dialog').close();return}
 if(d.filterReset!==undefined&&filterDraft){filterDraft=periodOnly(filterDraft);filterView();return}
 if(d.apply!==undefined){applyFilters();return}
 if(!analytics)return;
 if(d.directoryChoice){openDirectoryResult(d.directoryChoice);return}
 if(d.directoryMore!==undefined){
  const at=directoryLimit;directoryLimit+=directoryPageSize;
  updateDirectory();$('directory-results')?.querySelectorAll('[data-directory-choice]')[at]?.focus();
  return;
 }
 if(d.movementPage!==undefined){setMovementPage(Number(d.movementPage));return}
 if(d.roleOrders!==undefined&&page==='dashboard'){
  if(!canViewPage('orders'))return;goto('orders');if(page==='orders'&&(!isRep(role)||!readOnlyView()))orderStudio.openPriority(role);return;
 }
 if(d.roleTeam!==undefined&&page==='dashboard'&&role==='supervisor'){
  dashboardTab='analysis';render();$('view').querySelector('[data-tab="analysis"]')?.focus();return;
 }
 if(d.page)goto(d.page);
 else if(d.period){dataChange({period:d.period});$('view').querySelector(`[data-period="${d.period}"]`)?.focus({preventScroll:true})}
 else if(d.tab){dashboardTab=d.tab;render();$('view').querySelector(`[data-tab="${dashboardTab}"]`)?.focus({preventScroll:true})}
 else if(d.quickToggle!==undefined){quickOpen=!quickOpen;render();$('view').querySelector('[data-quick-toggle]')?.focus({preventScroll:true})}
 else if(d.filters!==undefined)openFilters();
 else if(d.reset!==undefined){filters=periodOnly(filters);linePage=1;search='';refresh()}
 else if(d.clear)clearFloatingFilter(b,d.clear);
 else if(d.drill)dataChange({[d.drill]:d.value});
 else if(d.customer){filters=cascadeAnalytics(filters,{customer:d.customer});goto('customer')}
 else if(d.export)void exportExcel(d.export);
 else if(d.clearOrderSale!==undefined){filters=initial();refresh();}
 else if(d.step){linePage+=Number(d.step);render()}
 else if(d.sort){ascending=order===d.sort?!ascending:d.sort==='label';order=d.sort;linePage=1;render()}
});
document.addEventListener('change',e=>{
 const el=e.target,d=el.dataset;
 if(!analytics)return;
 if(d.movementMonth!==undefined){movementMonth=Number(el.value);movementPage=1;render();$('view').querySelector('[data-movement-month]')?.focus({preventScroll:true});return}
 if(d.movementPageInput!==undefined){setMovementPage(Number(el.value));return}
 if(d.year!==undefined)dataChange({year:Number(el.value)});
 else if(d.month!==undefined&&filterDraft){filterDraft=cascadeAnalytics(filterDraft,{month:Number(el.value)});filterView()}
 else if(d.facet&&filterDraft){filterDraft=cascadeAnalytics(filterDraft,{[d.facet]:el.value});filterView()}
 else if(d.quickFacet)dataChange({[d.quickFacet]:el.value});
 else if(d.rank!==undefined){rank=el.value;render()}
});
function setMovementPage(pageNumber){
 if(!Number.isFinite(pageNumber))return;
 movementPage=Math.max(1,Math.trunc(pageNumber));render();
 const input=$('view').querySelector('[data-movement-page-input]');
 if(input)input.focus({preventScroll:true});
 $('view').querySelector('.movement-tools')?.scrollIntoView({block:'nearest'});
}
function updateDirectory(){
 const host=$('directory-results');
 if(host)host.innerHTML=directoryResults();
}
function openDirectoryResult(id){
 if(!data.customers.some(c=>c.id===id&&(!isRep(role)||c.repId===roleEntry()?.repId)))return;
 directorySearch='';directoryLimit=directoryPageSize;
 dataChange({customer:id});
 const heading=$('view').querySelector('h2');
 if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true})}
}
document.addEventListener('compositionend',e=>{
 if(e.target.matches?.('[data-directory-search]')){directorySearch=e.target.value;updateDirectory()}
});
document.addEventListener('keydown',e=>{
 if(e.isComposing)return;
 if(e.key==='Enter'&&e.target.matches?.('[data-movement-page-input]')){e.preventDefault();setMovementPage(Number(e.target.value));return}
 const input=e.target.matches?.('[data-directory-search]'), choice=e.target.closest?.('[data-directory-choice]');
 if(!input&&!choice)return;
 const matches=Array.from($('directory-results')?.querySelectorAll('[data-directory-choice]')||[]);
 if(input&&matches.length&&e.key==='Enter'){e.preventDefault();openDirectoryResult(matches[0].dataset.directoryChoice)}
 else if(e.key==='ArrowDown'&&matches.length){e.preventDefault();matches[Math.min(matches.length-1,choice?matches.indexOf(choice)+1:0)]?.focus()}
 else if(e.key==='ArrowUp'&&choice){e.preventDefault();const i=matches.indexOf(choice);(i>0?matches[i-1]:$('view').querySelector('[data-directory-search]'))?.focus()}
});
document.addEventListener('input',e=>{
 const el=e.target;
 if(el.matches('[data-directory-search]')){
  directorySearch=el.value;directoryLimit=directoryPageSize;
  if(!e.isComposing)updateDirectory();
  return;
 }
 if(el.matches('[data-search]')){
  const pos=el.selectionStart;search=el.value;linePage=1;render();
  const next=$('view').querySelector('[data-search]');next?.focus({preventScroll:true});
  if(pos!=null)try{next?.setSelectionRange(pos,pos)}catch{}
 }
});
$('roles').addEventListener('keydown',e=>{
 const trigger=$('nx-rep-picker'), picked=e.target.closest?.('[data-rep-choice]');
 if(!trigger||(!picked&&e.target!==trigger))return;
 const open=trigger.getAttribute('aria-expanded')==='true';
 if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();setRepMenu(false,{focus:true});return;}
 if(e.key==='Tab'&&open){setRepMenu(false,{focus:!!picked});return;}
 if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
  e.preventDefault();
  if(!open){setRepMenu(true,{focus:true,last:e.key==='ArrowUp'||e.key==='End'});return;}
  const items=repItems(), n=items.indexOf(picked), last=items.length-1;
  const next=e.key==='Home'?0:e.key==='End'?last:e.key==='ArrowDown'?(n+1)%items.length:(n<=0?last:n-1);
  items[next]?.focus();
 }else if(open&&e.key.length===1&&/^[a-z]$/i.test(e.key)&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
  const item=repItems().find(el=>el.getAttribute('aria-label').toLowerCase().startsWith(e.key.toLowerCase()));
  if(item){e.preventDefault();item.focus();}
 }
});
$('roles-dialog').addEventListener('pointerdown',e=>{if(!e.target.closest('#nx-rep-section'))setRepMenu(false)});
$('roles-dialog').addEventListener('cancel',e=>{
 if($('nx-rep-picker')?.getAttribute('aria-expanded')==='true'){e.preventDefault();setRepMenu(false,{focus:true});}
});
$('roles-dialog').addEventListener('close',resetProfileForm);
$('nx-demo-eye').addEventListener('click',()=>passwordVisible($('nx-demo-password').type==='password'));
$('nx-demo-password').addEventListener('input',()=>profileError());
$('select-profile').addEventListener('submit',e=>{
 e.preventDefault();
 if(live||!$('roles-dialog').open)return;
 const field=$('nx-demo-password');
 if(field.value!==DEMO_PASSWORD){profileError(field.value?'That password is incorrect. Try again.':'Enter your six-digit password.');field.focus();field.select();return;}
 if(!$('shell').hidden&&selectedRole===role){$('roles-dialog').close();return;}
 void enter(selectedRole);
});
$('nx-more-close').addEventListener('click',()=>$('nx-more-dialog').close());
window.addEventListener('storage',e=>{if(live)return;if(e.key===null||e.key===foundationKey||e.key==='nex.pharmacy.onboarding.v1'){if(data&&!$('shell').hidden&&!selectable(role)){logOut();return}refreshPharmacyWorkspace();if(data&&['accounts','settings','orders'].includes(page)&&!$('shell').hidden)render()}});
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
function installVisibility(){const installed=standalone();for(const button of document.querySelectorAll('[data-app-install]'))button.hidden=installed;}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();prompt=e;installVisibility()});
window.addEventListener('appinstalled',()=>{prompt=null;for(const button of document.querySelectorAll('[data-app-install]'))button.hidden=true;$('live-status').textContent='App installed.'});
matchMedia('(display-mode: standalone)').addEventListener?.('change',installVisibility);
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
const requested=new URLSearchParams(location.search).get('role');
if(!live&&roleSeeds.some(x=>x[0]===requested))role=requested;
selectedRole=role;
if(!live){syncFoundationProfiles();rolesView();document.querySelector('.nx-launch-edition span').textContent='DEMO • FICTIONAL DATA';}else{document.querySelector('.nx-launch-edition span').textContent='LIVE • SECURE WORKSPACE';$('open-roles').textContent='Sign in with Google';$('remember-gate').hidden=false;$('remember-me').checked=cloud.rememberPreference();$('roles-dialog').hidden=true;$('open-release-notes').hidden=true;document.documentElement.dataset.mode='live';const button=$('open-roles');button.disabled=true;cloud.resume(()=>location.reload()).then(async p=>{if(p){roleSeeds=[[p.role,labelFor(p.role),'Approved account',p.person]];await enter(p.role,false);}}).catch(e=>{ $('gate-error').hidden=false;$('gate-error').textContent='Unable to restore your verified session. '+e.message;}).finally(()=>{button.disabled=false;});}installVisibility();if(!live)$('open-roles').disabled=false;
const existing=session.get();if(roleSeeds.some(x=>x[0]===existing)&&requested===existing)void enter(existing,false);

$('hero-product-image').addEventListener('error',e=>e.target.closest('.nex-hero-media').classList.add('media-unavailable'));
$('hero-product-image').addEventListener('load',e=>e.target.closest('.nex-hero-media').classList.remove('media-unavailable'));

installAutocomplete();
