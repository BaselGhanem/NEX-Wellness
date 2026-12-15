// The public demo has generic labels. Presentation names may be supplied in
// the URL fragment; this file, GitHub Pages and analytics get no roster payload.
export const repRoles=['mr','rep2','rep3','rep4'];
export const isRep=id=>repRoles.includes(id);
export const defaultNames=['Rep 01','Rep 02','Rep 03','Rep 04','Commercial Supervisor','General Manager'];
export const cleanRoster=value=>Array.isArray(value)&&value.length===6&&value.every(x=>typeof x==='string'&&/^[\p{L}\p{M} .’'-]{2,45}$/u.test(x.trim()))?value.map(x=>x.trim()):null;
export function presentationNames(){
 const key='nex-team-preview';
 const hash=new URLSearchParams(location.hash.slice(1));
 if(hash.has('team')){
  const incoming=cleanRoster(hash.get('team').split('|'));
  // Clear the fragment without navigation, even if the preset is malformed.
  hash.delete('team');const url=new URL(location.href);
  url.hash=hash.size?hash.toString():'';
  history.replaceState(null,'',url);
  try{if(incoming)sessionStorage.setItem(key,JSON.stringify(incoming));else sessionStorage.removeItem(key)}catch{}
  return incoming||defaultNames;
 }
 try{return cleanRoster(JSON.parse(sessionStorage.getItem(key)))||defaultNames}catch{return defaultNames}
}
export function teamRoles(names=defaultNames){
 return [
 ...repRoles.map((id,i)=>({id,label:'Sales Representative',person:names[i],repId:'NE-0'+(i+1),description:'Your assigned pharmacies and orders.'})),
 {id:'supervisor',label:'Commercial Supervisor',person:names[4],supervisor:'NEX Commercial',description:'All four reps, team targets and order review.'},
 {id:'country',label:'GM',person:names[5],description:'Business-wide sales, targets and GM approval.'},
 {id:'finance',label:'Finance Controller',person:'Finance Controller',description:'Final review and posting to sales.'}
 ];
}
export function consolidateTeam(data,names=defaultNames){
 const roles=teamRoles(names), reps=repRoles.map((id,i)=>({
  id:roles[i].repId,name:roles[i].person,team:['Amman Territory','Northern Territory','Central & East Territory','Southern Territory'][i],supervisor:'NEX Commercial'
 }));
 const owners=new Map(data.reps.map((r,i)=>[r.id,reps[[0,0,1,2,2,3][Math.floor(i/4)]].id]));
 const assign=row=>({...row,repId:owners.get(row.repId)});
 return {...data,roles,reps,customers:data.customers.map(assign),rows:data.rows.map(assign),targets:data.targets.map(assign)};
}
