import {facetRows,facetOptions} from './nex-filters.mjs?v=2027010209';
// Operational receivables, settlement classification and small private evidence files.
// No payment inference: cash/cheque terms or a delivery are not proof of collection.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>'JOD '+(Number(n||0)/1000).toFixed(3);
const fail=m=>{throw Error(m)};
const text=(x,n)=>String(x??'').trim().slice(0,n);
const day=x=>/^\d{4}-\d\d-\d\d$/.test(x||'')&&Number.isFinite(Date.parse(x))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
export const financeDay=at=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Amman',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(at));
export const settlementLabels=Object.freeze({unclassified:'Unclassified',cod:'Direct Payment',credit:'Credit · receivables',direct:'Direct Payment'});
export const settlementKind=a=>Object.hasOwn(settlementLabels,a?.settlementType)?a.settlementType:'unclassified';
export const accountBalance=a=>Number(a.receivableFils||0)-Number(a.returnedFils||0)-Number(a.paidFils||0)+Number(a.refundFils||0);
export function classifyInvoice(account,cmd,at,uid){
 const kind=cmd.settlementType,dueDate=text(cmd.dueDate,10),reference=text(cmd.settlementReference,120);
 if(!Object.hasOwn(settlementLabels,kind))fail('Choose the actual settlement category.');
 if(dueDate&&!day(dueDate))fail('Enter a valid due date.');
 if(kind==='unclassified'&&(dueDate||reference))fail('Classify the invoice before recording settlement terms.');
 if(kind===settlementKind(account)&&dueDate===(account.dueDate||'')&&reference===(account.settlementReference||''))fail('The settlement details have not changed.');
 return {...account,settlementType:kind,dueDate,settlementReference:reference,classifiedAt:at,classifiedBy:uid};
}
export function collectionStatus(account,today=financeDay(new Date())){
 const bal=accountBalance(account);
 if(bal<0)return 'Customer credit';
 if(bal===0)return 'Settled';
 if(account.dueDate&&account.dueDate<today)return 'Overdue';
 if(account.chequePendingFils>0)return 'Cheque pending';
 return 'Outstanding';
}
export function settlementMetrics(accounts){
 const metrics=Object.fromEntries(Object.keys(settlementLabels).map(k=>[k,{billed:0,outstanding:0,credit:0,collected:0,count:0,pending:0}]));
 for(const a of accounts){const m=metrics[settlementKind(a)],b=accountBalance(a);m.billed+=Number(a.receivableFils||0)-Number(a.returnedFils||0);m.outstanding+=Math.max(0,b);m.credit+=Math.max(0,-b);m.collected+=Number(a.paidFils||0)-Number(a.refundFils||0);m.pending+=Number(a.chequePendingFils||0);m.count++}
 return metrics;
}
export const evidenceMaxBytes=600*1024;
export const evidenceKinds=new Set(['invoice','voucher']);
export const voucherMovements=new Set(['collect','clear-cheque','bounce-cheque','refund']);
const types=new Set(['application/pdf','image/jpeg','image/png']);
const mimeFor=b=>b[0]===37&&b[1]===80&&b[2]===68&&b[3]===70&&b[4]===45?'application/pdf':b[0]===255&&b[1]===216&&b[2]===255?'image/jpeg':b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10?'image/png':'';
const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
const b64=bytes=>{let str='';for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(str)};
const decode=s=>Uint8Array.from(atob(s),n=>n.charCodeAt(0));
export function safeEvidenceName(name){
 return String(name??'document').replace(/[\x00-\x1f\x7f<>:"/\\|?*]/g,'_').trim().slice(0,140)||'document';
}
export async function encodeEvidence(file){
 if(!file||!Number.isSafeInteger(file.size)||file.size<8||file.size>evidenceMaxBytes)fail('Choose a PDF, JPEG or PNG file up to 600 KB.');
 const bytes=new Uint8Array(await file.arrayBuffer()),mime=mimeFor(bytes);
 if(bytes.length!==file.size||!types.has(mime))fail('Only genuine PDF, JPEG or PNG files are accepted.');
 const extension={'application/pdf':'.pdf','image/jpeg':'.jpg','image/png':'.png'}[mime];
 const name=safeEvidenceName(file.name).replace(/\.[^.]+$/,'').slice(0,130)+extension;
 return {name,mime,byteSize:bytes.length,payload:b64(bytes),sha256:await hash(bytes)};
}
export async function verifyEvidence(file,meta){
 if(!meta||!file||!types.has(meta.mime)||!Number.isSafeInteger(meta.byteSize)||meta.byteSize<8||meta.byteSize>evidenceMaxBytes||typeof file.payload!=='string'||file.payload.length>819200)fail('Invalid saved evidence.');
 let bytes;try{bytes=decode(file.payload)}catch{fail('Damaged document encoding.')}
 if(bytes.length!==meta.byteSize||mimeFor(bytes)!==meta.mime||await hash(bytes)!==meta.sha256)fail('Document integrity check failed; download stopped.');
 return bytes;
}
export async function evidenceId(orderId,kind,movementId,sha256){
 return 'doc_'+await hash(new TextEncoder().encode(JSON.stringify([orderId,kind,movementId,sha256])));
}
export function evidenceRecords({orderId,kind,movementId='',file},at,uid,id){
 if(!evidenceKinds.has(kind)||typeof orderId!=='string'||!orderId||orderId.includes('/')||
   (kind==='invoice'&&movementId)||(kind==='voucher'&&(!movementId||movementId.includes('/')))||!file||typeof file.payload!=='string'||!/^[a-f0-9]{64}$/.test(file.sha256||''))fail('Choose the invoice or recorded collection movement.');
 return {meta:{id,orderId,kind,movementId,name:safeEvidenceName(file.name),mime:file.mime,byteSize:file.byteSize,sha256:file.sha256,encodedSize:file.payload.length,createdAt:at,actorUid:uid},file:{id,payload:file.payload}};
}
const field=(title,control)=>'<label class="nw-field"><span>'+esc(title)+'</span>'+control+'</label>';
const opt=(value,title)=>'<option value="'+esc(value)+'">'+esc(title)+'</option>';
const input=(name,type='text',extra='')=>'<input name="'+name+'" type="'+type+'" '+extra+'>';
const form=(kind,title,body,caption='')=>'<section class="nw-paper"><h2>'+esc(title)+'</h2>'+(caption?'<p>'+esc(caption)+'</p>':'')+'<form data-live-op="'+kind+'" class="nf-grid">'+body+'<button class="button primary" type="submit">Save</button></form></section>';
const table=(heads,items,empty)=>'<div class="nw-line-scroll"><table><thead><tr>'+heads.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+(items.length?items.join(''):'<tr><td colspan="'+heads.length+'">'+esc(empty)+'</td></tr>')+'</tbody></table></div>';
const row=fields=>'<tr>'+fields.map(v=>'<td>'+v+'</td>').join('')+'</tr>';
const localDate=v=>String(v||'').slice(0,10);
export function financeContext(account,rows,data){
 const order=rows.orders.find(o=>o.id===account.orderId);
 const customer=order?.source?order.recipient:(data.customers||[]).find(c=>c.id===order?.customerId)?.name;
 return {customer:customer||order?.customerId||'Unlinked customer',invoiceDate:order?.postedDate||'',repId:order?.repId||'',source:order?.source||'Trade',payment:order?.payment||''};
}
export const financeFacets=(rows,data,today)=>({category:a=>settlementKind(a)==='cod'?'direct':settlementKind(a),rep:a=>financeContext(a,rows,data).repId,customer:a=>financeContext(a,rows,data).customer,status:a=>collectionStatus(a,today)});
export function invoiceFilter(accounts,rows,data,filter='all',search='',extra={},today=financeDay(new Date())){
 const q=search.toLowerCase().trim();
 return facetRows(accounts,financeFacets(rows,data,today),{...extra,category:filter==='all'?'':filter}).filter(a=>!q||[a.invoiceRef,a.orderId,financeContext(a,rows,data).customer,a.settlementReference].join(' ').toLowerCase().includes(q));
}
export function financePanel(rows,data,{filter='all',search='',extra={},today=financeDay(new Date()),mayEdit=true,allowEvidence=true}={}){
 const metrics=settlementMetrics(rows.accounts);for(const key of Object.keys(metrics.direct))metrics.direct[key]+=metrics.cod[key];delete metrics.cod;const filtered=invoiceFilter(rows.accounts,rows,data,filter,search,extra,today);
 const choices=facetOptions(rows.accounts,financeFacets(rows,data,today),{...extra,category:filter==='all'?'':filter},{category:a=>settlementLabels[settlementKind(a)],rep:a=>data.reps?.find(r=>r.id===financeContext(a,rows,data).repId)?.name||financeContext(a,rows,data).repId});
 const listFilter=(key,name)=>field(name,'<select data-finance-facet="'+esc(key)+'"><option value="">All</option>'+choices[key].map(a=>'<option value="'+esc(a.id)+'" '+(extra[key]===a.id?'selected':'')+'>'+esc(a.name)+'</option>').join('')+'</select>');
 const accountOptions=rows.accounts.map(a=>opt(a.orderId,a.invoiceRef+' · '+financeContext(a,rows,data).customer+' · '+money(accountBalance(a)))).join('');
 const docs=rows.documents||[],movementOptions=rows.finance.filter(x=>voucherMovements.has(x.kind)&&x.orderId).map(x=>'<option data-invoice-order="'+esc(x.orderId)+'" value="'+esc(x.id)+'">'+esc(localDate(x.effectiveDate||x.at)+' · '+x.kind+' · '+(x.reference||x.orderId)+' · '+money(x.amountFils))+'</option>').join('');
 const inputDate=field('Effective date',input('effectiveDate','date','required max="'+today+'" value="'+today+'"'));
 let body='<section class="nw-paper"><span class="eyebrow">FINANCE / COLLECTIONS</span><h2>Settlement and receivables</h2><p>Settlement classification is confirmed by an authorized finance editor. Cash or cheque on an order does not post a collection. Historic imported sales do not create balances or assumed receipts.</p></section>';
 body+='<section class="nw-metrics">'+Object.entries(metrics).map(([k,v])=>'<div><span>'+esc(settlementLabels[k])+' · outstanding</span><strong>'+money(v.outstanding)+'</strong><small>'+v.count+' invoices · collected '+money(v.collected)+'</small></div>').join('')+'</section>';
 if(mayEdit)body+=form('classify','Classify invoice settlement',field('Invoice','<select name="orderId" required><option value="">Choose invoice</option>'+accountOptions+'</select>')+field('Settlement category','<select name="settlementType">'+Object.entries(settlementLabels).filter(([k])=>k!=='cod').map(([k,v])=>opt(k,v)).join('')+'</select>')+field('Payment / courier due date',input('dueDate','date'))+field('Waybill / terms reference',input('settlementReference','text','maxlength="120"')),'Classification has no effect on invoice values, collections or stock.');
 if(mayEdit)body+=form('finance','Record collection / cheque / customer refund',field('Invoice','<select name="orderId" required><option value="">Choose invoice</option>'+accountOptions+'</select>')+field('Action','<select name="type">'+[['collect','Collection received'],['clear-cheque','Cheque cleared'],['bounce-cheque','Cheque bounced'],['refund','Customer refund']].map(([k,v])=>opt(k,v)).join('')+'</select>')+field('Method','<select name="method">'+[['cash','Cash'],['bank','Bank transfer'],['cheque','Cheque'],['courier','Courier remittance']].map(([k,v])=>opt(k,v)).join('')+'</select>')+field('Amount JOD',input('amount','number','required min=".001" step=".001"'))+inputDate+field('Payment voucher / transaction / cheque reference',input('reference','text','maxlength="120" required'))+field('Cheque due date',input('chequeDate','date'))+field('Note',input('note','text','maxlength="240"')),'Use actual received funds; courier balances remain outstanding until remittance is recorded. Upload proof in the private evidence register.');
 body+='<section class="nw-paper"><h2>Invoice balances</h2><div class="nf-grid">'+field('Settlement category','<select data-finance-filter><option value="all">All</option>'+choices.category.map(({id:k,name:v})=>'<option value="'+k+'" '+(k===filter?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select>')+listFilter('rep','Representative')+listFilter('customer','Customer')+listFilter('status','Collection status')+field('Find customer, invoice or waybill','<input type="search" data-finance-search value="'+esc(search)+'">')+'</div>'+table(['Customer / invoice','Invoice date / rep','Category','Due / reference','Net invoiced','Net collected','Pending cheques','Balance / credit','Status'],filtered.map(a=>{const c=financeContext(a,rows,data);return row([esc(c.customer)+'<br><b>'+esc(a.invoiceRef)+'</b>',esc(c.invoiceDate)+'<br>'+esc(c.repId),esc(settlementLabels[settlementKind(a)]),esc(a.dueDate||'Not set')+'<br>'+esc(a.settlementReference||''),money(a.receivableFils-a.returnedFils),money(a.paidFils-a.refundFils),money(a.chequePendingFils),money(accountBalance(a)),esc(collectionStatus(a,today))]);}),'No recorded invoice balances match this filter.')+'</section>';
 body+='<section class="nw-paper"><h2>Collection history</h2>'+table(['Effective date','Recorded date','Invoice','Action','Method','Amount','Voucher / reference','Note'],rows.finance.filter(r=>voucherMovements.has(r.kind)).sort((a,b)=>String(b.effectiveDate||b.at).localeCompare(String(a.effectiveDate||a.at))).map(r=>row([esc(r.effectiveDate||localDate(r.at)),esc(localDate(r.at)),esc(rows.accounts.find(a=>a.orderId===r.orderId)?.invoiceRef||r.orderId),esc(r.kind),esc(r.method||'—'),money(r.amountFils),esc(r.reference||'—'),esc(r.note||'')])),'No actual collection movements recorded.')+'</section>';
 if(mayEdit&&allowEvidence)body+=form('attach','Private invoice / payment voucher evidence',field('Document type','<select name="kind">'+opt('invoice','Issued invoice')+opt('voucher','Payment voucher / movement evidence')+'</select>')+field('Invoice','<select name="orderId" required><option value="">Choose invoice</option>'+accountOptions+'</select>')+field('Recorded movement (voucher only)','<select name="movementId" disabled><option value="">Not applicable</option>'+movementOptions+'</select>')+field('PDF or photo (up to 600 KB)',input('document','file','required accept="application/pdf,image/jpeg,image/png"')),'Stored privately with approved Finance access only. Downloaded on demand. File upload does not post a transaction.');
 body+='<section class="nw-paper"><h2>Private document register</h2>'+table(['Invoice','Document','Movement','Uploaded','File'],docs.slice().sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).map(d=>row([esc(rows.accounts.find(a=>a.orderId===d.orderId)?.invoiceRef||d.orderId),esc(d.kind),esc(rows.finance.find(r=>r.id===d.movementId)?.reference||d.movementId||'—'),esc(localDate(d.createdAt)),esc(d.name)+' ('+Math.ceil(d.byteSize/1024)+' KB) <button type="button" class="button ghost" data-finance-download="'+esc(d.id)+'">Download</button>'])),'No supporting documents saved.')+'</section>';
 return body;
}
