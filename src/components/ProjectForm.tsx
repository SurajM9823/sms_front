import {get,Directory} from '../api/workspace';
import React from 'react';
import {useWorkspace} from '../context/WorkspaceContext';
import {inputBaseClass, textareaBaseClass} from './ui/FormControls';
import {SearchSelect} from './ui/SearchSelect';
import {SiteLocationPicker} from './SiteLocationPicker';
import type {OrganizationOptions} from './OrganizationSwitcher';
import {useAuth} from '../context/AuthContext';

export const statuses=['Planned','Active','On Hold','Completed','Cancelled'];
export type Catalog={types:{id:number;name:string}[];stages:{id:number;name:string}[];units?:string[];interest_categories?:string[]};
export const emptyProject={organization:'',customer:'',branch:'',name:'',project_type:'',stage:'',site_address:'',interested_materials:'',expected_quantity:'',quantity_unit:'',estimated_value:'',currency:'NPR',expected_completion:'',status:'Planned',notes:'',assigned_employee:'',company_name:'',company_address:'',company_contact:'',company_phone:'',company_email:'',consultant_name:'',consultant_organization:'',consultant_address:'',consultant_contact:'',consultant_phone:'',consultant_email:'',contractor_name:'',contractor_organization:'',contractor_address:'',contractor_contact:'',contractor_phone:'',contractor_email:''};
export type ProjectFields=typeof emptyProject;
export function projectPayload(f:ProjectFields){const contacts=(prefix:string)=>({name:f[`${prefix}_name` as keyof ProjectFields],organization_name:f[`${prefix}_organization` as keyof ProjectFields]||f[`${prefix}_contact` as keyof ProjectFields],address:f[`${prefix}_address` as keyof ProjectFields],mobile:f[`${prefix}_phone` as keyof ProjectFields],email:f[`${prefix}_email` as keyof ProjectFields],notes:''});return {...f,project_contacts:{company:contacts('company'),consultant:contacts('consultant'),contractor:contacts('contractor')},...Object.fromEntries(['organization','customer','branch','project_type','stage','assigned_employee'].map(key=>[key,f[key as keyof ProjectFields]?Number(f[key as keyof ProjectFields]):null])),interested_materials:f.interested_materials.split(/[,\n]/).map(x=>x.trim()).filter(Boolean)};}
export function ProjectForm({value:f,onChange:set,catalog,customers}:{value:ProjectFields;onChange:(f:ProjectFields)=>void;catalog:Catalog;customers:{id:number;name:string;mobile:string}[]}){
 const w=useWorkspace();
 const {selectOrganization}=useAuth();
 const [organizations,setOrganizations]=React.useState<{id:number;name:string}[]>([]);
 React.useEffect(()=>{get<OrganizationOptions>('organizations').then(result=>setOrganizations(result.organizations||[])).catch(()=>setOrganizations([]));},[]);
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
   <label className="block text-[12.5px] font-medium text-slate-700">Company / Organization<select aria-label="Company / Organization" className={inputBaseClass} value={w.data?.organization?.id||''} onChange={e=>{const id=Number(e.target.value);if(id&&id!==w.data?.organization?.id)void selectOrganization(id,window.location.pathname+window.location.search);}} disabled={organizations.length===0}><option value={w.data?.organization?.id||''}>Current organization{w.data?.organization?.name?` (${w.data.organization.name})`:''}</option>{organizations.filter(org=>org.id!==w.data?.organization?.id).map(org=><option key={org.id} value={org.id}>{org.name}</option>)}</select></label>
   <SearchSelect label="Customer" required value={f.customer} onChange={customer=>set({...f,customer})} options={customers.map(c=>({id:c.id,name:c.name,detail:c.mobile}))}/>
   {select('branch','Branch',w.data?.branches.filter(b=>b.status!=='Inactive')||[],true)}
   <SearchSelect label="Assigned employee" value={f.assigned_employee} onChange={assigned_employee=>set({...f,assigned_employee})} options={w.data?.employees.filter(e=>String(e.branch_id)===f.branch&&e.status==='Active').map(e=>({id:e.id,name:e.name}))||[]}/>
   {select('project_type','Project type',catalog.types)}
   {select('stage','Phase',catalog.stages)}
   {select('status','Status',statuses.map(s=>({id:s,name:s})),true)}
   <SiteLocationPicker label="Site address" value={{location:f.site_address,latitude:'',longitude:''}} onChange={selection=>set({...f,site_address:selection.location})}/>
   {field('expected_quantity','Expected quantity')}
   <label className="block text-[12.5px] font-medium text-slate-700">Quantity unit<input aria-label="Quantity unit" className={inputBaseClass} list="project-quantity-units" maxLength={200} value={f.quantity_unit} onChange={e=>set({...f,quantity_unit:e.target.value})}/><datalist id="project-quantity-units">{catalog.units?.map(unit=><option key={unit} value={unit}/>)}</datalist><span className="text-xs text-slate-500">Choose a saved unit or type a new one, e.g. BHK, rooms, plot area.</span></label>
   <label className="block text-[12.5px] font-medium text-slate-700 sm:col-span-2">Interest items / categories<input aria-label="Interest items / categories" className={inputBaseClass} value={f.interested_materials} onChange={e=>set({...f,interested_materials:e.target.value})} placeholder="Type custom categories, separated by commas"/><select aria-label="Add interest category" className={inputBaseClass} value="" onChange={e=>{if(e.target.value)set({...f,interested_materials:[...new Set([...f.interested_materials.split(',').map(x=>x.trim()).filter(Boolean),e.target.value])].join(', ')})}}><option value="">Add an item category</option>{catalog.interest_categories?.map(name=><option key={name}>{name}</option>)}</select><span className="text-xs text-slate-500">Custom categories are saved with the project and available next time.</span></label>
   {field('estimated_value','Estimated value','number')}
   {field('currency','Currency','text',true)}
   {field('expected_completion','Expected completion date','date')}
   {(['company','consultant','contractor'] as const).map((prefix,index)=><fieldset key={prefix} className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 rounded border border-slate-200 p-3"><legend className="px-1 text-xs font-semibold text-slate-700">{['Company Details','Consultant Details','Contractor Details'][index]}</legend>{(['name','organization','address','contact','phone','email'] as const).map(part=><label key={part} className="block text-xs font-medium capitalize text-slate-700">{part.replaceAll('_',' ')}<input aria-label={`${prefix} ${part}`} className={inputBaseClass} type={part==='email'?'email':'text'} value={f[`${prefix}_${part}` as keyof ProjectFields]} onChange={e=>set({...f,[`${prefix}_${part}`]:e.target.value})}/></label>)}</fieldset>)}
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
