// Per-screen operational rights. Collections needed by multiple visible screens
// remain readable by the union of those screens; write permission is independent.
export const OWNER='baselghanem21@gmail.com';
export const supervisorScreens=Object.freeze({
 dashboard:['Sales dashboard','view'],opportunities:['Sales opportunities','view'],follow:['Follow-up priorities','view'],customer:['Pharmacy profile','view'],
 catalog:['Product catalog','view'],orders:['Trade orders','edit'],accounts:['Client directory','edit'],settings:['Product master','edit'],stock:['Stock and batch ledger','edit'],finance:['Finance and collections','edit'],
 visits:['Field visits','edit'],plan:['Monthly field plan','view'],gifts:['Gift register','edit'],online:['Online orders','edit'],forecast:['Sales forecast','view'],targets:['Targets and performance','edit'],people:['Own people records','edit']
});
export const ownerPages=new Set(['import','migration','backup']);
export const repRoles=new Set(['mr','rep2','rep3','rep4']);
export const repEntityTypes=new Set(['pharmacy','doctor','clinic']);
export const repEntityEditing=actor=>!!actor&&repRoles.has(actor.role)&&actor.entityEditEnabled!==false;
export const canManageRepEntityEditing=actor=>actor?.role==='country'||(actor?.role==='supervisor'&&normalizedPermissions(actor.permissions).accounts==='edit');
export const validMode=(screen,mode)=>Object.hasOwn(supervisorScreens,screen)&&['hidden','view',...(supervisorScreens[screen][1]==='edit'?['edit']:[])].includes(mode);
export const normalizedPermissions=raw=>Object.fromEntries(Object.keys(supervisorScreens).map(k=>[k,validMode(k,raw?.[k])?raw[k]:supervisorScreens[k][1]]));
const analytics=['dashboard','opportunities','follow','customer'];
const readDomains={
 users:['dashboard','opportunities','follow','customer','orders','accounts','visits','plan','gifts','online','forecast','targets','people','finance'],
 repSlots:['dashboard','opportunities','follow','customer','orders','accounts','visits','plan','gifts','online','forecast','targets','finance'],
 products:[...analytics,'catalog','orders','settings','stock','visits','plan','gifts','online','forecast','targets','finance'],
 entities:[...analytics,'orders','accounts','visits','plan','gifts','forecast','targets','finance'],
 sales:[...analytics,'forecast','targets','plan'],targets:[...analytics,'targets','forecast','plan'],
 orders:[...analytics,'orders','online','forecast','targets','finance'],inventory:['orders','online','stock'],
 visits:['visits','plan','targets','gifts','follow'],gifts:['gifts','visits'],forecasts:['forecast'],
 leaves:['people'],payroll:['people'],leaveBalances:['people'],inventoryPrivate:['stock'],inventoryLedger:['stock'],onlineRefs:['online'],pharmacyCollections:['finance'],pharmacyReceipts:['finance'],financeAccounts:['finance'],financeLedger:['finance'],financeDocuments:['finance'],financeDocumentFiles:['finance'],audit:[],
 notifications:[...analytics,'orders','online','accounts','stock','visits']
};
export function screenMode(actor,screen){
 if(!actor)return 'hidden';if(ownerPages.has(screen))return actor.email===OWNER?'edit':'hidden';
 if(screen==='users')return actor.role==='country'?'edit':'hidden';
 if(actor.role==='country')return 'edit';
 if(actor.role==='supervisor')return normalizedPermissions(actor.permissions)[screen]||'hidden';
 if(repRoles.has(actor.role))return screen==='accounts'&&!repEntityEditing(actor)?'view':['online','stock','finance'].includes(screen)?'hidden':'edit';
 return 'hidden';
}
export const canReadScreen=(a,s)=>screenMode(a,s)!=='hidden';
export const canWriteScreen=(a,s)=>screenMode(a,s)==='edit';
export function canReadCollection(actor,c){
 if(!actor)return false;
 if(c==='migrationReview')return actor.email===OWNER;
 if(actor.role==='country')return true;
 if(actor.role==='supervisor')return !!readDomains[c]?.some(s=>canReadScreen(actor,s));
 if(repRoles.has(actor.role))return ['repSlots','products','entities','sales','targets','forecasts','visits','gifts','orders','leaves','payroll','leaveBalances','notifications','pharmacyCollections','pharmacyReceipts'].includes(c);
 return false;
}
const writes={repSlots:'accounts',products:'settings',entities:'accounts',targets:'targets',orders:'orders',orderCounters:'orders',onlineRefs:'online',visits:'visits',gifts:'gifts',leaves:'people',inventory:'stock',inventoryPrivate:'stock',inventoryLedger:'stock',pharmacyCollections:'finance',pharmacyReceipts:'finance',financeAccounts:'finance',financeLedger:'finance',financeDocuments:'finance',financeDocumentFiles:'finance'};
export function canWriteCollection(actor,c,record){
 if(!actor)return false;
 if(actor.role==='country')return c!=='migrationReview'||actor.email===OWNER;
 if(repRoles.has(actor.role)&&c==='repSlots')return false;
 if(repRoles.has(actor.role)&&c==='entities')return repEntityEditing(actor)&&repEntityTypes.has(record?.type)&&record.repId===(actor.repId||actor.rep);
 if(repRoles.has(actor.role)&&['inventory','inventoryPrivate','inventoryLedger','financeAccounts','financeLedger','financeDocuments','financeDocumentFiles','pharmacyCollections','pharmacyReceipts'].includes(c))return false;
 if(actor.role!=='supervisor')return true; // representative scope remains Firestore enforced
 if(c==='orders'&&record?.source)return canWriteScreen(actor,'online');
 if(c==='notifications')return canReadCollection(actor,c);
 if(c==='audit')return true; // existing non-privileged self audit
 return !!writes[c]&&canWriteScreen(actor,writes[c]);
}
