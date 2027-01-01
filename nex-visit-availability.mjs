// Weekly preferred local (Jordan) visiting hours. These are directory preferences,
// not reservations or confirmed availability. No legacy preferred time inference.
export const visitWeekdays=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
export const visitAvailabilityTypes=new Set(['doctor','clinic','center','pharmacy']);
export const maxVisitAvailabilityRanges=7;
export function normalizeVisitAvailability(input){
 if(input===undefined||input===null)return [];
 if(!Array.isArray(input)||input.length>maxVisitAvailabilityRanges)throw Error('Enter at most 7 weekly visiting hours.');
 const isoTime=v=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
 const values=input.map(x=>{
  if(!x||typeof x!=='object'||Array.isArray(x)||!Number.isInteger(x.weekday)||x.weekday<0||x.weekday>6||!isoTime(x.from)||!isoTime(x.to)||x.from>=x.to)throw Error('Choose a weekday and a valid visiting time range (start before end).');
  return {weekday:x.weekday,from:x.from,to:x.to};
 }).sort((a,b)=>a.weekday-b.weekday||a.from.localeCompare(b.from)||a.to.localeCompare(b.to));
 if(new Set(values.map(v=>v.weekday)).size!==values.length)throw Error('Enter one visiting time range per weekday.');
 return values;
}
export function visitAvailabilityRows(entity){
 if(!visitAvailabilityTypes.has(entity?.type||'pharmacy'))return [];
 try{return normalizeVisitAvailability(entity?.visitAvailability)}catch{return []}
}
export function visitWeekdayForDate(date){
 if(typeof date!=='string'||!/^20\d\d-\d\d-\d\d$/.test(date))return null;
 const d=new Date(date+'T12:00:00Z');
 return Number.isFinite(+d)&&d.toISOString().slice(0,10)===date?d.getUTCDay():null;
}
export function visitAvailabilityForDate(entity,date){
 const weekday=visitWeekdayForDate(date);
 return weekday===null?[]:visitAvailabilityRows(entity).filter(x=>x.weekday===weekday);
}
export function visitAvailabilityText(entity){
 return visitAvailabilityRows(entity).map(x=>visitWeekdays[x.weekday]+' '+x.from+'–'+x.to).join(' · ');
}
