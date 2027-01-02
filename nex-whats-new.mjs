const version='2027-01-02-evolution';
const key='nex-wellness.release-notes';
const copy={
 en:{label:'NEX EVOLUTION · 02.01.27',title:'What’s new',subtitle:'A simpler commercial workspace, designed around your daily work.',open:'What’s new',language:'العربية',close:'Close',done:'Got it',footer:'Every screen follows your assigned access. Historical records are preserved.',
 items:[
 ['A cleaner workspace','Related screens now sit together. Pharmacy profiles are visible without typing; expand client cards to edit details. Authorized managers can correct client types.'],
 ['Field planning & reminders','Build a monthly plan by area and preferred visiting times. Follow planned and actual visits, and use notifications to manage today’s tasks and overdue follow-ups.'],
 ['Orders & pricing','Trade orders and Website / Instagram orders share a workspace. Online channels use public prices; authorized product editors can change them separately. Saved historical prices are preserved.'],
 ['Simple collections','Review credit customers, record actual receipts, see outstanding amounts and previous collection movements. Direct payments remain separate.']
 ]},
 ar:{label:'NEX EVOLUTION · 02.01.27',title:'شو الجديد في NEX؟',subtitle:'تجربة ابسط تناسب شغلك اليومي.',open:'شو الجديد',language:'English',close:'اغلاق',done:'تمام',footer:'كل شاشة حسب صلاحيات المستخدم، والسجلات السابقة محفوظة.',
 items:[
 ['مساحة عمل مرتبة','دمج الشاشات المتشابهة، عرض الصيدليات مباشرة، وبطاقات مختصرة قابلة للتوسيع. الادارة بتقدر تصحح نوع العميل حسب الصلاحيات.'],
 ['الخطة الميدانية والتذكيرات','بناء خطة شهرية حسب المناطق واوقات الزيارات المفضلة، متابعة المخطط والمنفذ، واشعارات المهام والمتابعات المستحقة.'],
 ['الطلبيات والاسعار','طلبات الصيدليات والموقع وانستغرام بمكان واحد. سعر البيع للجمهور منفصل وقابل للتعديل حسب الصلاحيات؛ اسعار الطلبيات السابقة محفوظة.'],
 ['تحصيل ابسط','متابعة ذمم العملاء وتسجيل التحصيل الفعلي وعرض المتبقي وسجل التحصيلات، مع فصل الدفع المباشر.']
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
