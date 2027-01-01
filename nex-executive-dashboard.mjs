import {catalogForProduct} from './brand.mjs?v=2027010202';
// The overview consumes the same role-scoped, filtered analytics result as the Sales Movements screen.
// It never reads a wider database, adds synthetic records, or calculates implied receivables.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=new Intl.NumberFormat('en-JO',{maximumFractionDigits:0});
const dec=new Intl.NumberFormat('en-JO',{minimumFractionDigits:0,maximumFractionDigits:1});
const amount=new Intl.NumberFormat('en-JO',{minimumFractionDigits:3,maximumFractionDigits:3});
const integer=v=>num.format(Number(v)||0);
const percent=v=>Number.isFinite(v)?dec.format(v*100)+'%':'—';
const exact=v=>Number.isFinite(v)?'JOD '+amount.format(v):'—';
const clamp=n=>Math.min(100,Math.max(0,n));
const blank=(message)=>`<div class="nx-empty-mini"><span aria-hidden="true">—</span><p>${esc(message)}</p></div>`;
const arrow='<span class="nx-insight-arrow" aria-hidden="true">↗</span>';
function card(title,eyebrow,sub,body,extra=''){return `<section class="panel nx-exec-card"><header class="nx-exec-card-head"><div><span class="nx-exec-eyebrow">${esc(eyebrow)}</span><h2>${esc(title)}</h2><p>${esc(sub)}</p></div>${extra}</header>${body}</section>`}
function drill(dim,id,body,attr=''){return `<button type="button" class="nx-exec-drill" data-drill="${esc(dim)}" data-value="${esc(id)}" ${attr}>${body}</button>`}
const targetText=row=>row.target>0?percent(row.net/row.target):'—';
export function overviewBreakdown(result,products,filters={}){
 const itemGroups=new Map((result.groups.item||[]).map(x=>[x.id,x]));
 const allowed=new Set((result.facets?.item||[]).map(x=>x.value));
 return products.filter(p=>p.active!==false&&(!filters.item||p.id===filters.item)&&(!filters.category||p.category===filters.category)&&(!filters.unit||p.unit===filters.unit)&&(allowed.has(p.id)||itemGroups.has(p.id))).map(p=>({product:p,group:itemGroups.get(p.id)||null})).sort((a,b)=>(b.group?.net||0)-(a.group?.net||0)||a.product.name.localeCompare(b.product.name));
}
function brandedProducts(result,products,filters){
 const groupRows=overviewBreakdown(result,products,filters);
 return groupRows.length?`<div class="nx-sku-list">${groupRows.map(({product:p,group:g})=>{
 const brand=catalogForProduct(p.id),actual=Boolean(g?.count),ratio=g&&g.target>0?g.net/g.target:null;
 const share=result.kpis.net>0&&actual?g.net/result.kpis.net:null;
 return drill('item',p.id,`<div class="nx-sku-image" style="--sku-tint:${esc(brand?.surface||'#F8EFEA')}">${brand?`<img src="${esc(brand.card)}" alt="" loading="lazy" width="64" height="64">`:'<span>SKU</span>'}</div><div class="nx-sku-info"><small>${esc(p.id)} · ${esc(p.category||'Product')}</small><strong>${esc(brand?.short||p.name)}</strong><div class="nx-sku-meta"><span>${actual?integer(g.units)+' net units':'No matching sales lines'}</span>${actual?`<span>${integer(g.bonus)} bonus</span>`:''}${g?.target>0?`<span>${percent(ratio)} value target</span>`:''}${g?.targetUnits>0?`<span>${integer(g.units)} / ${integer(g.targetUnits)} target units</span>`:''}</div></div><div class="nx-sku-sales"><strong>${actual?exact(g.net):'—'}</strong><small>${share!=null?percent(share)+' of net sales':g?.target>0?'Target set':'No recorded actual'}</small></div>${arrow}`);
 }).join('')}</div>`:blank('No products match this scope.');
}
function scorecard(groups,dimension){
 const list=(groups||[]).filter(g=>g.count||g.target>0).slice(0,8),scale=Math.max(1,...list.map(g=>Math.abs(g.net)));
 return list.length?`<div class="nx-scorecard"><div class="nx-score-labels"><span>${dimension==='rep'?'Representative':'Territory'}</span><span>Net sales</span><span>Target %</span></div>${list.map(g=>drill(dimension,g.id,`<div class="nx-score-name"><strong><bdi>${esc(g.label)}</bdi></strong><span class="nx-score-track"><i class="${g.net<0?'negative':''}" style="width:${clamp(Math.abs(g.net)/scale*100)}%"></i></span></div><strong class="nx-score-value">${g.count?exact(g.net):'—'}</strong><span class="nx-score-attain ${g.target>0?(g.net>=g.target?'good':'gap'):''}" title="${g.target>0?'Target '+exact(g.target):'No target in this scope'}">${targetText(g)}</span>`)).join('')}</div>`:blank('No matching sales or targets.');
}
function topAccounts(groups){
 const list=(groups||[]).filter(g=>g.count&&g.net>0).slice(0,5);
 return list.length?`<div class="nx-account-list">${list.map((g,i)=>drill('customer',g.id,`<span class="nx-account-number">${String(i+1).padStart(2,'0')}</span><div><strong><bdi>${esc(g.label)}</bdi></strong><small>${integer(g.count)} recorded lines</small></div><strong>${exact(g.net)}</strong>${arrow}`)).join('')}</div>`:blank('No accounts with positive net sales in this selection.');
}
function nextActions(result,role,permitted){
 const actions=[];
 if(permitted('orders'))actions.push(['orders','Orders',role==='country'?'Open approvals and orders':role==='supervisor'?'Review team orders':'Create or review an order','→']);
 if(permitted('opportunities'))actions.push(['opportunities','Coverage opportunities',integer(result.opportunities?.length)+' assigned accounts without net sales','↗']);
 if(permitted('follow'))actions.push(['follow','Recovery priorities',result.kpis.previous==null?'Prior-year dataset not available':integer(result.followUp?.length)+' accounts below matched prior period','↗']);
 if(permitted('targets'))actions.push(['targets','Target setup / performance',result.kpis.target>0?'Review assigned targets':'No matched value target configured','⊙']);
 if(permitted('finance'))actions.push(['finance','Finance and collections','Review invoice balances, COD and receivables','→']);
 if(permitted('visits'))actions.push(['visits','Field visits',role==='country'?'Monitor field activity':role==='supervisor'?'Review field activity':'Register a field visit','↗']);
 return actions.length?`<div class="nx-next-list">${actions.map(([page,title,detail,ico])=>`<button type="button" data-page="${page}"><span class="nx-action-bubble" aria-hidden="true">${ico}</span><span><strong>${esc(title)}</strong><small>${esc(detail)}</small></span>${arrow}</button>`).join('')}</div>`:blank('No action screens assigned to this role.');
}
export function renderExecutiveDashboard({result,products,filters,role,live,permitted,kpi,metrics,trend,coverage,plan}){
 const k=result.kpis,hasLines=k.transactions>0,roleRep=role!=='country'&&role!=='supervisor',dim=roleRep?'area':'rep',roleName=role==='country'?'Business performance':role==='supervisor'?'Team performance':'Territory performance';
 const scope=live?'Confirmed sales ledger':'Demonstration data',hasTarget=k.target>0;
 const cards=metrics()+`<div class="summary-grid nx-extra-kpis">${kpi('Net units',hasLines?integer(k.units):'—',k.targetUnits>0?`${integer(k.targetUnits)} target units · ${percent(k.unitAchievement??k.units/k.targetUnits)} achieved`:'Sum of sold and returned units across SKUs')}${kpi('Bonus units',hasLines?integer(k.bonus):'—','Recorded units; not included in net sales value')}${kpi('Sales lines',integer(k.transactions),'Invoice / posted sales lines; not order count')}${kpi('Value to target',hasTarget?exact(k.target-k.net):'—',hasTarget?(k.net>k.target?'Above plan: negative remaining gap':'Remaining to matched target'):'No matched value target configured')}</div>`;
 return `<div class="nx-executive-dashboard"><div class="nx-report-head"><div><span class="nx-live-indicator ${live?'':'demo'}"></span><b>${esc(scope)}</b><span>${esc(result.periodStart)} → ${esc(result.periodEnd)}</span></div><button type="button" data-tab="movements">Inspect sales lines ${arrow}</button></div>
 ${cards}
 <div class="nx-exec-grid nx-exec-primary">${card('Sales pulse','01 / SALES INTELLIGENCE',hasLines?(k.previous==null?'Net invoiced sales across the selected dates. Prior-year data not available.':'Net invoiced sales vs the matched prior-year period.'):'No recorded invoice / posted lines in this period.',hasLines||k.previous!=null?trend(result.trend):blank('No movement data for these filters.'),'<span class="nx-report-chip">JOD</span>')}${card('Coverage & action','02 / FIELD INTELLIGENCE','Coverage uses eligible pharmacies only, excluding negative-net accounts.',k.eligible?coverage():blank('No eligible pharmacies in this scope.'),'<span class="nx-report-chip">'+(k.eligible?percent(k.coverage):'—')+'</span>')}</div>
 <div class="nx-exec-grid nx-exec-secondary">${card('The NEX collection','03 / SKU PERFORMANCE','Recorded value, units and bonus by product. Tap any SKU to filter the report.',brandedProducts(result,products,filters))}${card(roleName,'04 / TERRITORY INTELLIGENCE',roleRep?'Your assigned areas; select an area to investigate.':'Sales and assigned target by representative. Select a row to filter.',scorecard(result.groups[dim],dim))}</div>
 ${!roleRep?card('Sales by area','TERRITORY / GEOGRAPHIC DETAIL','View area-level sales and explicitly allocated targets. Tap a territory to filter.',scorecard(result.groups.area,'area')):''}
 <div class="nx-exec-grid nx-exec-secondary">${card('Accounts to retain','05 / ACCOUNT INTELLIGENCE','Five largest positive-net accounts in this selection.',topAccounts(result.groups.customer))}${card('What needs attention','06 / ACTION CENTRE','Turn the current reporting scope into the next commercial action.',nextActions(result,role,permitted))}</div>
 ${hasTarget?card('Sales vs value target','07 / PERFORMANCE MANAGEMENT','Matched target for the selected period; no target is estimated for an unassigned scope.',plan(result.trend)):card('Value target not assigned','07 / PERFORMANCE MANAGEMENT','Target attainment and remaining value stay blank until a matching target is configured.',blank('No matching value target in this selection.'),permitted('targets')?'<button type="button" class="button ghost" data-page="targets">Open targets</button>':'')}
 <footer class="nx-data-note">Net sales include recorded returns and exclude bonus value. Sales are not collections or available stock. All metrics respect the selected reporting scope and authenticated role.</footer></div>`;
}
