// Local browser verification only. No production credentials or writes.
const assert=require('node:assert/strict'),{test}=require('node:test'),{chromium}=require('playwright-core'),JSZip=require('jszip');
const {createServer}=require('node:http'),{readFileSync}=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const cell=(a,v,t='inlineStr')=>t==='inlineStr'?'<c r="'+a+'" t="inlineStr"><is><t>'+v+'</t></is></c>':'<c r="'+a+'" t="'+t+'"><v>'+v+'</v></c>';
const row=(n,c)=>'<row r="'+n+'">'+c.join('')+'</row>';
const header=fields=>row(1,fields.map((f,i)=>cell(String.fromCharCode(65+i)+'1',f)));
async function workbook(data,{shared=null,extra='',sheetCount=1,mac=false}={}){
 const z=new JSZip();
 z.file('xl/workbook.xml','<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><workbookPr date1904="'+(mac?'1':'0')+'"/><sheets><sheet name="Data" sheetId="1" r:id="rId1"/>'+(sheetCount===2?'<sheet name="Other" sheetId="2" r:id="rId2"/>':'')+'</sheets></workbook>');
 z.file('xl/_rels/workbook.xml.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/worksheet" Target="worksheets/sheet1.xml"/>'+(shared?'<Relationship Id="rId3" Type="'+rel+'/sharedStrings" Target="sharedStrings.xml"/>':'')+'</Relationships>');
 z.file('xl/worksheets/sheet1.xml','<worksheet xmlns="'+main+'"><sheetData>'+data+'</sheetData></worksheet>');
 if(shared)z.file('xl/sharedStrings.xml','<sst xmlns="'+main+'">'+shared+'</sst>');
 if(extra)z.file(extra,'unsafe');
 return z.generateAsync({type:'nodebuffer',compression:'DEFLATE'});
}
test('browser XLSX import supports NEX templates and Excel typed cells and rejects unsafe content',async()=>{
 const fields=['id','name','category','unit','price'];
 const sales=['id','date','customerId','productId','repId','units','bonus','value','orderRef'];
 const files={
  'products.xlsx':await workbook(header(fields)+row(2,[cell('A2',0,'s'),cell('B2',1,'s'),cell('C2','Skincare'),cell('D2','Bottle'),cell('E2','4.250','n')]),{shared:'<si><t>001</t></si><si><r><t>كريم</t></r><r><t> العناية</t></r></si>'}),
  'numeric-id.xlsx':await workbook(header(fields)+row(2,[cell('A2','1','n'),cell('B2','Name'),cell('C2','Cat'),cell('D2','u'),cell('E2','4','n')])),
  'formula.xlsx':await workbook(header(fields)+row(2,[cell('A2','1'),cell('B2','Name'),cell('C2','Cat'),cell('D2','u'),'<c r="E2"><f>SUM(1,2)</f><v>3</v></c>'])),
  'macro.xlsx':await workbook(header(fields),{extra:'xl/vbaProject.bin'}),
  'multi.xlsx':await workbook(header(fields),{sheetCount:2}),
  'date.xlsx':await workbook(header(sales)+row(2,[cell('A2','S1'),cell('B2','45658','n'),cell('C2','C001'),cell('D2','001'),cell('E2','NE-01'),cell('F2','2','n'),cell('G2','0','n'),cell('H2','10','n')])),
  'mac.xlsx':await workbook(header(sales)+row(2,[cell('A2','S1'),cell('B2','44196','n'),cell('C2','C001'),cell('D2','001'),cell('E2','NE-01'),cell('F2','2','n'),cell('G2','0','n'),cell('H2','10','n')]),{mac:true}),
  'corrupt.xlsx':Buffer.from('not a workbook')
 };
 const server=createServer((req,res)=>{const route=new URL(req.url,'http://localhost').pathname.slice(1);if(files[route]){res.end(files[route]);return;}if(route===''){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><title>Local XLSX fixture</title>');}if(['nex-excel-import.mjs','xlsx.mjs'].includes(route)){res.setHeader('Content-Type','text/javascript');return res.end(readFileSync(path.join(root,route)));}res.writeHead(404);res.end();});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let b;
 try{const engine=process.env.CHROME_BIN?null:require('@sparticuz/chromium').default;b=await chromium.launch({executablePath:process.env.CHROME_BIN||await engine.executablePath(),args:engine?.args||['--no-sandbox'],headless:true});const p=await b.newPage();await p.goto('http://127.0.0.1:'+server.address().port);
 const result=await p.evaluate(async({fields,sales})=>{
  const {readXlsxRows}=await import('/nex-excel-import.mjs'),{buildWorkbook}=await import('/xlsx.mjs');
  const read=async(f,columns)=>readXlsxRows(await (await fetch('/'+f)).arrayBuffer(),columns);
  const products=await read('products.xlsx',fields),date=await read('date.xlsx',sales),macDate=await read('mac.xlsx',sales);
  const errors={};for(const f of ['numeric-id.xlsx','formula.xlsx','macro.xlsx','multi.xlsx','corrupt.xlsx'])try{await read(f,fields);errors[f]='UNEXPECTED SUCCESS';}catch(e){errors[f]=e.message;}
  const columns=fields.map(label=>({label,kind:label==='price'?'money':'text'}));
  const empty=await readXlsxRows(await (await buildWorkbook({title:'NEX products',subtitle:'Template',columns,rows:[],template:true})).arrayBuffer(),fields);
  const filled=await readXlsxRows(await (await buildWorkbook({title:'NEX products',subtitle:'Template',columns,rows:[['001','كريم','Skin','Bottle',12.5]],template:true})).arrayBuffer(),fields);
  return {products,date,macDate,errors,empty,filled};
 },{fields,sales});
 assert.deepEqual(result.products.rows,[{id:'001',name:'كريم العناية',category:'Skincare',unit:'Bottle',price:4.25}]);assert.equal(result.date.rows[0].date,'2025-01-01');assert.equal(result.macDate.rows[0].date,'2025-01-01');assert.equal(result.filled.rows[0].id,'001');assert.equal(result.filled.rows[0].price,12.5);assert.deepEqual(result.empty.rows,[]);assert.deepEqual(result.empty.headers,fields);
 assert.match(result.errors['numeric-id.xlsx'],/Text to preserve/);assert.match(result.errors['formula.xlsx'],/Formula/);assert.match(result.errors['macro.xlsx'],/Macros/);assert.match(result.errors['multi.xlsx'],/one visible worksheet/);assert.match(result.errors['corrupt.xlsx'],/under 2 MB/);
 }finally{await b?.close();server.close();}
});
test('actual import panel reads a workbook, requires dry run, and only then writes',async()=>{
 const fields=['id','name','category','unit','price'];
 const bytes=await workbook(header(fields)+row(2,[cell('A2','P001'),cell('B2','كريم'),cell('C2','Skin'),cell('D2','Bottle'),cell('E2','12.5','n')]));
 const server=createServer((req,res)=>{const route=new URL(req.url,'http://localhost').pathname.slice(1);if(route===''){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><div id="root"></div>');}
 if(['nex-excel-import.mjs','xlsx.mjs','nex-live-data.mjs','nex-foundation.mjs'].includes(route)){res.setHeader('Content-Type','text/javascript');return res.end(readFileSync(path.join(root,route)));}res.writeHead(404);res.end();});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let b;
 try{const packageRef=require('@sparticuz/chromium'),engine=packageRef.default||packageRef;b=await chromium.launch({executablePath:process.env.CHROME_BIN||await engine.executablePath(),args:engine.args,headless:true});const p=await b.newPage({viewport:{width:390,height:844}});await p.goto('http://127.0.0.1:'+server.address().port);
 await p.evaluate(async()=>{const {mountLiveImport}=await import('/nex-live-data.mjs');const sets={users:[],entities:[],products:[],sales:[],targets:[]};window.testWrites=[];const cloud={identity:()=>({role:'country',uid:'test',email:'test@invalid.test'}),list:async k=>sets[k],transaction:async f=>f({get:async(k,id)=>sets[k].find(x=>x.id===id),put:(k,id,r)=>{sets[k].push(r);window.testWrites.push(r)}})};mountLiveImport(document.getElementById('root'),{cloud});});
 await p.locator('#nx-imp-file').setInputFiles({name:'products.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:bytes});
 await p.getByText('File read locally.',{exact:false}).waitFor();assert.equal(await p.locator('#nx-imp-save').isDisabled(),true);
 await p.locator('#nx-imp-check').click();await p.getByText('1 new, 0 unchanged, 0 preserved (existing corrections), 0 invalid').waitFor();assert.equal(await p.evaluate(()=>window.testWrites.length),0);
 await p.locator('#nx-imp-save').click();await p.getByText('1 records saved.',{exact:false}).waitFor();assert.deepEqual(await p.evaluate(()=>window.testWrites),[{id:'P001',name:'كريم',category:'Skin',unit:'Bottle',price:12.5,active:true}]);
 await p.locator('#nx-imp-kind').selectOption('sales');assert.equal(await p.locator('#nx-imp-text').inputValue(),'');assert.equal(await p.locator('#nx-imp-save').isDisabled(),true);
 }finally{await b?.close();server.close();}
});
