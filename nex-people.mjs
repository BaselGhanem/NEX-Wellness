import {esc,today,jod,options,readLocal,writeLocal,fils,monthOK,dayOK,field,submit,panel,heading,table} from './nex-field.mjs?v=1';
const LEAVES='nex-wellness.leaves.v1', PAYROLL='nex-wellness.payroll.v1';
const types=['Annual','Sick','Unpaid','Other'];
const str=(v,n)=>String(v??'').trim().slice(0,n);
const pct=v=>/^\d{1,3}(\.\d{1,2})?$/.test(String(v))&&Number(v)<=100?Math.round(Number(v)*100):null;
const person=c=>c.profiles?.find(p=>p.id===c.role);
const employeeRows=(c)=>c.profiles?.map(p=>({id:p.id,name:p.person+' · '+p.label}))||[];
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
export function payrollSnapshot(x,c){
 if(c.role!=='country'||!c.profiles?.some(p=>p.id===x.employee)||!monthOK(x.month))throw Error('Choose a valid month and employee as GM.');
 const base=fils(x.base),benefits=fils(x.benefits||'0'),other=fils(x.other||'0'),insured=fils(x.insured),emp=pct(x.empRate),company=pct(x.companyRate);
 const method=x.method,commissionFixed=fils(x.fixed),eligible=fils(x.eligible),rate=pct(x.commissionRate);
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
export function payrollScope(rows,c,month){return rows.filter(x=>x.month===month&&(c.role==='country'||x.employee===c.role&&x.status==='final'));}
const money=(label,name,optional=false)=>field(label,`<input type="number" min="0" max="9999999" step="0.001" inputmode="decimal" name="${name}" ${optional?'':'required'} ${optional?'placeholder="0"':''}>`);
const percent=(label,name)=>field(label,`<input type="number" min="0" max="100" step="0.01" inputmode="decimal" name="${name}" required>`);
export function mountPeople(root,{context}){
 let month=today().slice(0,7),tab='leave',flash='',details='',who='';
 const label=(c,id)=>c.profiles?.find(p=>p.id===id)?.person||id;
 function draw(){
  const c=context(),gm=c.role==='country', q=readLocal(LEAVES),r=readLocal(PAYROLL),visibleLeave=q.filter(x=>gm||x.employee===c.role).slice().reverse(), visiblePay=payrollScope(r,c,month);
  const leaveForm=panel('Request leave',`<form data-people-form="leave"><div class="nf-grid">
   ${field('Type',`<select required name="type">${options(types.map(x=>({id:x,name:x})),'Choose leave type')}</select>`)}
   ${field('From',`<input type="date" required name="from" value="${today()}">`)}
   ${field('To',`<input type="date" required name="to" value="${today()}">`)}
   ${field('Note (optional)','<input name="reason" maxlength="240" dir="auto">')}
   </div>${submit('Submit leave request')}</form>`);
  const notes=panel(gm?'Leave register':'My leave requests',visibleLeave.length?`<div class="nf-list">${visibleLeave.map(x=>`<article class="nf-entry"><strong>${esc(label(c,x.employee))} · ${esc(x.type)} · ${esc(x.status)}</strong><small>${esc(x.from)} to ${esc(x.to)} · ${x.days} calendar days</small>${x.reason?`<small>${esc(x.reason)}</small>`:''}${x.note?`<small>Decision: ${esc(x.note)}</small>`:''}
   ${gm&&x.status==='pending'?`<form data-people-form="decide"><input type="hidden" name="id" value="${esc(x.id)}">${field('Decision note','<input name="note" maxlength="240" placeholder="Required for rejection">')}<div class="nf-tabs"><button class="button primary" type="submit" value="approved">Approve</button><button type="submit" class="button ghost" value="rejected">Reject</button></div></form>`:''}</article>`).join('')}</div>`:'<p>No leave requests yet.</p>');
  const payrollForm=gm?panel('Prepare monthly payroll',`<form data-people-form="payroll"><div class="nf-grid">
   ${field('Employee',`<select required name="employee">${options(employeeRows(c),'Select employee',who)}</select>`)}
   ${field('Payroll month',`<input type="month" name="month" required value="${month}">`)}
   ${money('Base pay · JOD','base')}${money('Allowances · JOD','benefits',true)}${money('Other deductions · JOD','other',true)}
   ${field('Commission method','<select name="method"><option value="fixed">Approved fixed amount</option><option value="percentage">Approved % of eligible sales</option></select>')}
   <div data-commission="fixed">${money('Commission amount · JOD','fixed')}</div>
   <div data-commission="percentage" hidden>${money('Eligible sales · JOD','eligible')}${percent('Commission rate %','commissionRate')}</div>
   ${money('Insured wage · JOD','insured')}${percent('Employee social security %','empRate')}${percent('Employer social security %','companyRate')}
   </div><p class="nf-muted">Use approved company inputs. No tax, statutory rate or commission rate is assumed.</p>${submit('Calculate and save draft')}</form>`):'';
  const payrollList=panel(gm?'Monthly payroll register':'My finalized payslips',field('Month',`<input data-people-month type="month" value="${month}">`)+
   table(['Employee','Status','Base','Commission','Employee SSC','Employer SSC','Net pay','Employer cost'],visiblePay.map(x=>[label(c,x.employee),x.status,jod(x.base),jod(x.commission),jod(x.employeeSSC),jod(x.employerSSC),jod(x.net),jod(x.employerCost)]))+
   visiblePay.map(x=>`<details class="nx-crm-section" ${details===x.employee?'open':''}><summary>${esc(label(c,x.employee))} · calculation</summary>${table(['Component','Recorded value'],[['Allowances',jod(x.benefits)],['Gross pay',jod(x.gross)],['Other deductions',jod(x.other)],['Insured wage',jod(x.insured)],['Employee SSC rate',(x.employeeRate/100)+'%'],['Employer SSC rate',(x.employerRate/100)+'%'],['Commission method',x.method],...(x.method==='percentage'?[['Eligible sales',jod(x.eligible)],['Commission rate',(x.commissionRate/100)+'%']]:[])])}
   ${gm&&x.status==='draft'?`<form data-people-form="final"><input type="hidden" name="employee" value="${esc(x.employee)}"><input type="hidden" name="month" value="${month}">${submit('Finalize payslip')}</form>`:''}</details>`).join(''));
  root.innerHTML=`<div class="nf">${heading('People and payroll','Browser-only workspace. Use fictional employee and payroll details; it is not a secure payroll system.')}<p class="nf-feedback" role="status">${esc(flash)}</p><nav class="nf-tabs" aria-label="People sections"><button type="button" data-people-tab="leave" class="button ghost" aria-pressed="${tab==='leave'}">Leave</button><button type="button" data-people-tab="payroll" class="button ghost" aria-pressed="${tab==='payroll'}">Payroll and SSC</button></nav>${tab==='leave'?leaveForm+notes:payrollForm+payrollList}</div>`;
  if(tab==='payroll'&&gm)syncCommission(root.querySelector('[data-people-form="payroll"]'));
 }
 function syncCommission(form){if(!form)return;const method=form.elements.method.value;
  for(const group of form.querySelectorAll('[data-commission]')){group.hidden=group.dataset.commission!==method;group.querySelectorAll('input').forEach(x=>x.disabled=group.hidden);}
 }
 root.onclick=e=>{const b=e.target.closest('[data-people-tab]');if(!b)return;tab=b.dataset.peopleTab;flash='';draw();};
 root.onchange=e=>{if(e.target.name==='method')syncCommission(e.target.form);if(e.target.hasAttribute('data-people-month')&&monthOK(e.target.value)){month=e.target.value;draw();}};
 root.onsubmit=e=>{const mode=e.target.dataset.peopleForm;if(!mode)return;e.preventDefault();const x=Object.fromEntries(new FormData(e.target)),c=context();try{
  if(mode==='leave'){writeLocal(LEAVES,createLeave(readLocal(LEAVES),x,c));flash='Leave request submitted.';}
  if(mode==='decide'){writeLocal(LEAVES,decideLeave(readLocal(LEAVES),{...x,decision:e.submitter?.value},c));flash='Leave decision saved.';}
  if(mode==='payroll'){writeLocal(PAYROLL,savePayroll(readLocal(PAYROLL),x,c));month=x.month;details=x.employee;who=x.employee;flash='Payroll draft saved.';}
  if(mode==='final'){writeLocal(PAYROLL,finalizePayroll(readLocal(PAYROLL),x,c));details=x.employee;flash='Payslip finalized.';}
  draw();
 }catch(err){const s=root.querySelector('.nf-feedback');s.textContent=err.message;s.setAttribute('role','alert');}};
 draw();
}
