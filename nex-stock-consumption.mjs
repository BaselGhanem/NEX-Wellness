// Management-only, read-only reconciliation. Historical sales adoption never wrote inventory.
const isoDay=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v?v:'';
const ammanDay=v=>{
 if(!v||!Number.isFinite(Date.parse(v)))return '';
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Amman',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(v)).map(x=>[x.type,x.value]));
 return p.year+'-'+p.month+'-'+p.day;
};
const dayOf=r=>isoDay(r.effectiveDate)||ammanDay(r.at);
const integer=v=>typeof v==='number'&&Number.isSafeInteger(v);
const add=(s,k,v)=>s[k]+=v;
const validHistorical=r=>r.historical===true&&typeof r.sourceArchiveId==='string'&&r.sourceArchiveId.length>0&&['historical-trade','historical-online'].includes(r.source);
export function stockConsumption({products=[],sales=[],stocks=[],ledger=[],salesAvailable=true,asOf=ammanDay(new Date().toISOString())}={}){
 // Use archived evidence IDs to reject duplicates, and product/order refs to avoid ledger/live-sales overlap.
 const seenArchives=new Set(),duplicates=new Set();
 for(const r of sales){if(validHistorical(r)){if(seenArchives.has(r.sourceArchiveId))duplicates.add(r.sourceArchiveId);seenArchives.add(r.sourceArchiveId);}}
 return products.map(p=>{
  const movements=ledger.filter(r=>r.productId===p.id), opening=movements.filter(r=>r.kind==='opening'&&integer(r.units)&&r.units>0&&dayOf(r)&&dayOf(r)<=asOf);
  const dates=[...new Set(opening.map(dayOf))].sort(),start=dates[0]||'';
  const s={id:p.id,name:p.name,start,opening:opening.reduce((n,r)=>n+r.units,0),onHand:null,tradePaid:0,tradeBonus:0,onlinePaid:0,onlineBonus:0,delivered:0,gifts:0,samples:0,restocked:0,unverified:0,missingBonus:0,receipts:0,adjustments:0,expected:null,issues:[]};
  const stock=stocks.find(r=>r.productId===p.id);
  if(stock&&Array.isArray(stock.batches)&&stock.batches.every(b=>integer(b.qty)&&b.qty>=0))s.onHand=stock.batches.reduce((n,b)=>n+b.qty,0);
  if(!start){s.issues.push('Set an opening inventory date to measure consumption.');return s;}
  let ledgerTotal=0,invalidLedger=false,laterCount=false;
  const refs=new Set(movements.filter(r=>r.kind==='delivered'&&r.ref).map(r=>r.ref));
  for(const r of movements){
   const day=dayOf(r);
   if(!day||!integer(r.units)){invalidLedger=true;continue;}
   if(day>asOf){invalidLedger=true;continue;}
   if(!['opening','receipt','count','delivered','returned','gift','sample','approved','rejected','cancelled','pending','pending_supervisor','pending_manager','draft','submitted'].includes(r.kind)&&r.units!==0)invalidLedger=true;
   if((['opening','receipt'].includes(r.kind)&&r.units<=0)||(['delivered','gift','sample'].includes(r.kind)&&r.units>=0)||(r.kind==='returned'&&r.units<0))invalidLedger=true;
   ledgerTotal+=r.units;
   if(day<start)continue;
   if(r.kind==='count'){add(s,'adjustments',r.units);laterCount=true;}
   if(r.kind==='receipt'&&r.units>0)add(s,'receipts',r.units);
   if(r.kind==='delivered'&&r.units<0)add(s,'delivered',-r.units);
   if(r.kind==='gift'&&r.units<0)add(s,'gifts',-r.units);
   if(r.kind==='sample'&&r.units<0)add(s,'samples',-r.units);
   if(r.kind==='returned'&&r.units>0)add(s,'restocked',r.units);
  }
  for(const r of salesAvailable?sales:[]){
   if(r.productId!==p.id)continue;
   const day=isoDay(r.date);
   if(day&& (day<start||day>asOf))continue;
   // The actual inventory event, not sales invoice date, is the source of truth for live orders.
   if(r.orderRef&&refs.has(r.orderRef))continue;
   if(!validHistorical(r)||!day||duplicates.has(r.sourceArchiveId)||r.orderRef||!integer(r.units)||!integer(r.bonus)||r.units<0||r.bonus<0){
    s.unverified++;continue;
   }
   if(r.sourceBonusSpecified===false)s.missingBonus++;
   const k=r.source==='historical-trade'?'trade':'online';
   add(s,k+'Paid',r.units);add(s,k+'Bonus',r.bonus);
  }
  s.historical=s.tradePaid+s.tradeBonus+s.onlinePaid+s.onlineBonus;
  s.recorded=s.delivered+s.gifts+s.samples-s.restocked;
  s.total=s.historical+s.recorded;
  if(!salesAvailable){
   s.tradePaid=s.tradeBonus=s.onlinePaid=s.onlineBonus=s.historical=s.total=null;
   s.issues.push('Historical sales access is unavailable. Posted stock movements remain visible.');
  }
  if(dates.length>1)s.issues.push('Opening dates differ by lot; historical sales have no lot allocation.');
  if(laterCount)s.issues.push('A physical count on or after opening may already include historical usage.');
  if(s.onHand===null||ledgerTotal!==s.onHand||invalidLedger)s.issues.push('Recorded on-hand cannot be fully reconciled to the movement ledger.');
  if(s.unverified)s.issues.push(s.unverified+' sale line(s) lack verified stock evidence and are excluded.');
  // A non-confirmed historical return cannot increase available inventory. No clamp: negatives surface a real reconciliation exception.
  if(!s.issues.length)s.expected=s.onHand-s.historical;
  if(s.missingBonus)s.issues.push(s.missingBonus+' historical line(s) have no explicit bonus quantity; only recorded units are included.');
  return s;
 });
}
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=v=>v==null?'—':new Intl.NumberFormat('en-US',{maximumFractionDigits:0}).format(v);
const metric=(label,value,cls='')=>'<div class="nx-consumption-metric '+cls+'"><span>'+escape(label)+'</span><strong>'+fmt(value)+'</strong></div>';
const item=(label,value)=>'<div><dt>'+escape(label)+'</dt><dd>'+fmt(value)+'</dd></div>';
export function stockConsumptionPanel(data){
 const rows=stockConsumption(data);
 const cards=rows.map(r=>{
  const ready=!!r.start, hasGap=ready&&r.historical>0;
  const status=!ready?'Opening not set':r.expected===null?'Review required':r.expected<0?'Projected deficit':hasGap?'Historical usage pending reconciliation':'Reconciled to recorded movements';
  const progress=ready&&r.total!==null&&r.opening>0?Math.max(0,Math.min(100,100*r.total/(r.opening+r.receipts))):0;
  return '<article class="nx-consumption-card"><div class="nx-consumption-title"><div><span class="nx-consumption-sku">'+escape(r.id)+'</span><h3>'+escape(r.name)+'</h3></div><span class="nx-consumption-status '+((!ready||r.expected===null||hasGap)?'nx-consumption-review':'')+'">'+escape(status)+'</span></div>'+
   '<p class="nx-consumption-date">'+(ready?'From '+escape(r.start)+' through '+escape(data.asOf||ammanDay(new Date().toISOString())):'No verified opening movement recorded.')+'</p>'+
   '<div class="nx-consumption-metrics">'+metric('Opening balance',ready?r.opening:null)+metric('Net consumption · known',ready?r.total:null,'nx-consumption-focus')+metric('Recorded on hand',r.onHand)+metric('Projected on hand',r.expected,r.expected<0?'nx-consumption-deficit':'')+'</div>'+
   (ready?(r.total===null?'':'<div class="nx-consumption-track" role="progressbar" aria-label="Known consumption as percentage of opening plus receipts" aria-valuenow="'+Math.round(progress)+'" aria-valuemin="0" aria-valuemax="100"><i style="width:'+progress.toFixed(2)+'%"></i></div>')+'<details class="nx-consumption-detail"><summary>Consumption breakdown <span>Units</span></summary><dl>'+item('Historical trade · sold',r.tradePaid)+item('Historical trade · bonus',r.tradeBonus)+item('Historical online · sold',r.onlinePaid)+item('Historical online · bonus',r.onlineBonus)+item('Historical not stock-applied',r.historical)+item('Posted delivery · sold + bonus',r.delivered)+item('Issued gifts',r.gifts)+item('Issued samples',r.samples)+item('Confirmed restocked returns',r.restocked)+item('Net posted consumption',r.recorded)+item('Additional receipts',r.receipts)+item('Physical count adjustment',r.adjustments)+'</dl></details>':'')+
   (r.issues.length?'<ul class="nx-consumption-warnings">'+r.issues.map(x=>'<li>'+escape(x)+'</li>').join('')+'</ul>':'')+'</article>';
 }).join('');
 return '<section class="nw-paper nx-consumption-panel"><header><span class="nx-consumption-kicker">WAREHOUSE / RECONCILIATION</span><h2>Stock consumption</h2><p>From recorded opening dates · units, including recorded bonus quantities.</p></header><div class="nx-consumption-notice"><strong>Read-only estimate, not a stock adjustment.</strong> Historical invoiced trade and online units were imported without inventory movements. Posted deliveries, issued gifts/samples and confirmed restocked returns use the stock ledger only. Unverified historical gifts/samples, pending issues and non-restocked returns are not assumed. Review evidence and confirm a physical count before reconciling any difference.</div><div class="nx-consumption-grid">'+(cards||'<p>No products available.</p>')+'</div></section>';
}
