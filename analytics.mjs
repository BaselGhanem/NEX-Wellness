// Observations and commercial plans are synthetic. Monetary arithmetic uses integer fils.
const DIMENSIONS = ['unit','category','item','team','supervisor','rep','area','governorate','segment','customer'];
const GROUPS = ['unit','item','area','team','rep','customer','category'];
const MONTH_NAMES = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const DM = Object.fromEntries(DIMENSIONS.map((key,i) => [key,i]));
const NONE = -1, MULTIPLE = -2;
const pad = n => String(n).padStart(2,'0');
const day = (year,month,d) => `${year}-${pad(month)}-${pad(d)}`;
const daysInMonth = (year,month) => new Date(Date.UTC(year,month,0)).getUTCDate();
const asMoney = fils => Math.round(fils)/1e3;
const fils = value => Math.round((Number(value)||0)*1e3);
const sum = (a,b) => a + b;
const netGrowth = (net,previous) => previous > 0 ? (net-previous)/previous : null;
const ratio = (num,den) => den>0 ? num/den : null;
const monthOf = date => +date.slice(5,7);
const dayOf = date => +date.slice(8,10);
const classify = key => key === 'serums' ? 'Serums' : key === 'routine' ? 'Daily Ritual' : key;
const ordinal = (a,b) => a.localeCompare(b,'en',{numeric:true,sensitivity:'base'});
const monthLabel = (start,end) => `${MONTH_NAMES[monthOf(start)-1]} ${dayOf(start)} – ${MONTH_NAMES[monthOf(end)-1]} ${dayOf(end)}, ${end.slice(0,4)}`;

function periodFor(asOf,years,filters) {
  const year = years.has(Number(filters.year)) ? Number(filters.year) : Math.max(...years);
  const period = ['MTD','YTD','FULL'].includes(filters.period) ? filters.period : 'YTD';
  const currentYear = Number(asOf.slice(0,4));
  const maxMonth = year === currentYear ? monthOf(asOf) : 12;
  const rawMonth = Math.trunc(Number(filters.month));
  const month = Number.isFinite(rawMonth) && rawMonth >= 1 ? Math.min(maxMonth,rawMonth) : maxMonth;
  const endDay = year === currentYear && month === maxMonth ? dayOf(asOf) : daysInMonth(year,month);
  const first = period==='MTD' ? month : 1;
  const last = period==='FULL' ? 12 : month;
  const lastDay = period==='FULL' ? 31 : endDay;
  const start = day(year,first,1), end = day(year,last,lastDay);
  const older = years.has(year-1);
  const previousStart = older ? day(year-1,first,1) : null;
  const previousEnd = older ? day(year-1,last,Math.min(lastDay,daysInMonth(year-1,last))) : null;
  return {year,period,month,start,end,first,last,lastDay,previousStart,previousEnd,older,
    label:period==='FULL'?`Full year ${year}`:`${period} · ${monthLabel(start,end)}`};
}
function scopeFor(role) {
  if(role.repId) return {rep:r=>r.id===role.repId,product:()=>true};
  if(role.id==='supervisor') return {rep:r=>r.supervisor===role.supervisor,product:()=>true};
  if(role.id==='serums'||role.id==='routine') return {rep:()=>true,product:p=>p.unit===role.id};
  return {rep:()=>true,product:()=>true};
}
function dimensionMatcher(values, criteria) {
  let absent=NONE;
  for(let i=0;i<criteria.length;i++){
    if(!criteria[i] || values[i]===criteria[i]) continue;
    if(absent!==NONE) return MULTIPLE;
    absent=i;
  }
  return absent;
}
function baseGroup(id,label) { return {id,label,net:0,previous:0,target:0,targetUnits:0,units:0,bonus:0,count:0}; }
function take(map,id,label) {
  let g=map.get(id);
  if(!g) { g=baseGroup(id,label); map.set(id,g); }
  return g;
}
function addMotion(g,r,current,value) {
  if(current){g.net+=value;g.units+=Number(r.units)||0;g.bonus+=Number(r.bonus)||0;g.count++;}
  else g.previous+=value;
}
function serializeGroup(x,older) {
  return {...x,net:asMoney(x.net),previous:older?asMoney(x.previous):null,target:asMoney(x.target)};
}
function shortRow(r,customer,product) {
  return {date:r.date,customer:customer.name,customerId:customer.id,product:product.name,productId:product.id,
    area:customer.area,orderRef:r.orderRef||'',sourceLabel:r.historical===true?'Historical invoice · '+(r.source==='historical-online'?'online':'trade'):'',value:Number(r.value)||0,units:Number(r.units)||0,bonus:Number(r.bonus)||0};
}
function movementOrder(a,b){return b.date.localeCompare(a.date)||Number(Boolean(b.orderRef))-Number(Boolean(a.orderRef))||Math.abs(b.value)-Math.abs(a.value)||ordinal(a.customerId,b.customerId)||ordinal(a.productId,b.productId);}
function targetFraction(window,month) {
  if(month < window.first || month > window.last) return 0;
  return month===window.last ? window.lastDay/daysInMonth(window.year,month) : 1;
}
function groupDesc(a,b){return b.net-a.net || b.previous-a.previous || ordinal(a.label,b.label);}

