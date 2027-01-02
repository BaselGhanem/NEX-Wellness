import {consolidateTeam} from './team.mjs?v=2027010208';
import { catalog } from './brand.mjs?v=2027010208';

/** Independent sample data. Only the public item identities are real. */
// Synthetic names: combinations generated locally, not a directory of businesses.
const accountGiven=['احمد','عمر','يوسف','خالد','علي','حمزة','يزن','انس','مالك','ليث','ريم','نور','ليان','رنا','ديما','هبة','سلمى','بيان','تالا','دانا'];
const accountFamily=['الخطيب','الحوراني','العبادي','الزعبي','المومني','العجارمة','الطراونة','القضاة','الكيلاني','الحياري','العمري','الرفاعي','السعدي','الربابعة','النابلسي','العزام','الشديفات','البطاينة','الصمادي','الغرايبة','بني حسن','المجالي','الفريحات','العلاونة'];
const PER_REP = 20;
function accountName(index,area,areaAr){
  if(index === 24 && area === 'Jabal Amman') return 'صيدلية محمد المعاني / جبل عمان';
  const n=(index*37+41)%480;
  return 'صيدلية '+accountGiven[n%20]+' '+accountFamily[Math.floor(n/20)]+' / '+areaAr;
}
export const AS_OF = '2026-12-15';
export const ROWS_PER_YEAR = 36_000;

const members = [
  ['Leen Nassar','Omar Al-Sahil','Salma Al-Fayhaa','Rami Al-Mada'],
  ['Lina Al-Sindian','Kareem Fairouz','Hala Al-Rimal','Layth Al-Saraya'],
  ['Tala Al-Barq','Yazan Al-Waha','Hind Al-Tall','Bashar Al-Sama'],
  ['Dima Al-Safaa','Jad Al-Naseem','Sana Al-Qamar','Faris Al-Murooj'],
  ['Nour Al-Yasmin','Mazen Al-Sahl','Ayla Al-Ward','Adel Al-Matar'],
  ['Lana Al-Rabee','Khaled Al-Falak','Reem Al-Fanar','Zaid Al-Baydar']
];

const geography = [
  {name:'Amman Central', supervisor:'Central District', territory:[
    ['Amman','Gardens','Shmeisani',"Tla' Al Ali",'Khalda','Abdali'],
    ['Amman','Sweifieh','Um Uthaina','Deir Ghbar','7th Circle','Jabal Amman'],
    ['Amman','Khalda','Dabouq','Um Al Summaq','Al Kursi','Bayader'],
    ['Amman','Rabieh','Jubaiha','Sports City','Abu Nseir','Sweileh']]},
  {name:'Amman East', supervisor:'Central District', territory:[
    ['Amman','Marj Al Hamam','Naour','Al Bunayyat','Yadoudeh','Airport Road'],
    ['Amman','Tabarbour','Tareq','Basman','Al Hashmi','Al Nuzha'],
    ['Amman','Al Yarmouk','Al Ashrafieh','Ras Al Ain','Al Qweismeh','Al Wehdat'],
    ['Amman','Sahab','Al Muwaqqar','Jawa','Al Jiza','Al Jweideh']]},
  {name:'Northern Territory', supervisor:'North District', territory:[
    ['Irbid','Irbid City','Al-Husn','University Street','Sareeh','Beit Ras'],
    ['Irbid','Ramtha','Aydoun','Kafr Yuba','Bushra','Hakama'],
    ['Jerash','Jerash City','Souf','Sakib','Balila','Al Mastaba'],
    ['Ajloun','Ajloun City','Anjara','Kufranjah','Sakhrah','Ain Janna']]},
  {name:'Zarqa & Mafraq', supervisor:'East District', territory:[
    ['Zarqa','New Zarqa','Old Zarqa','Al-Madina','Al Jabal Al Abyad','Prince Hassan District'],
    ['Zarqa','Russeifa','Jabal Al Amir Faisal','Awajan','Al Yajouz','Al Hashemiyah'],
    ['Zarqa','Azraq','Birayn','Al Duleil','Al Sukhna','Al Jneneh'],
    ['Mafraq','Mafraq City','Balama','Rehab','Umm Al Jimal','Manshiyat Bani Hasan']]},
  {name:'Balqa & Madaba', supervisor:'East District', territory:[
    ['Balqa','Salt City','Fuheis','Mahis','Allan','Yarqa'],
    ['Balqa','Deir Alla','South Shuna','Al Arda','Al Subayhi','Ain Al Basha'],
    ['Madaba','Madaba City','Mleih','Dhiban','Maain','Al Faisaliah'],
    ['Madaba','Madaba City','Jalul','Al Areed','Libb','Al Jurayna']]},
  {name:'Southern Territory', supervisor:'South District', territory:[
    ['Karak','Karak City','Muta','Al Mazar Al Janubi','Ayy','Al Qasr'],
    ['Tafilah','Tafilah City','Busaira','Al Hasa','Al Ais','Dana'],
    ["Ma'an","Ma'an City",'Wadi Musa','Shoubak','Al Jafr','Al Husseiniyah'],
    ['Aqaba','Aqaba City','Al Shalalah','Al Rashidiyah','Quweira','Al Disah']]}
];

