// Client-facing demonstration profiles. No credentials or contact details.
export const repRoles=['mr','rep2','rep3','rep4'];
export const isRep=id=>repRoles.includes(id);
export const defaultNames=['Zaid Yaghmour','Aseel Morad','Waleed abu oun','Layan Haddad','Maha Mahroos','Batool Alkhawaldeh'];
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
