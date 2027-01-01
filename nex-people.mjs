import {esc,today,jod,options,readLocal,writeLocal,cloudLive,loadForPage,loadShared,putShared,fils,monthOK,dayOK,field,submit,panel,heading,table} from './nex-field.mjs?v=2027010203';
const LEAVES='nex-wellness.leaves.v1', PAYROLL='nex-wellness.payroll.v1', BAL='nex-wellness.leave-balances.v1';
const types=['Annual','Sick','Unpaid','Other'];
const str=(v,n)=>String(v??'').trim().slice(0,n);
const pct=v=>/^\d{1,3}(\.\d{1,2})?$/.test(String(v))&&Number(v)<=100?Math.round(Number(v)*100):null;
const person=c=>c.profiles?.find(p=>p.id===(c.employeeUid||c.role));
const employeeRows=(c)=>c.profiles?.filter(p=>p.active!==false).map(p=>({id:p.id,name:p.person+' · '+p.label}))||[];
const dayCount=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000)+1;
export function createLeave(rows,x,c,{id=()=>crypto.randomUUID(),date=today()}={}){
 const employee=person(c),from=x.from,to=x.to,type=x.type;
 if(!employee||!types.includes(type)||!dayOK(from)||!dayOK(to)||from>to||dayCount(from,to)>366)throw Error('Choose a leave type and valid dates (up to 366 days).');
 if(rows.some(y=>y.employee===employee.id&&y.status!=='rejected'&&y.from<=to&&y.to>=from))throw Error('This request overlaps an existing leave.');
 return [...rows,{id:id(),employee:employee.id,type,from,to,days:dayCount(from,to),reason:str(x.reason,240),status:'pending',requestedAt:date}];
}
export function decideLeave(rows,x,c,{date=today()}={}){
 const item=rows.find(y=>y.id===x.id),decision=x.decision,note=str(x.note,240);
 if(c.role!=='country'||!item||item.status!=='pending'||!['approved','rejected'].includes(decision))throw Error('This leave cannot be decided by this profile.');
 if(decision==='rejected'&&!note)throw Error('Add a reason for rejection.');
 return rows.map(r=>r.id===item.id?{...r,status:decision,note,decisionAt:date,decidedBy:c.role}:r);
}
export function eligibleCommissionSales(c,employee,month){
 const p=c.profiles?.find(p=>p.id===employee),rep=p?.repId||p?.rep;
 if(!rep||!monthOK(month))return null; // non-rep commissions need explicitly approved fixed input
 const seen=new Set();let n=0;
 for(const row of [...(c.salesRows||[]),...(c.postedRows||[])]){
  if(row.repId!==rep||!String(row.date||'').startsWith(month))continue;
  const k=row.id||null;if(k&&seen.has(k))continue;if(k)seen.add(k);
  n+=Math.round(Number(row.value||0)*1000);
 }
 return Math.max(0,n);
}
export function payrollSnapshot(x,c){
 if(c.role!=='country'||!c.profiles?.some(p=>p.id===x.employee)||!monthOK(x.month))throw Error('Choose a valid month and employee as GM.');
 const base=fils(x.base),benefits=fils(x.benefits||'0'),other=fils(x.other||'0'),insured=fils(x.insured),emp=pct(x.empRate),company=pct(x.companyRate);
 const method=x.method,commissionFixed=fils(x.fixed),eligible=c.employeeUid&&x.method==='percentage'?eligibleCommissionSales(c,x.employee,x.month):fils(x.eligible),rate=pct(x.commissionRate);
 if([base,benefits,other,insured,emp,company].some(v=>v===null))throw Error('Enter salary, insured pay and both contribution rates. Use 0 explicitly where applicable.');
 if(!['fixed','percentage'].includes(method)||method==='fixed'&&commissionFixed===null||method==='percentage'&&(rate===null||eligible===null))throw Error('Enter either an approved fixed commission, or eligible sales and an approved rate.');
 const commission=method==='fixed'?commissionFixed:Math.round(eligible*rate/10000);
 const gross=base+benefits+commission;
 const employeeSSC=Math.round(insured*emp/10000),employerSSC=Math.round(insured*company/10000);
 if(employeeSSC+other>gross)throw Error('Deductions cannot exceed gross pay.');
 return {employee:x.employee,month:x.month,base,benefits,other,insured,employeeRate:emp,employerRate:company,method,eligible:method==='percentage'?eligible:null,commissionRate:method==='percentage'?rate:null,commission,gross,employeeSSC,employerSSC,net:gross-employeeSSC-other,employerCost:gross+employerSSC};
}
export function savePayroll(rows,x,c,{date=today()}={}){
 const row=payrollSnapshot(x,c),key=r=>r.employee===row.employee&&r.month===row.month;
 if(rows.some(r=>key(r)&&r.status==='final'))throw Error('A finalized payroll record already exists for this person and month.');
 return [...rows.filter(r=>!key(r)),{...row,updatedAt:date,status:'draft'}];
}
export function finalizePayroll(rows,x,c){
 const r=rows.find(r=>r.employee===x.employee&&r.month===x.month);
 if(c.role!=='country'||!r||r.status!=='draft')throw Error('Only a saved payroll draft can be finalized by the GM.');
 return rows.map(z=>z===r?{...z,status:'final'}:z);
}
export function payrollScope(rows,c,month){return rows.filter(x=>x.month===month&&(c.role==='country'||x.employee===(c.employeeUid||c.role)&&x.status==='final'));}
export function leaveBalance(rows,employee,year,type){
 const approved=rows.filter(r=>r.employee===employee&&r.type===type&&r.status==='approved');
 const start=year+'-01-01',end=year+'-12-31';
 return approved.reduce((n,r)=>r.from<=end&&r.to>=start?n+dayCount(r.from>start?r.from:start,r.to<end?r.to:end):n,0);
}
export function makeLeaveBalance(x,c,rows){
 if(c.role!=='country'||!c.profiles?.some(p=>p.id===x.employee)||!/^20\d{2}$/.test(x.year)||!types.includes(x.type))throw Error('Choose a signed-in employee, valid year and leave category.');
 const days=Number(x.entitledDays);
 if(!Number.isInteger(days)||days<0||days>366||x.entitledDays==='')throw Error('Enter the approved calendar-day allowance; 0 is allowed.');
 if(days<leaveBalance(rows,x.employee,x.year,x.type))throw Error('Allowance cannot be less than already approved leave.');
 return {id:[x.employee,x.year,x.type].join('__'),employee:x.employee,employeeUid:x.employee,year:x.year,type:x.type,entitledDays:days,updatedAt:new Date().toISOString()};
}
// All GM approval/allowance changes for one employee share a Firestore
// transaction lock. Fresh server reads occur after the lock read; conflicting
// transactions retry the whole callback instead of relying on stale UI rows.
const lockId=employee=>employee+'__approvalLock';
const ensureEmployee=employee=>{if(typeof employee!=='string'||!employee||employee.includes('/')||employee.length>128)throw Error('Invalid employee identity.');};
const bumpLock=(tx,employee,old)=>tx.put('leaveBalances',lockId(employee),{employeeUid:employee,kind:'approvalLock',version:(old?.version||0)+1});
const affectedYears=l=>Array.from({length:Number(l.to.slice(0,4))-Number(l.from.slice(0,4))+1},(_,i)=>String(Number(l.from.slice(0,4))+i));
export async function decideLiveLeave(cloud,x,c,{date=today()}={}){
 if(c.role!=='country'||cloud.identity()?.role!=='country')throw Error('GM access required.');
 return cloud.transaction(async tx=>{
  const l=await tx.get('leaves',x.id);
  if(!l||l.status!=='pending'||l.employeeUid!==l.employee||!types.includes(l.type)||!dayOK(l.from)||!dayOK(l.to)||l.from>l.to||dayCount(l.from,l.to)>366)throw Error('This leave is invalid or has already been decided.');
  ensureEmployee(l.employee);
  const lock=await tx.get('leaveBalances',lockId(l.employee));
  const rows=await cloud.list('leaves',{ownerField:'employeeUid',ownerValue:l.employee});
  const fresh=rows.filter(r=>r.id!==l.id).concat(l);
  if(x.decision==='approved'){
   if(fresh.some(r=>r.id!==l.id&&r.status==='approved'&&r.from<=l.to&&r.to>=l.from))throw Error('This request overlaps already approved leave.');
   for(const year of affectedYears(l)){
    const b=await tx.get('leaveBalances',[l.employee,year,l.type].join('__'));
    if(!b&&l.type==='Annual')throw Error('Set the approved annual leave allowance first.');
    if(b){const used=leaveBalance(fresh.map(r=>r.id===l.id?{...l,status:'approved'}:r),l.employee,year,l.type);if(!Number.isInteger(b.entitledDays)||used>b.entitledDays)throw Error('Request exceeds the approved allowance.');}
   }
  }
  const updated=decideLeave(fresh,x,c,{date}).find(r=>r.id===l.id);
  bumpLock(tx,l.employee,lock);
  tx.put('leaves',l.id,updated);
  return updated;
 });
}
export async function saveLiveAllowance(cloud,x,c){
 if(c.role!=='country'||cloud.identity()?.role!=='country')throw Error('GM access required.');
 ensureEmployee(x.employee);
 return cloud.transaction(async tx=>{
  const lock=await tx.get('leaveBalances',lockId(x.employee));
  const rows=await cloud.list('leaves',{ownerField:'employeeUid',ownerValue:x.employee});
  const r=makeLeaveBalance(x,c,rows);
  bumpLock(tx,x.employee,lock);tx.put('leaveBalances',r.id,r);return r;
 });
}
const money=(label,name,optional=false)=>field(label,`<input type="number" min="0" max="9999999" step="0.001" inputmode="decimal" name="${name}" ${optional?'':'required'} ${optional?'placeholder="0"':''}>`);
const percent=(label,name)=>field(label,`<input type="number" min="0" max="100" step="0.01" inputmode="decimal" name="${name}" required>`);
function liveContext(c){if(!cloudLive())return c;const id=globalThis.NexCloud.identity(),employeeUid=id.employeeUid||id.uid;return {...c,employeeUid,profiles:(c.profiles||[]).filter(p=>p.employeeUid||p.uid||p.id===employeeUid).map(p=>({...p,id:p.employeeUid||p.uid||p.id,person:p.person||p.name||p.email})).concat((c.profiles||[]).some(p=>(p.employeeUid||p.uid||p.id)===employeeUid)?[]:[{id:employeeUid,person:id.person,label:id.role}])};}
export function mountPeople(root,{context:baseContext}){
 const context=()=>liveContext(baseContext());
 let month=today().slice(0,7),tab='leave',flash='',details='',who='';
 const label=(c,id)=>c.profiles?.find(p=>p.id===id)?.person||id;
 function draw(){
  const c=context(),gm=c.role==='country', q=readLocal(LEAVES),r=readLocal(PAYROLL),visibleLeave=q.filter(x=>gm||x.employee===(c.employeeUid||c.role)).slice().reverse(), visiblePay=payrollScope(r,c,month);
  const leaveForm=panel('Request leave',`<form data-people-form="leave"><div class="nf-grid">
   ${field('Type',`<select required name="type">${options(types.map(x=>({id:x,name:x})),'Choose leave type')}</select>`)}
   ${field('From',`<input type="date" required name="from" value="${today()}">`)}
   ${field('To',`<input type="date" required name="to" value="${today()}">`)}
   ${field('Note (optional)','<input name="reason" maxlength="240" dir="auto">')}
   </div>${submit('Submit leave request')}</form>`);
  const notes=panel(gm?'Leave register':'My leave requests',visibleLeave.length?`<div class="nf-list">${visibleLeave.map(x=>`<article class="nf-entry"><strong>${esc(label(c,x.employee))} · ${esc(x.type)} · ${esc(x.status)}</strong><small>${esc(x.from)} to ${esc(x.to)} · ${x.days} calendar days</small>${x.reason?`<small>${esc(x.reason)}</small>`:''}${x.note?`<small>Decision: ${esc(x.note)}</small>`:''}
   ${gm&&x.status==='pending'?`<form data-people-form="decide"><input type="hidden" name="id" value="${esc(x.id)}">${field('Decision note','<input name="note" maxlength="240" placeholder="Required for rejection">')}<div class="nf-tabs"><button class="button primary" type="submit" value="approved">Approve</button><button type="submit" class="button ghost" value="rejected">Reject</button></div></form>`:''}</article>`).join('')}</div>`:'<p>No leave requests yet.</p>');
  const balances=readLocal(BAL),year=month.slice(0,4),visibleBalances=balances.filter(b=>b.year===year&&(gm||b.employee===c.employeeUid));
  const balPanel=cloudLive()?panel('Approved leave allowances',field('Year (from reporting month)',`<input type="month" data-people-month value="${month}">`)+
   (gm?`<form data-people-form="balance"><div class="nf-grid">${field('Employee',`<select name="employee" required>${options(employeeRows(c),'Choose signed-in employee')}</select>`)}${field('Category',`<select name="type" required>${options(types.map(x=>({id:x,name:x})),'Choose type')}</select>`)}${field('Year',`<input name="year" value="${year}" required inputmode="numeric">`)}${field('Approved calendar days',`<input name="entitledDays" type="number" min="0" max="366" step="1" required>`)}</div>${submit('Save allowance')}</form>`:'')+
   table(['Employee','Category','Allowance','Used','Remaining'],visibleBalances.map(b=>{const used=leaveBalance(q,b.employee,year,b.type);return [label(c,b.employee),b.type,b.entitledDays,used,b.entitledDays-used];}))+'<p>Only entered and approved allowances apply. No statutory entitlement is assumed.</p>'):'';
  const payrollForm=gm?panel('Prepare monthly payroll',`<form data-people-form="payroll"><div class="nf-grid">
   ${field('Employee',`<select required name="employee">${options(employeeRows(c),'Select employee',who)}</select>`)}
   ${field('Payroll month',`<input type="month" name="month" required value="${month}">`)}
   ${money('Base pay · JOD','base')}${money('Allowances · JOD','benefits',true)}${money('Other deductions · JOD','other',true)}
   ${field('Commission method','<select name="method"><option value="fixed">Approved fixed amount</option><option value="percentage">Approved % of representative net sales</option></select>')}
   <div data-commission="fixed">${money('Commission amount · JOD','fixed')}</div>
   <div data-commission="percentage" hidden>${money('Eligible sales · JOD','eligible')}${percent('Commission rate %','commissionRate')}</div>
   ${money('Insured wage · JOD','insured')}${percent('Employee social security %','empRate')}${percent('Employer social security %','companyRate')}
   </div><p class="nf-muted">Use approved company inputs. In Live, percentage commission uses the selected representative’s recorded net sales for the month. Fixed amount is available for other staff. No tax, statutory rate or commission rate is assumed.</p>${submit('Calculate and save draft')}</form>`):'';
  const payrollList=panel(gm?'Monthly payroll register':'My finalized payslips',field('Month',`<input data-people-month type="month" value="${month}">`)+
   table(['Employee','Status','Base','Commission','Employee SSC','Employer SSC','Net pay','Employer cost'],visiblePay.map(x=>[label(c,x.employee),x.status,jod(x.base),jod(x.commission),jod(x.employeeSSC),jod(x.employerSSC),jod(x.net),jod(x.employerCost)]))+
   visiblePay.map(x=>`<details class="nx-crm-section" ${details===x.employee?'open':''}><summary>${esc(label(c,x.employee))} · calculation</summary>${table(['Component','Recorded value'],[['Allowances',jod(x.benefits)],['Gross pay',jod(x.gross)],['Other deductions',jod(x.other)],['Insured wage',jod(x.insured)],['Employee SSC rate',(x.employeeRate/100)+'%'],['Employer SSC rate',(x.employerRate/100)+'%'],['Commission method',x.method],...(x.method==='percentage'?[['Eligible sales',jod(x.eligible)],['Commission rate',(x.commissionRate/100)+'%']]:[])])}
   ${gm&&x.status==='draft'?`<form data-people-form="final"><input type="hidden" name="employee" value="${esc(x.employee)}"><input type="hidden" name="month" value="${month}">${submit('Finalize payslip')}</form>`:''}</details>`).join(''));
  root.innerHTML=`<div class="nf">${heading('People and payroll',cloudLive()?'Confidential shared payroll and leave register. Use approved company policy and rates.':'Browser-only workspace. Use fictional details.')}<p class="nf-feedback" role="status">${esc(flash)}</p><nav class="nf-tabs" aria-label="People sections"><button type="button" data-people-tab="leave" class="button ghost" aria-pressed="${tab==='leave'}">Leave</button><button type="button" data-people-tab="payroll" class="button ghost" aria-pressed="${tab==='payroll'}">Payroll and SSC</button></nav>${tab==='leave'?leaveForm+notes+balPanel:payrollForm+payrollList}</div>`;
  if(tab==='payroll'&&gm)syncCommission(root.querySelector('[data-people-form="payroll"]'));
 }
 function syncCommission(form){if(!form)return;const method=form.elements.method.value;
  const eligible=form.elements.eligible;if(cloudLive()&&eligible&&method==='percentage'){const amt=eligibleCommissionSales(context(),form.elements.employee.value,form.elements.month.value);eligible.readOnly=true;eligible.value=amt==null?'':(amt/1000).toFixed(3);}
  for(const group of form.querySelectorAll('[data-commission]')){group.hidden=group.dataset.commission!==method;group.querySelectorAll('input').forEach(x=>x.disabled=group.hidden);}
 }
 root.onclick=e=>{const b=e.target.closest('[data-people-tab]');if(!b)return;tab=b.dataset.peopleTab;flash='';draw();};
 root.onchange=e=>{if(e.target.form?.matches('[data-people-form=payroll]')&&['method','employee','month'].includes(e.target.name))syncCommission(e.target.form);if(e.target.hasAttribute('data-people-month')&&monthOK(e.target.value)){month=e.target.value;draw();}};
 root.onsubmit=async e=>{const mode=e.target.dataset.peopleForm;if(!mode)return;e.preventDefault();const x=Object.fromEntries(new FormData(e.target)),c=context(),btn=e.submitter;if(btn?.disabled)return;if(btn)btn.disabled=true;const persist=async(key,rows,row)=>{if(cloudLive())await putShared(key,{...row,employeeUid:row.employee});else writeLocal(key,rows)};try{
  if(mode==='leave'){const rows=createLeave(readLocal(LEAVES),x,c);await persist(LEAVES,rows,rows.at(-1));flash='Leave request submitted.';}
  if(mode==='balance'){if(cloudLive()){await saveLiveAllowance(globalThis.NexCloud,x,c);await Promise.all([loadShared(LEAVES),loadShared(BAL)]);}else{const r=makeLeaveBalance(x,c,readLocal(LEAVES));writeLocal(BAL,[...readLocal(BAL).filter(y=>y.id!==r.id),r]);}flash='Approved allowance saved.';}
  if(mode==='decide'){const decision=e.submitter?.value;if(cloudLive()){await decideLiveLeave(globalThis.NexCloud,{...x,decision},c);await Promise.all([loadShared(LEAVES),loadShared(BAL)]);}else{const rows=decideLeave(readLocal(LEAVES),{...x,decision},c);await persist(LEAVES,rows,rows.find(r=>r.id===x.id));}flash='Leave decision saved.';}
  if(mode==='payroll'){const rows=savePayroll(readLocal(PAYROLL),x,c);await persist(PAYROLL,rows,{...rows.at(-1),id:x.employee+'__'+x.month});month=x.month;details=x.employee;who=x.employee;flash='Payroll draft saved.';}
  if(mode==='final'){const rows=finalizePayroll(readLocal(PAYROLL),x,c);await persist(PAYROLL,rows,{...rows.find(r=>r.employee===x.employee&&r.month===x.month),id:x.employee+'__'+x.month});details=x.employee;flash='Payslip finalized.';}
  draw();
 }catch(err){const s=root.querySelector('.nf-feedback');s.textContent=err.message;s.setAttribute('role','alert');}finally{if(btn)btn.disabled=false;}};
 loadForPage(root,[LEAVES,PAYROLL,BAL],draw);
}