// These labels are aligned one-for-one with the existing territory rows.
const arabicTerritories=[
 ['الجاردنز','الشميساني','تلاع العلي','خلدا','العبدلي'],
 ['الصويفية','ام اذينة','دير غبار','الدوار السابع','جبل عمان'],
 ['خلدا','دابوق','ام السماق','الكرسي','البيادر'],
 ['الرابية','الجبيهة','المدينة الرياضية','ابو نصير','صويلح'],
 ['مرج الحمام','ناعور','البنيات','اليادودة','طريق المطار'],
 ['طبربور','طارق','بسمان','الهاشمي','النزهة'],
 ['اليرموك','الاشرفية','راس العين','القويسمة','الوحدات'],
 ['سحاب','الموقر','جاوا','الجيزة','الجويدة'],
 ['مدينة اربد','الحصن','شارع الجامعة','الصريح','بيت راس'],
 ['الرمثا','ايدون','كفر يوبا','بشرى','حكما'],
 ['مدينة جرش','سوف','ساكب','بليلا','المصطبة'],
 ['مدينة عجلون','عنجرة','كفرنجة','صخرة','عين جنا'],
 ['الزرقاء الجديدة','الزرقاء القديمة','المدينة','الجبل الابيض','حي الامير حسن'],
 ['الرصيفة','جبل الامير فيصل','عوجان','ياجوز','الهاشمية'],
 ['الازرق','بيرين','الضليل','السخنة','الجنينة'],
 ['مدينة المفرق','بلعما','رحاب','ام الجمال','منشية بني حسن'],
 ['مدينة السلط','الفحيص','ماحص','علان','يرقا'],
 ['دير علا','الشونة الجنوبية','العارضة','الصبيحي','عين الباشا'],
 ['مدينة مادبا','مليح','ذيبان','ماعين','الفيصلية'],
 ['مدينة مادبا','جلول','العريض','لب','الجرينة'],
 ['مدينة الكرك','مؤتة','المزار الجنوبي','عي','القصر'],
 ['مدينة الطفيلة','بصيرا','الحسا','العيص','ضانا'],
 ['مدينة معان','وادي موسى','الشوبك','الجفر','الحسينية'],
 ['مدينة العقبة','الشلالة','الراشدية','القويرة','الديسة']
];
const monthShape = [.89,.9,1.01,1.08,1.14,1.15,1.17,1.10,.98,.94,.97,1.06];
const dayCounts = [31,28,31,30,31,30,31,31,30,31,30,31];

const round3 = n => Math.round(n * 1000) / 1000;
const pad = (n, width = 2) => String(n).padStart(width, '0');

