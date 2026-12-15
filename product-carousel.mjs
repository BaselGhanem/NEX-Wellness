/* The collection rotates only while the cover is visible and idle. */
export function startProductCarousel({products,gate,scene,profileDialog,toggle,render,announce,initial='firm'}){
 const preferReduced=matchMedia('(prefers-reduced-motion: reduce)');
 const ids=products.map(p=>p.id);
 const delay=5200;
 let index=Math.max(0,ids.indexOf(initial)),timer=0;
 let playing=!preferReduced.matches,hovered=false;
 const preloaded=new Set();
 function stopTimer(){if(timer){clearTimeout(timer);timer=0}}
 function preloadNext(){
  const next=products[(index+1)%products.length];
  if(!next||preloaded.has(next.id))return;
  preloaded.add(next.id);
  const img=new Image();
  img.decoding='async';img.src=next.hero;
 }
 function sync(){
  const text=playing?'Pause automatic rotation':'Play automatic rotation';
  toggle.setAttribute('aria-label',text);toggle.title=text;
  toggle.dataset.playing=String(playing);
  stopTimer();
  if(!playing||hovered||gate.hidden||profileDialog.open||document.visibilityState==='hidden')return;
  preloadNext();
  timer=setTimeout(()=>{
   timer=0;
   if(!playing||hovered||gate.hidden||profileDialog.open||document.visibilityState==='hidden')return;
   index=(index+1)%ids.length;render(ids[index]);sync();
  },delay);
 }
 toggle.addEventListener('click',()=>{playing=!playing;sync()});
 scene.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){hovered=true;sync()}});
 scene.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'){hovered=false;sync()}});
 scene.addEventListener('focusin',e=>{if(e.target!==toggle&&e.target.matches(':focus-visible')){playing=false;sync()}});
 document.addEventListener('visibilitychange',sync);
 preferReduced.addEventListener?.('change',e=>{if(e.matches){playing=false;sync()}});
 const observe=new MutationObserver(sync);
 observe.observe(profileDialog,{attributes:true,attributeFilter:['open']});
 observe.observe(gate,{attributes:true,attributeFilter:['hidden']});
 render(ids[index]);sync();
 return {select(id){
  const next=ids.indexOf(id);if(next<0)return;
  index=next;render(ids[index]);preloadNext();announce?.(products[index].short);sync();
 }};
}
