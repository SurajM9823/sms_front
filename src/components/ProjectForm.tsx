import {get,Directory} from '../api/workspace';
import React from 'react';
import {useWorkspace} from '../context/WorkspaceContext';
import {inputBaseClass, textareaBaseClass} from './ui/FormControls';
import {SearchSelect} from './ui/SearchSelect';
import {SiteLocationPicker} from './SiteLocationPicker';

export const statuses=['Planned','Active','On Hold','Completed','Cancelled'];
export type Catalog={types:{id:number;name:string}[];stages:{id:number;name:string}[]};
export const emptyProject={customer:'',branch:'',name:'',project_type:'',stage:'',site_address:'',expected_quantity:'',quantity_unit:'',estimated_value:'',currency:'NPR',expected_completion:'',status:'Planned',notes:'',assigned_employee:''};
export type ProjectFields=typeof emptyProject;
export function projectPayload(f:ProjectFields){return {...f,...Object.fromEntries(['customer','branch','project_type','stage','assigned_employee'].map(key=>[key,f[key as keyof ProjectFields]?Number(f[key as keyof ProjectFields]):null])),interested_materials:[]};}
export function ProjectForm({value:f,onChange:set,catalog,customers}:{value:ProjectFields;onChange:(f:ProjectFields)=>void;catalog:Catalog;customers:{id:number;name:string;mobile:string}[]}){
 const w=useWorkspace();
 const field=(key:keyof ProjectFields,label:string,type='text',required=false)=>(
  <label className="block text-[12.5px] font-medium text-slate-700" key={key}>
   {label}{required&&<span className="text-red-500 ml-0.5">*</span>}
   <input aria-label={label} className={inputBaseClass} type={type} required={required} min={type==='number'?0:undefined} step={type==='number'?'0.01':undefined} value={f[key]} onChange={e=>set({...f,[key]:e.target.value})}/>
  </label>
 );
 const select=(key:keyof ProjectFields,label:string,options:{id:number|string;name:string}[],required=false)=>(
  <label className="block text-[12.5px] font-medium text-slate-700" key={key}>
   {label}{required&&<span className="text-red-500 ml-0.5">*</span>}
   <select aria-label={label} className={inputBaseClass} required={required} value={f[key]} onChange={e=>set({...f,[key]:e.target.value,...(key==='branch'?{assigned_employee:''}:{})})}>
    <option value="">Select {label.toLowerCase()}</option>
    {options.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}
   </select>
  </label>
 );
 return (
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
   {field('name','Project name','text',true)}
   <SearchSelect label="Customer" required value={f.customer} onChange={customer=>set({...f,customer})} options={customers.map(c=>({id:c.id,name:c.name,detail:c.mobile}))}/>
   {select('branch','Branch',w.data?.branches.filter(b=>b.status!=='Inactive')||[],true)}
   <SearchSelect label="Assigned employee" value={f.assigned_employee} onChange={assigned_employee=>set({...f,assigned_employee})} options={w.data?.employees.filter(e=>String(e.branch_id)===f.branch&&e.status==='Active').map(e=>({id:e.id,name:e.name}))||[]}/>
   {select('project_type','Project type',catalog.types)}
   {select('stage','Phase',catalog.stages)}
   {select('status','Status',statuses.map(s=>({id:s,name:s})),true)}
   <SiteLocationPicker label="Site address" value={{location:f.site_address,latitude:'',longitude:''}} onChange={selection=>set({...f,site_address:selection.location})}/>
   {field('expected_quantity','Expected quantity','number')}
   {field('quantity_unit','Quantity unit')}
   {field('estimated_value','Estimated value','number')}
   {field('currency','Currency','text',true)}
   {field('expected_completion','Expected completion date','date')}
   <label className="block text-xs font-medium text-slate-700 sm:col-span-2">
    Notes
    <textarea aria-label="Notes" rows={3} className={textareaBaseClass} value={f.notes} onChange={e=>set({...f,notes:e.target.value})}/>
   </label>
  </div>
 );
}

export async function projectCustomers(){
 const first=await get<Directory<{id:number;name:string;mobile:string}>>('customers',{page_size:100,status:'Active'});
 const result=[...first.results];
 for(let page=2;page<=first.total_pages;page++){const next=await get<Directory<{id:number;name:string;mobile:string}>>('customers',{page_size:100,status:'Active',page});result.push(...next.results)}
 return result;
}
