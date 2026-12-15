import {visitUrl} from '../navigation';
const common=['search','branch','from','to','employee','category','department'];
function shared(){const p=new URLSearchParams(window.location.search);return {search:p.get('search')||'',branch:p.get('branch')||'all',from:p.get('from')||'',to:p.get('to')||'',employee:p.get('employee')||'',category:p.get('category')||'',department:p.get('department')||''}}
export function readBillFilters(){const p=new URLSearchParams(window.location.search);return {...shared(),status:p.has('status')?p.get('status')!:'Active',sort:p.get('bill_sort')||'-date'}}
export function readItemFilters(){const p=new URLSearchParams(window.location.search);return {...shared(),sort:p.get('item_sort')||'name'}}
export function writeSalesFilter(key:string,value:string,level:'bill'|'item'){
 const p=new URLSearchParams(window.location.search),name=key==='sort'?`${level}_sort`:key;
 if(value||key==='status')p.set(name,value);else p.delete(name);
 visitUrl(window.location.pathname+(p.size?'?'+p.toString():''),true);
}
export function resetSalesFilters(){const p=new URLSearchParams(window.location.search);[...common,'status','bill_sort','item_sort','sort'].forEach(key=>p.delete(key));visitUrl(window.location.pathname+(p.size?'?'+p.toString():''),true)}
