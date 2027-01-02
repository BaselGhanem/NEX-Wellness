import {createLiveOrderDB} from './live-order-db.mjs?v=2027010206';
import {applyOrderAs,exampleOrders,normalizeOrderState} from './order-model.mjs?v=2027010206';
const NAME='nex-wellness-internal-orders';
export function createOrderDB(data,onRemote,seedData=data){
 if(globalThis.NexCloud?.isLive())return createLiveOrderDB(data,onRemote);
 const sample=exampleOrders(seedData);
 const channel=typeof BroadcastChannel==='function'?new BroadcastChannel(NAME):null;
 if(channel)channel.onmessage=()=>onRemote();
 let opened;
 function open(){
  if(!opened)opened=new Promise((resolve,reject)=>{
   const req=indexedDB.open(NAME,1);
   req.onupgradeneeded=()=>req.result.createObjectStore('workbench');
   req.onsuccess=()=>resolve(req.result);
   req.onerror=()=>reject(req.error);
   req.onblocked=()=>reject(new Error('Close other open copies of the workspace and reload.'));
  }).catch(e=>{opened=null;throw e});
  return opened;
 }
 async function access(cmd,role){
  const db=await open();
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('workbench',cmd?'readwrite':'readonly'), bucket=tx.objectStore('workbench');
   const req=bucket.get('orders');
   let result,issue;
   req.onsuccess=()=>{
    const state=req.result?normalizeOrderState(req.result,data):sample;
    try{
      result=cmd?applyOrderAs(state,cmd,role,data):{state};
      if(cmd)bucket.put(result.state,'orders');
    }catch(error){issue=error;tx.abort()}
   };
   tx.oncomplete=()=>{if(cmd)channel?.postMessage('changed');resolve(result)};
   tx.onabort=()=>reject(issue||tx.error||new Error('The order could not be saved on this browser.'));
  });
 }
 return {read:async()=> (await access()).state,mutate:access};
}
