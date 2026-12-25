// Minimal bounded XLSX reader: browser-only, no remote code, no formula evaluation.
// Imports exactly one visible data sheet with explicit field names; never executes macros/links.
const fail=m=>{throw new Error(m)};
const MAX_BYTES=2_000_000, MAX_PART=12_000_000, MAX_TOTAL=24_000_000,MAX_ROWS=1000;
const utf=new TextDecoder('utf-8',{fatal:true});
const crcTable=Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
const crc32=bytes=>{let n=0xffffffff;for(const x of bytes)n=crcTable[(n^x)&255]^(n>>>8);return (n^0xffffffff)>>>0;};
async function unzip(buffer){
 const b=new Uint8Array(buffer),v=new DataView(b.buffer,b.byteOffset,b.byteLength);
 if(b.length<22||b.length>MAX_BYTES)fail('XLSX must be a file under 2 MB.');
 const u16=i=>v.getUint16(i,true),u32=i=>v.getUint32(i,true);
 let e=-1;for(let i=b.length-22;i>=Math.max(0,b.length-65557);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===b.length){e=i;break;}
 if(e<0||u16(e+4)||u16(e+6)||u16(e+8)!==u16(e+10))fail('Unsupported or damaged XLSX archive.');
 const count=u16(e+10),start=u32(e+16),length=u32(e+12);
 if(count<1||count>120||start+length!==e)fail('Unsupported XLSX archive structure.');
 const parts=new Map();let pos=start,declared=0;
 for(let j=0;j<count;j++){
  if(pos+46>e||u32(pos)!==0x02014b50)fail('Damaged XLSX directory.');
  const flags=u16(pos+8),method=u16(pos+10),crc=u32(pos+16),packed=u32(pos+20),size=u32(pos+24),nl=u16(pos+28),xl=u16(pos+30),cl=u16(pos+32),at=u32(pos+42);
  const next=pos+46+nl+xl+cl;
  if(next>e)fail('Damaged XLSX directory entry.');
  const name=utf.decode(b.subarray(pos+46,pos+46+nl));pos=next;
  if(name.endsWith('/'))continue;
  if(!/^[A-Za-z0-9_.\- /\[\]]+$/.test(name)||name.startsWith('/')||name.split('/').some(x=>!x||x==='..'||x==='.')||parts.has(name))fail('Ambiguous XLSX entry.');
  if(flags&1||![0,8].includes(method)||size>MAX_PART||packed>MAX_BYTES||(declared+=size)>MAX_TOTAL)fail('Encrypted, unsupported or oversized XLSX content.');
  if(/(?:vbaProject|externalLinks|embeddings|activeX)/i.test(name))fail('Macros, embedded objects and external workbook links are not accepted.');
  if(at+30>start||u32(at)!==0x04034b50||u16(at+8)!==method||u16(at+6)!==flags)fail('Damaged XLSX local entry.');
  const n=u16(at+26),extra=u16(at+28),dataAt=at+30+n+extra;
  if(dataAt+packed>start||utf.decode(b.subarray(at+30,at+30+n))!==name)fail('Damaged or mismatched XLSX entry.');
  parts.set(name,{method,crc,size,bytes:b.subarray(dataAt,dataAt+packed)});
 }
 if(pos!==e)fail('Damaged XLSX end directory.');
 return async name=>{
  const x=parts.get(name);if(!x)return null;
  let out=x.bytes;
  if(x.method===8){
   const r=new Blob([x.bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
   const chunks=[];let n=0;
   try{while(true){const {done,value}=await r.read();if(done)break;n+=value.length;if(n>x.size||n>MAX_PART){await r.cancel();fail('Expanded XLSX part exceeds its declared size.');}chunks.push(value);}}finally{r.releaseLock();}
   out=new Uint8Array(n);let p=0;for(const chunk of chunks){out.set(chunk,p);p+=chunk.length;}
  }
  if(out.length!==x.size||crc32(out)!==x.crc)fail('XLSX integrity check failed.');
  return utf.decode(out);
 };
}
const xml=(s,tag)=>{if(!s||/<!(?:DOCTYPE|ENTITY)/i.test(s))fail('Missing or unsafe XLSX XML: '+tag);const d=new DOMParser().parseFromString(s,'application/xml');if(d.getElementsByTagName('parsererror').length||d.documentElement.localName!==tag)fail('Malformed XLSX XML: '+tag);return d;};
const all=(d,n)=>Array.from(d.getElementsByTagNameNS('*',n));
const kids=(d,n)=>Array.from(d.children).filter(x=>x.localName===n);
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const pathOf=target=>{
 if(!target||target.includes('\\')||target.includes(':'))fail('Invalid worksheet relationship.');
 const p=target.startsWith('/')?target.slice(1):'xl/'+target;
 if(!p.startsWith('xl/')||p.split('/').some(x=>!x||x==='.'||x==='..'))fail('Invalid worksheet relationship.');
 return p;
};
function serialDate(x,mac){
 if(!Number.isInteger(x)||(!mac&&x===60)||x<0||x>110000)fail('Invalid Excel date; use a date without a time.');
 const day=mac?x+1462:x<60?x+1:x;
 return new Date((day-25569)*86400000).toISOString().slice(0,10);
}
function serialTime(x){if(x<0||x>=1||!Number.isFinite(x))fail('Invalid Excel time.');const m=Math.round(x*1440);if(m>=1440||Math.abs(x*1440-m)>0.001)fail('Use a time with hour and minute only.');return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');}
const textFields=new Set(['id','repId','customerId','productId','phone','orderRef','name','category','unit','type','governorate','area','contact','address','interval','segment']);
export async function readXlsxRows(buffer,fields){
 const read=await unzip(buffer),w=xml(await read('xl/workbook.xml'),'workbook'),rels=xml(await read('xl/_rels/workbook.xml.rels'),'Relationships');
 const links=all(rels,'Relationship');if(links.some(x=>x.getAttribute('TargetMode')==='External'))fail('External workbook links are not accepted.');
 const sheets=all(w,'sheet').filter(x=>!['hidden','veryHidden'].includes(x.getAttribute('state')));
 if(sheets.length!==1)fail('Use one visible worksheet per import; split multiple sheets into separate files.');
 const sheet=sheets[0],link=links.find(x=>x.getAttribute('Id')===sheet.getAttributeNS(rel,'id'));
 if(!link||!link.getAttribute('Type')?.endsWith('/worksheet'))fail('Cannot locate the worksheet.');
 const data=xml(await read(pathOf(link.getAttribute('Target'))),'worksheet');
 const ss=links.find(x=>x.getAttribute('Type')?.endsWith('/sharedStrings'));
 const shared=ss?all(xml(await read(pathOf(ss.getAttribute('Target'))),'sst'),'si').map(si=>all(si,'t').map(t=>t.textContent).join('')):[];
 const mac=['1','true'].includes(all(w,'workbookPr')[0]?.getAttribute('date1904'));
 const matrix=[];
 for(const row of all(data,'row')){
  if(matrix.length>MAX_ROWS+8)fail('Maximum 1000 data rows per import.');
  const rn=Number(row.getAttribute('r'));if(!Number.isInteger(rn)||rn<1||rn>1048576)fail('Invalid Excel row.');
  const values=new Map();
  for(const c of kids(row,'c')){
   const coord=/^([A-Z]{1,3})([1-9]\d*)$/.exec(c.getAttribute('r')||'');
   if(!coord||Number(coord[2])!==rn||values.has(coord[1]))fail('Invalid or duplicated Excel cell address.');
   // Never trust a cached formula result.
   if(kids(c,'f').length)fail('Formula in '+c.getAttribute('r')+'; paste values only before import.');
   const type=c.getAttribute('t')||'n',val=kids(c,'v')[0]?.textContent??'';
   if(type==='inlineStr'){values.set(coord[1],{value:all(c,'t').map(x=>x.textContent).join(''),type:'text'});continue;}
   if(!val)continue;
   if(type==='s'){const i=Number(val);if(!/^\d+$/.test(val)||i>=shared.length)fail('Invalid shared string.');values.set(coord[1],{value:shared[i],type:'text'});}
   else if(type==='str'||type==='d')values.set(coord[1],{value:val,type:type==='d'?'date':'text'});
   else if(type==='n'){const x=Number(val);if(!Number.isFinite(x))fail('Invalid number in '+c.getAttribute('r'));values.set(coord[1],{value:x,type:'number'});}
   else fail('Unsupported Excel cell value in '+c.getAttribute('r')+'.');
  }
  if([...values.values()].some(x=>String(x.value).trim()!==''))matrix.push({rn,values});
 }
 // Row 1 for simple sheets, row 4 for NEX formatted templates. Reject unrecognized field names.
 const h=matrix.findIndex((r,i)=>i<4&&r.values.size&&[...r.values.values()].every(x=>x.type==='text'&&fields.includes(x.value.trim()))&&new Set([...r.values.values()].map(x=>x.value.trim())).size===r.values.size);
 if(h<0)fail('Header must contain the exact import fields (first row or NEX template row 4).');
 const headers=new Map([...matrix[h].values].map(([k,x])=>[k,x.value.trim()]));
 const result=[];
 for(const r of matrix.slice(h+1)){
  const record={};
  for(const [col,cell] of r.values){
   const name=headers.get(col);if(!name)fail('Unexpected data outside import columns in Excel row '+r.rn+'.');
   let value=cell.value;
   if(cell.type==='number'){
    if(textFields.has(name))fail('Excel row '+r.rn+', '+name+': store IDs, phones and text fields as Text to preserve leading zeroes.');
    if(name==='date'||name==='month')value=serialDate(value,mac).slice(0,name==='month'?7:10);
    else if(name==='bestTime')value=serialTime(value);
   }else if(cell.type==='date'){
    if(name==='date'||name==='month')value=String(value).slice(0,name==='month'?7:10);
    else fail('Unsupported typed date in '+name+'.');
   }
   record[name]=typeof value==='string'?value.trim():value;
  }
  result.push(record);if(result.length>MAX_ROWS)fail('Maximum 1000 data rows per import.');
 }
 // Required/unknown columns are also checked in the existing import validator.
 return {headers:[...headers.values()],rows:result};
}
