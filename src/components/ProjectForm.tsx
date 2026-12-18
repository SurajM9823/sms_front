import {get,Directory} from '../api/workspace';
import React from 'react';
import {useWorkspace} from '../context/WorkspaceContext';
import {inputBaseClass, textareaBaseClass} from './ui/FormControls';
import {CreatableMultiSelect} from './ui/CreatableMultiSelect';
import {Button} from './ui/Button';
import {SearchSelect} from './ui/SearchSelect';
import {SiteLocationPicker} from './SiteLocationPicker';
import type {OrganizationOptions} from './OrganizationSwitcher';
import {useAuth} from '../context/AuthContext';

export const statuses=['Planned','Active','On Hold','Completed','Cancelled'];
export type Catalog={types:{id:number;name:string}[];stages:{id:number;name:string}[];units?:string[];interest_categories?:string[]};
export type ExpectedItem={name:string;quantity:string;unit:string};
export const emptyExpectedItem=():ExpectedItem=>({name:'',quantity:'',unit:''});
export const emptyProject={organization:'',customer:'',branch:'',name:'',project_type:'',stage:'',site_address:'',interested_materials:[] as string[],expected_items:[] as ExpectedItem[],expected_quantity:'',quantity_unit:'',estimated_value:'',currency:'NPR',expected_completion:'',status:'Planned',notes:'',assigned_employee:'',company_name:'',company_address:'',company_contact:'',company_phone:'',company_email:'',consultant_name:'',consultant_organization:'',consultant_address:'',consultant_contact:'',consultant_phone:'',consultant_email:'',contractor_name:'',contractor_organization:'',contractor_address:'',contractor_contact:'',contractor_phone:'',contractor_email:''};
export type ProjectFields=typeof emptyProject;
type StringField=Exclude<keyof ProjectFields,'expected_items'|'interested_materials'>;
export function expectedItemsText(p:{expected_items?:ExpectedItem[];expected_quantity?:string|null;quantity_unit?:string}){return p.expected_items?.length?p.expected_items.map(item=>`${item.name}: ${item.quantity} ${item.unit}`).join('\n'):[p.expected_quantity,p.quantity_unit].filter(Boolean).join(' ')}
export function projectPayload(f:ProjectFields){const contacts=(prefix:string)=>({name:f[`${prefix}_name` as StringField],organization_name:f[`${prefix}_organization` as StringField]||f[`${prefix}_contact` as StringField],address:f[`${prefix}_address` as StringField],mobile:f[`${prefix}_phone` as StringField],email:f[`${prefix}_email` as StringField],notes:''});return {...f,project_contacts:{company:contacts('company'),consultant:contacts('consultant'),contractor:contacts('contractor')},...Object.fromEntries(['organization','customer','branch','project_type','stage','assigned_employee'].map(key=>[key,f[key as StringField]?Number(f[key as StringField]):null])),expected_quantity:'',quantity_unit:'',expected_items:f.expected_items.filter(item=>item.name.trim()||item.quantity.trim()||item.unit.trim()),interested_materials:f.interested_materials};}
export function ProjectForm({value:f,onChange:set,catalog,customers}:{value:ProjectFields;onChange:(f:ProjectFields)=>void;catalog:Catalog;customers:{id:number;name:string;mobile:string}[]}){
 const w=useWorkspace();
 const {selectOrganization}=useAuth();
 const [organizations,setOrganizations]=React.useState<{id:number;name:string}[]>([]);
 React.useEffect(()=>{get<OrganizationOptions>('organizations').then(result=>setOrganizations(result.organizations||[])).catch(()=>setOrganizations([]));},[]);
 const field=(key:StringField,label:string,type='text',required=false)=>(
  <label className="block text-[12.5px] font-medium text-slate-700" key={key}>
   {label}{required&&<span className="text-red-500 ml-0.5">*</span>}
   <input aria-label={label} className={inputBaseClass} type={type} required={required} min={type==='number'?0:undefined} step={type==='number'?'0.01':undefined} value={f[key]} onChange={e=>set({...f,[key]:e.target.value})}/>
  </label>
 );
 const select=(key:StringField,label:string,options:{id:number|string;name:string}[],required=false)=>(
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
   <section className="sm:col-span-2 space-y-3 rounded border border-slate-200 p-3" aria-label="Expected items">
    <h3 className="text-sm font-semibold text-slate-700">Expected items</h3>
    {(f.expected_items.length?f.expected_items:[emptyExpectedItem()]).map((item,index)=><div key={index} className="flex items-end gap-2 overflow-x-auto">
     {(['name','quantity','unit'] as const).map(key=><label key={key} className="min-w-0 flex-1 text-xs font-medium text-slate-700">{key==='name'?'Item name':key==='quantity'?'Quantity':'Unit'}<input aria-label={`Expected item ${key} ${index+1}`} className={inputBaseClass} maxLength={key==='unit'?200:300} list={key==='unit'?'project-quantity-units':undefined} required={Boolean(item.name||item.quantity||item.unit)} value={item[key]} onChange={e=>{const items=f.expected_items.length?[...f.expected_items]:[emptyExpectedItem()];items[index]={...item,[key]:e.target.value};set({...f,expected_items:items})}}/></label>)}
     <Button size="sm" aria-label={`Remove expected item ${index+1}`} onClick={()=>set({...f,expected_items:f.expected_items.filter((_,i)=>i!==index)})}>Remove</Button>
    </div>)}
    <datalist id="project-quantity-units">{[...new Set([...(catalog.units||[]),...f.expected_items.map(item=>item.unit).filter(Boolean)])].map(unit=><option key={unit} value={unit}/>)}</datalist>
    <Button size="sm" onClick={()=>set({...f,expected_items:[...(f.expected_items.length?f.expected_items:[emptyExpectedItem()]),emptyExpectedItem()]})}>Add expected item</Button>
   </section>
   <div className="sm:col-span-2"><CreatableMultiSelect label="Interested items" value={f.interested_materials} options={catalog.interest_categories||[]} onChange={interested_materials=>set({...f,interested_materials})}/></div>
   {field('estimated_value','Estimated value','number')}
   {field('currency','Currency','text',true)}
   {field('expected_completion','Expected completion date','date')}
   {(['company','consultant','contractor'] as const).map((prefix,index)=><details key={prefix} className="sm:col-span-2 rounded border border-slate-200 p-3"><summary className="cursor-pointer text-xs font-semibold text-slate-700">{['Company Details','Consultant Details','Contractor Details'][index]}</summary><div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">{(['name','organization','address','contact','phone','email'] as const).map(part=><label key={part} className="block text-xs font-medium capitalize text-slate-700">{part.replaceAll('_',' ')}<input aria-label={`${prefix} ${part}`} className={inputBaseClass} type={part==='email'?'email':'text'} value={f[`${prefix}_${part}` as StringField]} onChange={e=>set({...f,[`${prefix}_${part}`]:e.target.value})}/></label>)}</div></details>)}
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
