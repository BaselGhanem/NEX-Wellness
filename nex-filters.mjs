// Shared, role-scoped facet helpers. Only feed rows the current screen is authorized to read.
export const facetKey=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/[\u0640\u064b-\u065f\u0670]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').trim();
export function facetRows(rows,fields,selected={},skip=''){
 return rows.filter(row=>Object.entries(fields).every(([k,field])=>k===skip||!selected[k]||String(field(row)??'')===String(selected[k])));
}
export function facetOptions(rows,fields,selected={},labels={}){
 return Object.fromEntries(Object.entries(fields).map(([k,field])=>{
  const values=new Map();
  for(const r of facetRows(rows,fields,selected,k)){const v=String(field(r)??'');if(v&&!values.has(v))values.set(v,{id:v,name:String(labels[k]?.(r)??v)});}
  return [k,[...values.values()].sort((a,b)=>a.name.localeCompare(b.name,'ar',{numeric:true}))];
 }));
}
// Keep the new selection, then retain only selections that remain compatible.
export function reconcileFacets(rows,fields,previous={},patch={}){
 const next={...previous,...patch},out={};
 for(const k of [...new Set([...Object.keys(patch),...Object.keys(fields)])]){
  const value=next[k];if(!fields[k]||!value)continue;
  if(facetRows(rows,fields,{...out,[k]:value}).length)out[k]=value;
 }
 return out;
}
const selector=[
 '#view select',
 'select[data-facet]','select[data-quick-facet]','select[data-year]','select[data-month]','select[data-rank]','select[data-movement-month]',
 'select[data-kind]','select[data-directory-facet]','select[data-visit-facet]','select[data-field-area]','select[data-sales-facet]','select[data-finance-filter]','select[data-finance-facet]',
 'select[data-order-facet]','#nw-stage','#nw-order-area','#nw-new-area',
 '[data-nxcrm-entry] select','[data-nxcrm-filter] select','[data-sales-form] select','[data-live="entity"] select',
 '[data-live="territory-transfer"] select','[data-live="assign"] select','[data-action="add"] select','[data-action="assign"] select',
 '[data-live-op] select','[data-gift-form] select','[data-people-form] select','[data-online-form] select'
].join(',');
const attached=new WeakMap();let serial=0,active=null;
function update(select,node){
 const selected=select.selectedOptions[0];node.input.disabled=select.disabled;node.input.placeholder=select.disabled?(selected?.textContent?.trim()||'Choose previous filter first'):'Search / select…';
 if(active!==node)node.input.value=selected?.textContent?.trim()||'';
 if(active===node&&select.disabled)close(node);
}
function close(node,restore=true){if(!node)return;node.list.hidden=true;if(node.list.parentElement!==node.wrap)node.wrap.append(node.list);node.input.setAttribute('aria-expanded','false');node.input.removeAttribute('aria-activedescendant');node.index=-1;if(active===node)active=null;if(restore)update(node.select,node);}
function place(node){
 const r=node.input.getBoundingClientRect(),list=node.list,space=innerHeight-r.bottom,up=space<140&&r.top>space;
 list.style.left=Math.max(4,r.left)+'px';list.style.width=Math.min(r.width,innerWidth-r.left-4)+'px';list.style.maxHeight=Math.max(70,Math.min(260,up?r.top-8:space-8))+'px';
 list.style.right='auto';list.style.top=up?'auto':r.bottom+'px';list.style.bottom=up?innerHeight-r.top+'px':'auto';
}
function draw(node,q=''){
 const query=facetKey(q);node.items=[...node.select.options].filter(o=>!o.disabled&&(!query||facetKey(o.textContent).includes(query)));node.index=-1;
 node.list.replaceChildren();for(const [i,o] of node.items.entries()){
  const b=document.createElement('button');b.type='button';b.id=node.id+'-'+i;b.setAttribute('role','option');b.setAttribute('aria-selected',String(o.selected));b.textContent=o.textContent.trim();b.dir='auto';b.tabIndex=-1;
  b.addEventListener('pointerdown',ev=>ev.preventDefault());b.addEventListener('click',()=>choose(node,o.value));node.list.append(b);
 }
 if(!node.items.length){const div=document.createElement('div');div.className='nx-autocomplete-empty';div.textContent='No matching options';node.list.append(div);}
 place(node);
}
function open(node){if(node.select.disabled)return;if(active&&active!==node)close(active);active=node;(node.select.closest('dialog')||document.body).append(node.list);node.input.setAttribute('aria-expanded','true');node.list.hidden=false;node.input.select();draw(node);}
function choose(node,value){
 const s=node.select;if(s.disabled||![...s.options].some(o=>o.value===value&&!o.disabled))return;close(node,false);const old=s.value;s.value=value;update(s,node);
 if(old!==value){s.dispatchEvent(new Event('input',{bubbles:true}));if(s.isConnected)s.dispatchEvent(new Event('change',{bubbles:true}));}
}
function attach(select){
 if(attached.has(select)||select.multiple||select.size>1)return;
 const wrap=document.createElement('span');wrap.className='nx-autocomplete';const input=document.createElement('input'),list=document.createElement('span'),id='nx-auto-'+(++serial);
 input.type='text';input.autocomplete='off';input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-expanded','false');input.setAttribute('aria-controls',id);input.setAttribute('aria-label','Search '+(select.getAttribute('aria-label')||select.labels?.[0]?.textContent?.trim().split('\n')[0]?.slice(0,60)||select.name||'options'));
 input.className='nx-autocomplete-input';input.spellcheck=false;input.dir='auto';list.className='nx-autocomplete-list';list.id=id;list.setAttribute('role','listbox');list.hidden=true;
 wrap.append(input,list);select.before(wrap);select.classList.add('nx-native-facet');select.tabIndex=-1;const node={select,wrap,input,list,id,index:-1,items:[]};attached.set(select,node);update(select,node);
 input.addEventListener('focus',()=>open(node));input.addEventListener('click',()=>{if(active!==node)open(node)});
 input.addEventListener('input',ev=>{ev.stopPropagation();if(active!==node){if(active)close(active);active=node;(select.closest('dialog')||document.body).append(list);list.hidden=false;input.setAttribute('aria-expanded','true');}draw(node,input.value);});
 input.addEventListener('change',ev=>ev.stopPropagation());
 input.addEventListener('keydown',ev=>{
  if(ev.key==='Escape'){ev.preventDefault();close(node);return;}
  if(ev.key==='Tab'){close(node);return;}
  if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){ev.preventDefault();if(active!==node)open(node);if(!node.items.length)return;node.index=(node.index+(ev.key==='ArrowDown'?1:-1)+node.items.length)%node.items.length;const buttons=[...list.querySelectorAll('button')];buttons.forEach((b,i)=>b.classList.toggle('is-active',i===node.index));const b=buttons[node.index];input.setAttribute('aria-activedescendant',b.id);b.scrollIntoView({block:'nearest'});}
  if(ev.key==='Enter'){ev.preventDefault();if(active===node){const exact=node.items.find(o=>facetKey(o.textContent)===facetKey(input.value));const option=node.items[node.index]||exact||(node.items.length===1?node.items[0]:null);if(option)choose(node,option.value);}}
 });
 input.addEventListener('blur',()=>{if(active===node)close(node)});
 select.addEventListener('invalid',()=>{input.setAttribute('aria-invalid','true');input.focus();});
 select.addEventListener('change',()=>{input.removeAttribute('aria-invalid');update(select,node)});select.addEventListener('input',()=>update(select,node));
}
export function installAutocomplete(){
 if(typeof document==='undefined')return;
 function scan(){if(active&&!active.select.isConnected)close(active);for(const s of document.querySelectorAll(selector)){attach(s);const n=attached.get(s);if(n){if(!n.wrap.isConnected){s.before(n.wrap);}update(s,n);}}}
 scan();
 let queued=false;new MutationObserver(records=>{if(records.every(r=>r.target.closest?.('.nx-autocomplete,.nx-autocomplete-list')))return;if(!queued){queued=true;queueMicrotask(()=>{queued=false;scan();});}}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['disabled','selected']});
 document.addEventListener('reset',()=>queueMicrotask(scan));
 document.addEventListener('pointerdown',ev=>{if(active&&!active.wrap.contains(ev.target)&&!active.list.contains(ev.target))close(active);});
 window.addEventListener('resize',()=>{if(active)place(active)});
 document.addEventListener('scroll',ev=>{if(active&&!active.list.contains(ev.target))place(active)},true);
}