function prng(seed){
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const take = (list,rng) => list[Math.floor(rng()*list.length)];
function picker(items, weight){
  let total = 0;
  const breakpoints = items.map((item,i)=>total+=weight(item,i));
  return rng=>{
    const draw=rng()*total;
    let low=0,high=breakpoints.length-1;
    while(low<high){const mid=(low+high)>>>1;if(draw<breakpoints[mid])high=mid;else low=mid+1}
    return items[low];
  };
}

function productSeason(product,m){
  const patterns={
    glow:[.81,.88,1.01,1.10,1.15,1.19,1.21,1.16,1,.93,.98,1.07],
    firm:[.94,.92,1.01,1.02,.95,.92,.98,1.01,1.09,1.15,1.22,1.21],
    cream:[1.40,1.29,1.15,.98,.88,.78,.79,.83,.97,1.15,1.24,1.37],
    eye:[.98,.97,1.05,1,1.03,1.03,.98,1.02,1.06,1.04,1.06,1.18],
    foam:[1.03,1.01,1,1.04,1.03,1.05,1.07,1.02,1.01,1.04,1.02,1.10]
  };
  return patterns[product.id][m];
}

export function generateDataset(names){
  // Demo net trade prices are deliberately distinct from store list prices.
  const demoRates={glow:19.50,firm:22.25,cream:15.10,eye:3.95,foam:12.30};
  const products=catalog.map(({id,name,category,unit})=>({id,name,category,unit,price:demoRates[id]}));
  const reps=geography.flatMap((team,t)=>team.territory.map((_area,j)=>({
    id:'NE-'+pad(t*4+j+1),name:members[t][j],team:team.name,supervisor:team.supervisor
  })));
  const customers=reps.flatMap((rep,ri)=>{
    const [governorate,...areas]=geography[Math.floor(ri/4)].territory[ri%4];
    return Array.from({length:PER_REP},(_,j)=>{
      const idx=ri*PER_REP+j;
      const areaIndex=ri===0?(j<10?0:1+Math.floor((j-10)/3)):j%areas.length;
      const area=areas[areaIndex], areaAr=arabicTerritories[ri][areaIndex];
      return {id:'NX-'+pad(idx+1,4),name:accountName(idx,area,areaAr),area,areaAr,governorate,segment:j%10<2?'A':j%10<6?'B':'C',repId:rep.id};
    });
  });
  const rows=[],targets=[];
  const heroProduct=products.findIndex(p=>p.id==='glow');
  const promoProduct=products.findIndex(p=>p.id==='cream');
  const repNumber=new Map(reps.map((r,i)=>[r.id,i]));
  const productNumber=new Map(products.map((p,i)=>[p.id,i]));
  for(const year of [2025,2026]){
    const random=prng(0x19572231+year);
    const productBase=products.map((p,i)=>[1.16,.84,.98,.71,1.06][i]+((i===heroProduct||i===promoProduct)&&year===2026?.035:0));
    const annualTotals=Array.from({length:reps.length},()=>new Float64Array(products.length));
    const yearStart=rows.length;
    const repPick=picker(reps.map((_,i)=>i),(ri)=>[1.37,1.06,1.12,.91,.92,.67][Math.floor(ri/4)]*(.81+(ri%4)*.15));
    const weightSum=monthShape.reduce((a,b)=>a+b,0);
    // Some accounts buy regularly, some are dormant, and a smaller group
    // intentionally churns year over year. Never use real customer records.
    const allowed=customers.map((customer,i)=>{
      if(i<10)return year===2025||i<4;
      return ((i * 17 + year * 31) % 100) >= (customer.segment==='A'?3:customer.segment==='B'?7:15);
    });
    for(let m=0;m<12;m++){
      const monthKey=year+'-'+pad(m+1)+'-';
      const count=m===11?ROWS_PER_YEAR-(rows.length-yearStart):Math.round(ROWS_PER_YEAR*monthShape[m]/weightSum);
      const datePool=Array.from({length:dayCounts[m]},(_,n)=>monthKey+pad(n+1));
      const priceShift=year===2026?1.055:1;
      const byRep=Array.from({length:reps.length},(_,ri)=>{
        const group=Math.floor(ri/4);
        return picker(products,(product,pi)=>productBase[pi]*productSeason(product,m)*(product.unit==='routine'?[1.17,.96,.96,.8,1.09,1.06][group]:[.91,1.1,1.05,1.18,.93,.96][group]));
      });
      const byCustomer=reps.map((_,ri)=>{
        const offset=ri*PER_REP;
        let choices=customers.slice(offset,offset+PER_REP).filter((_c,j)=>allowed[offset+j]&&(ri===0&&j<4||((offset+j)*23+(m+1)*29+year)%100>=(m===11?14:22)));
        if(!choices.length)choices=customers.slice(offset,offset+PER_REP).filter((_c,j)=>allowed[offset+j]);
        return picker(choices,c=>c.segment==='A'?2.4:c.segment==='B'?1.28:.65);
      });
      const previousSales=[];
      for(let line=0;line<count;line++){
        let ri,customer,product,date;
        // Stable, discoverable story: the representative and supervisor can
        // both drill into the same four active and six uncovered Gardens accounts.
        if(m===11&&line<4){
          ri=0;customer=customers[line];product=products[heroProduct];date=datePool[line+1];
        }else{
          ri=repPick(random);customer=byCustomer[ri](random);product=byRep[ri](random);date=take(datePool,random);
        }
        let units,value,bonus=0;
        if(line>=4&&previousSales.length&&random()<.026){
          const origin=take(previousSales,random);
          ri=repNumber.get(origin.repId);
          customer=customers[Number(origin.customerId.slice(3))-1];
          product=products[productNumber.get(origin.productId)];
          date=date<origin.date?origin.date:date;
          units=-Math.max(1,Math.floor(origin.units*(.12+random()*.55)));
          value=round3(origin.value/origin.units*units);
        }else{
          const demand=(year===2026?1.08:1)*(Math.floor(ri / 4) === 5 ? .89 : 1);
          // Sample campaigns and wholesale replenishment create varied buying patterns.
          const campaign=((m===3||m===9)&&ri%4===0&&(product.id==='glow'||product.id==='cream'));
          const bulk=random()<.055;
          const tier=customer.segment==='A'?1.21:customer.segment==='B'?1:.74;
          units=Math.max(1,Math.round((2+Math.pow(random(),1.61)*16)*tier*demand*(campaign?1.24:1)*(bulk?2.75:1)));
          bonus=units>=5&&random()<.30?Math.floor(units*(.11+.26*random())):0;
          value=round3(units*product.price*priceShift*(.88+random()*.15));
        }
        const row={date,year,productId:product.id,customerId:customer.id,repId:reps[ri].id,value,units,bonus};
        rows.push(row);
        annualTotals[ri][productNumber.get(product.id)]+=value;
        if(units>0)previousSales.push(row);
      }
    }
    for(let ri=0;ri<reps.length;ri++){
      const group=Math.floor(ri/4);
      // The Southern Territory has a visibly ambitious demo target, so
      // managers have a useful coaching scenario rather than identical KPIs.
      const expectedAchievement=[1.07,1.01,.98,.94,1.04,.75][group] + (ri%4-.8)*.016;
      for(let pi=0;pi<products.length;pi++){
        const product=products[pi],monthlyWeights=monthShape.map((weight,i)=>weight*productSeason(product,i));
        const sum=monthlyWeights.reduce((a,b)=>a+b,0);
        const annualTarget=Math.max(90,annualTotals[ri][pi]/expectedAchievement);
        for(let mi=0;mi<12;mi++){
          targets.push({year,month:mi+1,repId:reps[ri].id,productId:product.id,value:round3(annualTarget*monthlyWeights[mi]/sum)});
        }
      }
    }
  }
  return consolidateTeam({products,customers,reps,rows,targets,asOf:AS_OF},names);
}

export {loadLiveDataset} from "./nex-live-data.mjs?v=2027010208";
