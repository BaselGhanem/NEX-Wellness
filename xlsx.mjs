// Minimal, offline browser Excel exporter. Spreadsheet values are typed, not HTML or CSV.
const MIME='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const enc=new TextEncoder();
const XML='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const MAIN='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG='http://schemas.openxmlformats.org/package/2006/relationships';
const HEADER_ROW=4;
const MAX_ROWS=1_048_576;
const safe=value=>String(value??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c]);
const AR=/\p{Script=Arabic}/u;
const excelDate=value=>{
 const iso=value instanceof Date?(Number.isFinite(+value)?value.toISOString().slice(0,10):''):String(value??'');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(iso))return null;
 const timestamp=Date.parse(iso+'T00:00:00Z');
 if(!Number.isFinite(timestamp)||new Date(timestamp).toISOString().slice(0,10)!==iso)return null;
 const n=timestamp/86400000+25569;
 if(n<2)return null;
 return n<61?n-1:n; // Excel represents a nonexistent 1900-02-29 as serial 60.
};
function letters(i){
 let text='';
 do{text=String.fromCharCode(65+i%26)+text;i=Math.floor(i/26)-1}while(i>=0);
 return text;
}
const kindIndex={text:0,date:1,money:2,int:3,pct:4};
function inline(ref,style,text){
 return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${safe(text)}</t></is></c>`;
}
function cell(ref,column,value,odd,total){
 const kind=kindIndex[column.kind]??0;
 const base=total?14:4+(odd?5:0);
 if(value==null||value==='')return `<c r="${ref}" s="${base+kind}"/>`;
 if(kind===1){
  const date=excelDate(value);
  if(date!==null)return `<c r="${ref}" s="${base+kind}"><v>${date}</v></c>`;
 }else if(kind&&typeof value==='number'&&Number.isFinite(value)){
  return `<c r="${ref}" s="${base+kind}"><v>${value}</v></c>`;
 }
 return inline(ref,AR.test(String(value))?(total?21:19+(odd?1:0)):base,value);
}
function styles(){
 const colors=['FFFFFF','762344','F8EFF3','F0DCE8','322535','734858'];
 const font=(name,sz,color,bold=false)=>`<font>${bold?'<b/>':''}<sz val="${sz}"/><color rgb="FF${color}"/><name val="${name}"/><family val="2"/></font>`;
 const fill=c=>`<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/><bgColor indexed="64"/></patternFill></fill>`;
 const xf=(num,face,bg,brd=0,align='left',indent=1,rtl=false)=>`<xf numFmtId="${num}" fontId="${face}" fillId="${bg}" borderId="${brd}" xfId="0" applyAlignment="1"${num?' applyNumberFormat="1"':''} applyFont="1" applyFill="1"${brd?' applyBorder="1"':''}><alignment horizontal="${align}" vertical="center" indent="${indent}"${rtl?' readingOrder="2"':''}/></xf>`;
 const formats=[0,164,165,166,167];
 const data=(face,bg,border)=>formats.map((num,i)=>xf(num,face,bg,border,i>0?'right':'left')).join('');
 return XML+`<styleSheet xmlns="${MAIN}">
 <numFmts count="4"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/><numFmt numFmtId="165" formatCode="${safe('"JOD " #,##0.000;[Red]("JOD " #,##0.000);"JOD " 0.000')}"/><numFmt numFmtId="166" formatCode="#,##0;[Red](#,##0);0"/><numFmt numFmtId="167" formatCode="0.0%;[Red](0.0%);0.0%"/></numFmts>
 <fonts count="6">${font('Aptos',11,colors[4])}${font('Aptos Display',21,colors[0],true)}${font('Aptos',10,colors[5])}${font('Aptos',10,colors[0],true)}${font('Almarai',11,colors[4])}${font('Aptos',11,colors[1],true)}</fonts>
 <fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill(colors[1])}${fill(colors[2])}${fill(colors[0])}${fill(colors[3])}</fills>
 <borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top style="thin"><color rgb="FFB9749B"/></top><bottom/><diagonal/></border></borders>
 <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
 <cellXfs count="23">${xf(0,0,0,0,'left',0)}${xf(0,1,2)}${xf(0,2,3)}${xf(0,3,2)}
 ${data(0,4,0)}${data(0,3,0)}${data(5,5,1)}${xf(0,4,4,0,'right',1,true)}${xf(0,4,3,0,'right',1,true)}${xf(0,4,5,1,'right',1,true)}${xf(49,0,4,0,'left',1)}</cellXfs>
 <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
}
function* worksheet(title,subtitle,columns,rows,total,template=false){
 const refs=columns.map((_,i)=>letters(i));
 const end=refs.at(-1);
 yield XML+`<worksheet xmlns="${MAIN}"><sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ySplit="${HEADER_ROW}" topLeftCell="A5" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A5" sqref="A5"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>${columns.map((c,i)=>`<col min="${i+1}" max="${i+1}" width="${c.width>0?Math.min(255,c.width):20}" customWidth="1"${template&&c.kind==='text'?' style="22"':''}/>`).join('')}</cols><sheetData>`;
 let p=`<row r="1" ht="38" customHeight="1">${inline('A1',1,title)}${refs.slice(1).map(r=>`<c r="${r}1" s="1"/>`).join('')}</row><row r="2" ht="24" customHeight="1">${inline('A2',2,subtitle)}${refs.slice(1).map(r=>`<c r="${r}2" s="2"/>`).join('')}</row><row r="3" ht="6" customHeight="1"/><row r="4" ht="24" customHeight="1">${columns.map((c,i)=>inline(refs[i]+HEADER_ROW,3,c.label)).join('')}</row>`;
 let n=HEADER_ROW;
 for(const row of rows){
  if(++n>MAX_ROWS-(total?1:0))throw new RangeError('Too many rows for one Excel worksheet.');
  p+=`<row r="${n}">${columns.map((c,i)=>cell(refs[i]+n,c,row[i],(n-HEADER_ROW)%2===0,false)).join('')}</row>`;
  if((n-HEADER_ROW)%512===0){yield p;p=''}
 }
 const filterLast=n;
 if(total){
  n++;
  p+=`<row r="${n}" ht="23" customHeight="1">${columns.map((c,i)=>cell(refs[i]+n,c,total[i],false,true)).join('')}</row>`;
 }
 p+=`</sheetData><autoFilter ref="A${HEADER_ROW}:${end}${filterLast}"/>${refs.length>1?`<mergeCells count="2"><mergeCell ref="A1:${end}1"/><mergeCell ref="A2:${end}2"/></mergeCells>`:''}<pageMargins left="0.35" right="0.35" top="0.5" bottom="0.5" header="0.2" footer="0.2"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
 yield p;
}
const CRC=Uint32Array.from({length:256},(_,i)=>{for(let b=0;b<8;b++)i=(i&1?0xedb88320:0)^(i>>>1);return i>>>0});
async function zipEntry(name,chunks,allowCompression){
 const iter=chunks[Symbol.iterator]();
 let crc=0xffffffff,unpacked=0;
 let compression=null;
 if(allowCompression&&typeof CompressionStream==='function'){
  try{compression=new CompressionStream('deflate-raw')}catch{}
 }
 const source=new ReadableStream({
  pull(controller){
   const item=iter.next();
   if(item.done){controller.close();return}
   const bytes=enc.encode(item.value);
   let next=crc;
   for(let i=0;i<bytes.length;i++)next=(next>>>8)^CRC[(next^bytes[i])&255];
   crc=next;unpacked+=bytes.length;
   controller.enqueue(bytes);
  }
 });
 const reader=(compression?source.pipeThrough(compression):source).getReader();
 const parts=[];
 let turns=0;
 for(;;){
  const {done,value}=await reader.read();
  if(done)break;
  parts.push(value);
  // Keep touch and scrolling responsive while serializing large search results.
  if(++turns%96===0)await new Promise(resolve=>setTimeout(resolve,0));
 }
 return {name:enc.encode(name),body:new Blob(parts),unpacked,crc:(crc^0xffffffff)>>>0,method:compression?8:0};
}
function makeZip(entries){
 const local=[],dir=[];
 let offset=0,dirSize=0;
 for(const x of entries){
  const n=x.name.length,compressed=x.body.size;
  if([compressed,x.unpacked,offset].some(i=>i>=0xffffffff))throw new RangeError('Excel export exceeds ZIP32 size limits.');
  const head=new Uint8Array(30+n),h=new DataView(head.buffer);
  h.setUint32(0,0x04034b50,true);
  h.setUint16(4,20,true);h.setUint16(6,0x800,true);h.setUint16(8,x.method,true);h.setUint16(12,0x21,true);
  h.setUint32(14,x.crc,true);h.setUint32(18,compressed,true);h.setUint32(22,x.unpacked,true);h.setUint16(26,n,true);
  head.set(x.name,30);local.push(head,x.body);
  const central=new Uint8Array(46+n),v=new DataView(central.buffer);
  v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);v.setUint16(8,0x800,true);
  v.setUint16(10,x.method,true);v.setUint16(14,0x21,true);v.setUint32(16,x.crc,true);v.setUint32(20,compressed,true);
  v.setUint32(24,x.unpacked,true);v.setUint16(28,n,true);v.setUint32(42,offset,true);central.set(x.name,46);dir.push(central);
  offset+=head.length+compressed;dirSize+=central.length;
 }
 const end=new Uint8Array(22),e=new DataView(end.buffer);
 e.setUint32(0,0x06054b50,true);e.setUint16(8,entries.length,true);e.setUint16(10,entries.length,true);
 e.setUint32(12,dirSize,true);e.setUint32(16,offset,true);
 return new Blob([...local,...dir,end],{type:MIME});
}
export async function buildWorkbook({title='NEX Wellness Sales',subtitle='',columns,rows,total=null,template=false}){
 if(!Array.isArray(columns)||columns.length<1||columns.length>16384)throw new TypeError('Excel columns are required.');
 if(!rows?.[Symbol.iterator])throw new TypeError('Excel rows must be iterable.');
 const strings=[
 ['[Content_Types].xml',XML+`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`],
 ['_rels/.rels',XML+`<Relationships xmlns="${PKG}"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
 ['xl/workbook.xml',XML+`<workbook xmlns="${MAIN}" xmlns:r="${REL}"><bookViews><workbookView/></bookViews><sheets><sheet name="NEX Wellness" sheetId="1" r:id="rId1"/></sheets></workbook>`],
 ['xl/_rels/workbook.xml.rels',XML+`<Relationships xmlns="${PKG}"><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
 ['xl/styles.xml',styles()]
 ];
 const entries=[];
 for(const [name,xml] of strings)entries.push(await zipEntry(name,[xml],false));
 entries.push(await zipEntry('xl/worksheets/sheet1.xml',worksheet(title,subtitle,columns,rows,total,template),true));
 return makeZip(entries);
}
