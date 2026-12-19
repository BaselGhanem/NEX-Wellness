const version='2026-12-19-foundation-to-people';
const key='nex-wellness.release-notes';
const copy={
 en:{label:'RELEASE NOTES',title:'What’s new',subtitle:'Four improvements to how the NEX team works, from the first visit to the monthly close.',open:'What’s new',language:'العربية',close:'Close',done:'Got it',footer:'For the presentation: records stay in this browser. Use fictional details in People and Payroll.',
 items:[
 ['Client directory & pricing','Add pharmacies, doctors, warehouses and health centers. New entities are assigned to their representative immediately and can be reassigned by management. Orders alone require approval. One price per product; saved orders keep their price. The GM can manage demo profiles.'],
 ['Field visits & coverage','Plan monthly visits by territory and frequency. Record joint visits with the supervisor or GM. A pharmacy visit shows all-time quantity sold and the last sale per item; enter actual consumption separately. Add an optional sample and see your monthly gift costs.'],
 ['Channels, forecasts & targets','Supervisors enter Instagram and website orders manually; the GM approves them. Reps enter a monthly forecast per pharmacy and item. Sales value and visit count have separate targets.'],
 ['People & payroll','Request and review leave. The GM prepares salaries and commissions and enters social security contribution rates. Employees see their own finalized sample payslip.']
 ]},
 ar:{label:'تحديثات النظام',title:'شو الجديد في NEX؟',subtitle:'اربع تحديثات من تعريف الجهة والزيارة لغاية المبيعات وكشف الشهر.',open:'شو الجديد',language:'English',close:'اغلاق',done:'تمام',footer:'نسخة العرض تحفظ البيانات داخل نفس المتصفح. استخدم بيانات وهمية في الموارد البشرية والرواتب.',
 items:[
 ['الجهات والتسعير','اضافة صيدلية او طبيب او مستودع او مركز صحي. الجهة بتنربط بالمندوب فورا، والادارة بتقدر تعيد تعيينها. الموافقات للطلبيات فقط. لكل منتج تسعيرة وحدة والطلبيات المحفوظة بتحتفظ بسعرها. المدير العام بيدير ملفات العرض.'],
 ['الزيارات والتغطية','خطة زيارات شهرية حسب المنطقة والتكرار. زيارة مشتركة مع المشرف او المدير العام. لكل صنف بالصيدلية بتشوف اجمالي المبيعات وتاريخ آخر بيعة، وبتسجل السحب الفعلي منفصل. العينة اختيارية، وكشف الهدايا الشهري بيبين تكلفتها على الشركة.'],
 ['قنوات البيع والتوقعات والاهداف','المشرف بدخل طلبات انستغرام والموقع يدويا والمدير العام بعتمدها. المندوب بدخل توقع شهري لكل صنف وصيدلية. هدف المبيعات بالقيمة منفصل عن هدف الزيارات بالعدد.'],
 ['الموارد البشرية والرواتب','طلبات الاجازة ومراجعتها، وحساب الرواتب والعمولات والضمان حسب المدخلات المعتمدة. كل موظف بيشوف كشفه التجريبي بعد اعتماده.']
 ]}
};
export function welcomeState(storage){
 const memory=new Set();
 const id=profile=>version+':'+profile;
 return {
  seen(profile){if(!profile)return true;const k=id(profile);try{return memory.has(k)||storage.getItem(key+':'+k)==='1'}catch{return memory.has(k)}},
  acknowledge(profile){if(!profile)return;const k=id(profile);memory.add(k);try{storage.setItem(key+':'+k,'1')}catch{}}
 };
}
const motif=[
 '<path d="M4 7h3l2-3h6l2 3h3v13H4zM9 12h6m-3-3v6"/>',
 '<path d="M20 11c0 4.8-8 10-8 10S4 15.8 4 11a8 8 0 1 1 16 0Z"/><circle cx="12" cy="11" r="2.3"/>',
 '<path d="M4 19V5m0 14h16M8 15l4-5 3 2 5-6m-4 0h4v4"/>',
 '<path d="M8 10a4 4 0 1 1 8 0 4 4 0 0 1-8 0zm-3 11a7 7 0 0 1 14 0"/>'
];
const svg=(path)=>`<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
export function mountReleaseNotes({dialog,trigger,storage,getProfile}){
 const status=welcomeState(storage), body=dialog.querySelector('[data-release-body]');
 let language='en',active='',prior=null;
 function draw(){
  const t=copy[language];
  dialog.dir=language==='ar'?'rtl':'ltr';dialog.lang=language;
  trigger.setAttribute('aria-label',t.open);trigger.title=t.open;
  body.innerHTML=`<header class="nr-hero"><div class="nr-heading"><span class="nr-label"><i></i> ${t.label}</span><div class="nr-controls"><button type="button" data-release-language>${t.language}</button><button type="button" class="nr-x" data-release-close aria-label="${t.close}">${svg('<path d="m6 6 12 12M18 6 6 18"/>')}</button></div></div><h2 id="nr-title" tabindex="-1">${t.title}</h2><p>${t.subtitle}</p></header><ol class="nr-grid">${t.items.map(([title,desc],i)=>`<li class="nr-card"><div class="nr-card-top"><span>${svg(motif[i])}</span><small>0${i+1}</small></div><h3>${title}</h3><p>${desc}</p></li>`).join('')}</ol><footer class="nr-foot"><p>${t.footer}</p><button type="button" class="nr-done" data-release-close>${t.done}</button></footer>`;
 }
 function open({automatic=false}={}){
  const p=getProfile();
  if(!p||dialog.open||(automatic&&status.seen(p)))return false;
  active=p;prior=document.activeElement;draw();dialog.showModal();dialog.scrollTop=0;dialog.querySelector('#nr-title').focus({preventScroll:true});return true;
 }
 dialog.addEventListener('click',e=>{
  if(e.target.closest?.('[data-release-close]'))dialog.close();
  if(e.target.closest?.('[data-release-language]')){language=language==='en'?'ar':'en';draw();dialog.querySelector('[data-release-language]').focus({preventScroll:true});}
 });
 dialog.addEventListener('close',()=>{status.acknowledge(active);active='';if(prior?.isConnected&&prior!==document.body&&!prior.closest('[hidden], [inert]'))prior.focus({preventScroll:true});else trigger.focus({preventScroll:true});});
 trigger.addEventListener('click',()=>open());
 draw();
 return {open};
}
