// Render-only counter transition. Analytics, filters and exports never read these values.
const parse=text=>{
 const m=/^(JOD\s+)?([+-]?(?:\d{1,3}(?:(?:,|\s)\d{3})+|\d+)(?:\.\d+)?)(%)?$/.exec(text.trim());
 if(!m)return null;
 return {value:Number(m[2].replace(/[,\s]/g,'')),prefix:m[1]||'',suffix:m[3]||'',digits:(m[2].split('.')[1]||'').length};
};
export function createKpiRoller(root){
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 let context, criteria, pending=0;
 const values=()=>Array.from(root.querySelectorAll('[data-kpi-key]'));
 return {
  before(nextContext,nextCriteria){
   if(pending){cancelAnimationFrame(pending);pending=0;}
   const shouldRoll=!motion.matches&&context===nextContext&&criteria!==nextCriteria;
   context=nextContext;criteria=nextCriteria;
   return shouldRoll?new Map(values().map(el=>[el.dataset.kpiKey,el.querySelector('[data-rolling-value]')?.textContent??el.textContent])):null;
  },
  after(previous){
   if(!previous||motion.matches)return;
   const running=[];
   for(const el of values()){
    const exact=el.textContent,b=parse(exact),a=parse(previous.get(el.dataset.kpiKey)||'');
    if(!a||!b||a.value===b.value||a.prefix!==b.prefix||a.suffix!==b.suffix)continue;
    const fixed=document.createElement('span'), visual=document.createElement('span');
    fixed.className='sr-only';fixed.textContent=exact;
    visual.setAttribute('aria-hidden','true');visual.dataset.rollingValue='';
    visual.style.display='inline-block';visual.style.fontVariantNumeric='tabular-nums';
    const fmt=new Intl.NumberFormat('en-JO',{maximumFractionDigits:Math.max(a.digits,b.digits)});
    const display=n=>b.prefix+fmt.format(n)+b.suffix;
    visual.textContent=display(a.value);
    el.replaceChildren(fixed,visual);
    running.push({el,visual,exact,display,from:a.value,to:b.value});
   }
   if(!running.length)return;
   const start=performance.now();
   function tick(now){
    const t=Math.min(1,Math.max(0,(now-start)/520)), ease=1-(1-t)**3;
    if(t===1||motion.matches){
     for(const {el,exact} of running)if(el.isConnected)el.textContent=exact;
     pending=0;
     return;
    }
    for(const {visual,display,from,to} of running){
     visual.textContent=display(from+(to-from)*ease);
     visual.style.transform='perspective(280px) translateY('+((1-ease)*.18).toFixed(3)+'em) rotateX('+(-16*(1-ease)).toFixed(2)+'deg)';
     visual.style.opacity=String(.78+.22*ease);
    }
    pending=requestAnimationFrame(tick);
   }
   pending=requestAnimationFrame(tick);
  }
 };
}