export function createAnalytics(data) {
  const reps = new Map(data.reps.map(x => [x.id,x]));
  const items = new Map(data.products.map(x => [x.id,x]));
  const buyers = new Map([...(data.live?(data.entities||[]).filter(x=>!x.aliasOf):(data.orderEntities||[])),...data.customers].map(x => [x.id,x]));
  const roles = new Map(data.roles.map(x => [x.id,x]));
  const years = new Set([...data.rows.map(x => Number(x.year)),...(data.years||[]),...(data.live?[Number(data.asOf.slice(0,4))]:[])]);
  if(!years.size) years.add(Number(data.asOf.slice(0,4)));
  const monthsByYear = new Map();
  // Group references once; a filter interaction examines only the two comparable windows.
  for(const r of data.rows){
    const yr=Number(r.year), m=monthOf(r.date);
    let buckets=monthsByYear.get(yr);
    if(!buckets){buckets=Array.from({length:13},()=>[]);monthsByYear.set(yr,buckets);}
    buckets[m]?.push(r);
  }
  let cachedKey='',cachedResult=null;
  function query(roleId, filters = {}) {
    const role = roles.get(roleId);
    if(!role || role.id==='finance') throw new RangeError('Unknown role');
    const criteria = DIMENSIONS.map(key => filters[key] == null ? '' : String(filters[key]));
    const orderRef=String(filters.orderRef||'');
    const window = periodFor(data.asOf,years,filters);
    const strictFacets=filters.strictFacets===true;
    const key = JSON.stringify([roleId,window.year,window.period,window.month,orderRef,strictFacets,...criteria]);
    if(cachedKey===key && cachedResult) return cachedResult;
    const makeMap = () => new Map();
    const scope = scopeFor(role), scopeReps = new Set(), scopeItems = new Set();
    for(const rep of data.reps) if(scope.rep(rep)) scopeReps.add(rep.id);
    for(const product of data.products) if(scope.product(product)) scopeItems.add(product.id);
    const facets = Object.fromEntries(DIMENSIONS.map(k => [k,new Map()]));
    const productEvidence=Object.fromEntries(DIMENSIONS.slice(0,3).map(k=>[k,new Set()]));
    const geographicSelection=criteria.slice(3).some(Boolean)||!!orderRef;
    const groups = Object.fromEntries(GROUPS.map(k => [k,new Map()]));
    const summary = baseGroup('all','All');
    // Separate eligibility from transactions. An assigned account without a sale remains visible.
    const assigned = new Map(), available = new Map(), eligible = [];
    const hasSelectedProducts = data.products.some(p=>scopeItems.has(p.id)&&
      (!criteria[DM.unit]||p.unit===criteria[DM.unit])&&(!criteria[DM.category]||p.category===criteria[DM.category])&&
      (!criteria[DM.item]||p.id===criteria[DM.item]));
    function markFacet(dim,value,label,count=0){
      if(value==null||value==='')return;
      const id=String(value), map=facets[dim];
      let option=map.get(id);
      if(!option){option={value:id,label,count:0};map.set(id,option);}
      option.count+=count;
    }
    const productFilters=criteria.slice(0,3), buyerFilters=criteria.slice(3);
    const potentialBuyers = [];
    for(const customer of data.customers){
      if(!scopeReps.has(customer.repId)||data.live&&(customer.id==='ONLINE'||customer.active===false&&customer.archivedAt))continue;
      const r=reps.get(customer.repId);
      assigned.set(r.id,(assigned.get(r.id)||0)+1);
      const values=[r.team,r.supervisor,r.id,customer.area,customer.governorate,customer.segment,customer.id];
      const miss=dimensionMatcher(values,buyerFilters);
      if(miss===MULTIPLE)continue;
      const labels=[r.team,r.supervisor,r.name,customer.area,customer.governorate,customer.segment,customer.name];
      if(hasSelectedProducts){
        if(miss===NONE) for(let i=0;i<values.length;i++) markFacet(DIMENSIONS[i+3],values[i],labels[i]);
        else markFacet(DIMENSIONS[miss+3],values[miss],labels[miss]);
      }
      if(miss!==NONE)continue;
      potentialBuyers.push(customer);
      if(!hasSelectedProducts)continue;
      eligible.push(customer);
      available.set(r.id,(available.get(r.id)||0)+1);
    }
    for(const p of data.products){
      if(!scopeItems.has(p.id)||!potentialBuyers.length&&!data.live)continue;
      const values=[p.unit,p.category,p.id], labels=[classify(p.unit),p.category,p.name];
      const miss=dimensionMatcher(values,productFilters);
      if(miss===NONE) for(let i=0;i<3;i++)markFacet(DIMENSIONS[i],values[i],labels[i]);
      else if(miss!==MULTIPLE)markFacet(DIMENSIONS[miss],values[miss],labels[miss]);
    }
    const trends = Array.from({length:window.period==='MTD'?window.lastDay:window.last},(_,i)=>baseGroup(i+1,
      window.period==='MTD'?`${MONTH_NAMES[window.month-1]} ${pad(i+1)}`:MONTH_NAMES[i]));
    const movementIndex=Array.from({length:13},()=>[]), movementTotals=Array.from({length:13},()=>baseGroup('month','Month'));
    const monthOptions=Array.from({length:window.last-window.first+1},(_,i)=>window.first+i);
    const sortedMonths=new Set();
    const lastSeen = new Map();
    function collect(rs, from, to, current){
      if(!from||!rs)return;
      for(let m=window.first;m<=window.last;m++) for(const row of rs[m]){
        if(orderRef&&row.orderRef!==orderRef)continue;
        if(!scopeItems.has(row.productId)||!scopeReps.has(row.repId)||row.date < from||row.date > to)continue;
        const p=items.get(row.productId), c=buyers.get(row.customerId), r=reps.get(row.repId);
        if(!p||!c||!r)continue;
        const area=row.area||c.area,governorate=row.governorate||c.governorate;
        const vals=[p.unit,p.category,p.id,r.team,r.supervisor,r.id,area,governorate,c.segment,c.id];
        const miss=dimensionMatcher(vals,criteria);
        if(strictFacets&&geographicSelection){if(miss===NONE)for(let d=0;d<3;d++)productEvidence[DIMENSIONS[d]].add(vals[d]);else if(miss>=0&&miss<3)productEvidence[DIMENSIONS[miss]].add(vals[miss]);}
        if(current && miss!==MULTIPLE){
          // Count movements for all applicable cascading values; ignore that facet's own selection.
          const labels=[classify(p.unit),p.category,p.name,r.team,r.supervisor,r.name,area,governorate,c.segment,c.name];
          if(miss===NONE) for(let d=0;d<DIMENSIONS.length;d++)markFacet(DIMENSIONS[d],vals[d],labels[d],1);
          else markFacet(DIMENSIONS[miss],vals[miss],labels[miss],1);
        }
        if(miss!==NONE)continue;
        const val=fils(row.value);
        addMotion(summary,row,current,val);
        const bucket=window.period==='MTD'?dayOf(row.date):m;
        if(trends[bucket-1])addMotion(trends[bucket-1],row,current,val);
        addMotion(take(groups.unit,p.unit,classify(p.unit)),row,current,val);
        addMotion(take(groups.item,p.id,p.name),row,current,val);
        addMotion(take(groups.category,p.category,p.category),row,current,val);
        addMotion(take(groups.area,area,area),row,current,val);
        addMotion(take(groups.team,r.team,r.team),row,current,val);
        addMotion(take(groups.rep,r.id,r.name),row,current,val);
        addMotion(take(groups.customer,c.id,c.name),row,current,val);
        if(current && val>0 && (!lastSeen.has(c.id)||row.date>lastSeen.get(c.id)))lastSeen.set(c.id,row.date);
        if(current){movementIndex[m].push(row);addMotion(movementTotals[m],row,true,val);}
      }
    }
    collect(monthsByYear.get(window.year),window.start,window.end,true);
    if(window.older)collect(monthsByYear.get(window.year-1),window.previousStart,window.previousEnd,false);

    // Monthly targets are scenario plans: account/area views allocate a rep plan evenly
    // across that rep's assigned accounts. A partial month uses elapsed days.
    const repTarget = makeMap();
    const detailedMonths=new Set((data.targets||[]).filter(t=>data.live&&t.productId&&t.area).map(t=>JSON.stringify([t.repId,Number(t.year),Number(t.month)])));
    for(const t of data.targets || []){
      const m = Number(t.month), fraction = targetFraction(window,m);
      if(!fraction||Number(t.year)!==window.year||!scopeReps.has(t.repId))continue;
      // Detailed live plans are exact rep / area / SKU facts; never allocate them
      // to account tiers or customers, or double-count legacy monthly budgets.
      if(data.live&&t.productId&&t.area){
        const p=items.get(t.productId),r=reps.get(t.repId);
        if(!p||!r||!scopeItems.has(p.id))continue;
        if(strictFacets&&!criteria[DM.segment]&&!criteria[DM.customer]){
          const vals=[p.unit,p.category,p.id,r.team,r.supervisor,r.id,t.area,t.governorate,'',''],labels=[classify(p.unit),p.category,p.name,r.team,r.supervisor,r.name,t.area,t.governorate,'',''],miss=dimensionMatcher(vals,criteria);
          if(miss===NONE){for(let i=0;i<8;i++)markFacet(DIMENSIONS[i],vals[i],labels[i]);for(let i=0;i<3;i++)productEvidence[DIMENSIONS[i]].add(vals[i]);}
          else if(miss!==MULTIPLE&&miss>=0&&miss<8){markFacet(DIMENSIONS[miss],vals[miss],labels[miss]);if(miss<3)productEvidence[DIMENSIONS[miss]].add(vals[miss]);}
        }
        if(dimensionMatcher([p.unit,p.category,p.id],productFilters)!==NONE)continue;
        if(criteria[DM.team]&&r.team!==criteria[DM.team]||criteria[DM.supervisor]&&r.supervisor!==criteria[DM.supervisor]||criteria[DM.rep]&&r.id!==criteria[DM.rep]||criteria[DM.area]&&t.area!==criteria[DM.area]||criteria[DM.governorate]&&t.governorate!==criteria[DM.governorate]||criteria[DM.segment]||criteria[DM.customer])continue;
        const target=fils(t.value)*fraction,targetUnits=(Number(t.targetUnits)||0)*fraction;
        const apply=g=>{g.target+=target;g.targetUnits+=targetUnits;};
        apply(summary);apply(take(groups.unit,p.unit,classify(p.unit)));apply(take(groups.item,p.id,p.name));apply(take(groups.category,p.category,p.category));apply(take(groups.team,r.team,r.team));apply(take(groups.rep,r.id,r.name));apply(take(groups.area,t.area,t.area));
        if(window.period==='MTD')for(const bucket of trends){bucket.target+=target/trends.length;bucket.targetUnits+=targetUnits/trends.length;}
        else if(trends[m-1])apply(trends[m-1]);
        continue;
      }
      // Real monthly representative plans have no product allocation. Never invent a
      // product-level target, or distribute it to pharmacies without approval.
      if(data.live&&!t.productId){
        if(detailedMonths.has(JSON.stringify([t.repId,Number(t.year),Number(t.month)])))continue;
        const r=reps.get(t.repId);
        if(!r||productFilters.some(Boolean)||criteria[DM.area]||criteria[DM.governorate]||criteria[DM.segment]||criteria[DM.customer])continue;
        if(criteria[DM.team]&&r.team!==criteria[DM.team]||criteria[DM.supervisor]&&r.supervisor!==criteria[DM.supervisor]||criteria[DM.rep]&&r.id!==criteria[DM.rep])continue;
        const target=fils(t.value)*fraction;
        summary.target+=target;
        take(groups.team,r.team,r.team).target+=target;
        take(groups.rep,r.id,r.name).target+=target;
        if(window.period==='MTD')for(const bucket of trends)bucket.target+=target/trends.length;
        else if(trends[m-1])trends[m-1].target+=target;
        continue;
      }
      if(!scopeItems.has(t.productId))continue;
      const p=items.get(t.productId), r=reps.get(t.repId);
      if(!p||!r || dimensionMatcher([p.unit,p.category,p.id],productFilters)!==NONE)continue;
      if(criteria[DM.team]&&r.team!==criteria[DM.team]||criteria[DM.supervisor]&&r.supervisor!==criteria[DM.supervisor]||
         criteria[DM.rep]&&r.id!==criteria[DM.rep])continue;
      const share = ratio(available.get(r.id)||0,assigned.get(r.id)||0) || 0;
      if(!share)continue;
      const target = fils(t.value) * fraction * share;
      if(!target)continue;
      summary.target+=target;
      take(groups.unit,p.unit,classify(p.unit)).target+=target;
      take(groups.item,p.id,p.name).target+=target;
      take(groups.category,p.category,p.category).target+=target;
      take(groups.team,r.team,r.team).target+=target;
      take(groups.rep,r.id,r.name).target+=target;
      repTarget.set(r.id,(repTarget.get(r.id)||0)+target);
      if(window.period==='MTD') for(const bucket of trends) bucket.target+=target/trends.length;
      else if(trends[m-1]) trends[m-1].target+=target;
    }
    for(const c of eligible){
      const allocated=(repTarget.get(c.repId)||0)/(available.get(c.repId)||1);
      if(allocated){
        take(groups.area,c.area,c.area).target+=allocated;
        take(groups.customer,c.id,c.name).target+=allocated;
      }
    }

    const eligibleNet = eligible.filter(c=>(groups.customer.get(c.id)?.net||0)>=0);
    const active = eligibleNet.filter(c=>(groups.customer.get(c.id)?.net||0)>0);
    const baseAverage = active.length ? active.map(c=>groups.customer.get(c.id).net).reduce(sum,0)/active.length : 0;
    const segmentPeers = makeMap();
    for(const c of active){
      const value=groups.customer.get(c.id).net,b=segmentPeers.get(c.segment)||[0,0];b[0]+=value;b[1]++;segmentPeers.set(c.segment,b);
    }
    const opportunities=[],followUp=[];
    for(const c of eligible){
      const g=groups.customer.get(c.id)||baseGroup(c.id,c.name), net=g.net, previous=g.previous||0;
      const rep=reps.get(c.repId), common={id:c.id,label:c.name,area:c.area,governorate:c.governorate,segment:c.segment,
        rep:rep?.name||'',previous:window.older?asMoney(previous):null,net:asMoney(net),lastSale:lastSeen.get(c.id)||null};
      if(net===0){
        const peers=segmentPeers.get(c.segment), peerAvg=peers ? peers[0]/peers[1] : baseAverage;
        const potential=previous>0 ? previous : Math.max(0,Math.round(peerAvg*0.55));
        opportunities.push({...common,potential:asMoney(potential),reason:previous>0?'No sales in period · previously active':'No sales in period · assigned account'});
      }
      if(window.older&&previous>0&&net<0.85*previous){
        followUp.push({...common,potential:asMoney(previous-net),reason:net===0?'Win back · no sales in period':net<0?'Review returns · negative net sales':'Recover · below prior period'});
      }
    }
    const priority=(a,b)=>b.potential-a.potential||ordinal(a.label,b.label);
    opportunities.sort(priority);followUp.sort(priority);

    const outputGroups=Object.fromEntries(GROUPS.map(k=>[k,[...groups[k].values()].sort(groupDesc)
      .filter(x=>x.count||x.previous||x.target||x.targetUnits)
      .map(x=>serializeGroup(x,window.older))]));
    const facetValues=Object.fromEntries(DIMENSIONS.map(k=>{
      const evidence=productEvidence[k],restrict=strictFacets&&geographicSelection&&evidence?.size;
      return [k,[...facets[k].values()].filter(o=>!restrict||evidence.has(o.value)).sort((a,b)=>ordinal(a.label,b.label))];
    }));
    function metricRecord(){
      return {net:asMoney(summary.net),previous:window.older?asMoney(summary.previous):null,target:asMoney(summary.target),
        achievement:ratio(summary.net,summary.target),growth:window.older?netGrowth(summary.net,summary.previous):null,
        active:active.length,eligible:eligibleNet.length,coverage:ratio(active.length,eligibleNet.length),
        units:summary.units,targetUnits:summary.targetUnits,unitAchievement:ratio(summary.units,summary.targetUnits),bonus:summary.bonus,bonusRate:ratio(summary.bonus,summary.units),transactions:summary.count};
    }
    function movementStats(month=0){
      const g=month===0?summary:movementTotals[month];
      return g?{count:g.count,net:asMoney(g.net),units:g.units,bonus:g.bonus}:{count:0,net:0,units:0,bonus:0};
    }
    function* movementRows(month=0,offset=0,limit=Infinity){
      const list=month===0?monthOptions.slice().reverse():monthOptions.includes(month)?[month]:[];
      let remaining=limit;
      for(const m of list){
        const rows=movementIndex[m];
        if(offset>=rows.length){offset-=rows.length;continue}
        if(!sortedMonths.has(m)){rows.sort(movementOrder);sortedMonths.add(m);}
        for(let i=offset;i<rows.length&&remaining>0;i++,remaining--){
          const r=rows[i];yield shortRow(r,buyers.get(r.customerId),items.get(r.productId));
        }
        if(remaining<=0)return;
        offset=0;
      }
    }
    const kpis=metricRecord(), trend=trends.map(x=>serializeGroup(x,window.older));
    const configuredCustomer=criteria[DM.customer] ? buyers.get(criteria[DM.customer]) : null;
    const customer=configuredCustomer&&(eligible.some(c=>c.id===configuredCustomer.id)||(configuredCustomer.active===false&&configuredCustomer.archivedAt&&groups.customer.has(configuredCustomer.id)))?configuredCustomer:null;
    const profile=customer ? {...customer,label:customer.name,rep:reps.get(customer.repId)?.name||'',
      lastSale:lastSeen.get(customer.id)||null,kpis,trend,products:outputGroups.item} : null;
    cachedKey=key;
    cachedResult={kpis,trend,groups:outputGroups,opportunities,followUp,facets:facetValues,movementRows,movementStats,movementMonths:monthOptions,profile,periodLabel:window.label,
      periodStart:window.start,periodEnd:window.end,previousStart:window.previousStart,previousEnd:window.previousEnd,
      year:window.year,month:window.month,period:window.period,asOf:data.asOf};
    return cachedResult;
  }
  return {query};
}
