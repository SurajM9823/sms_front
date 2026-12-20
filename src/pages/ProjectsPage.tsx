import {MapLink} from '../components/MapLink';
import {useRoute, visitUrl} from '../navigation';
import React,{useEffect,useState} from 'react';
import {Eye} from 'lucide-react';
import {PageHeader} from '../components/ui/PageHeader';
import {Button} from '../components/ui/Button';
import {Drawer} from '../components/ui/Drawer';
import {get,mutate,Directory} from '../api/workspace';
import {ProjectDetail} from '../components/ProjectDetail';
import {ProjectImportExport} from '../components/ProjectImportExport';
import {ProjectForm,emptyProject,projectPayload,projectCustomers,expectedItemsText,ExpectedItem,Catalog} from '../components/ProjectForm';
import {ProjectFilters,emptyFilters} from '../components/ProjectFilters';
import {useWorkspace} from '../context/WorkspaceContext';

export type ProjectRow={id:number;name:string;customer:{id:number;name:string;mobile:string};inquiry_id:number|null;project_type:string|null;stage:string|null;status:string;estimated_value:string|null;currency:string;site_address:string;expected_completion:string|null;branch?:{id:number;name:string};assigned_employee?:{id:number;name:string}|null;expected_items?:ExpectedItem[];expected_quantity?:string|null;quantity_unit?:string;notes?:string;interested_materials?:string[];custom_form_data?:string};

export function ProjectTable({rows,onSelect}:{rows:ProjectRow[];onSelect?:(id:number)=>void}){
 const headers=['ID','Project','Customer','Linked inquiry','Type','Phase','Status','Estimate','Completion','Branch','Assigned employee','Site address','Expected items','Interested items','Notes',...(onSelect?['Action']:[])];
 return (
  <div className="bg-white border border-slate-200 rounded-[4px] overflow-x-auto">
   <table className="min-w-full text-[12.5px] border-collapse">
    <thead>
     <tr className="bg-[#0e6b6e] text-white divide-x divide-[#0a5457]">
      {headers.map(x=>(
       <th className={`px-3 py-2.5 font-medium whitespace-nowrap ${x==='Action'?'text-center':'text-left'}`} key={x}>{x}</th>
      ))}
     </tr>
    </thead>
    <tbody className="divide-y divide-slate-200">
     {rows.map(r=>(
      <tr key={r.id} onClick={()=>onSelect?.(r.id)} className="divide-x divide-slate-200 hover:bg-slate-50/80 cursor-pointer transition-colors">
       <td className="px-3 py-2.5 tabular-nums text-slate-600 whitespace-nowrap">{r.id}</td>
       <td className="px-3 py-2.5">
        {onSelect?(
         <button type="button" className="text-[#0e6b6e] hover:underline font-medium text-left" onClick={e=>{e.stopPropagation();onSelect(r.id)}}>{r.name}</button>
        ):(
         <span className="font-medium text-[#0F172A]">{r.name}</span>
        )}
        <div className="text-[11.5px] text-slate-500"><MapLink value={r.site_address}/></div>
       </td>
       <td className="px-3 py-2.5">
        <div className="text-[#0F172A]">{r.customer.name}</div>
        <div className="text-[11.5px] text-slate-500 tabular-nums">{r.customer.mobile}</div>
       </td>
       <td className="px-3 py-2.5 whitespace-nowrap">{r.inquiry_id?<button type="button" className="text-[#0e6b6e] hover:underline" onClick={e=>{e.stopPropagation();visitUrl(`/customers/${r.customer.id}/inquiries`)}}>Inquiry #{r.inquiry_id}</button>:'-'}</td>
       <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">{r.project_type||'-'}</td>
       <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">{r.stage||'-'}</td>
       <td className="px-3 py-2.5 font-medium uppercase text-[11.5px] tracking-wide text-slate-700 whitespace-nowrap">{r.status}</td>
       <td className="px-3 py-2.5 tabular-nums text-slate-800 whitespace-nowrap">{r.estimated_value?`${r.currency} ${r.estimated_value}`:'-'}</td>
       <td className="px-3 py-2.5 tabular-nums text-slate-600 whitespace-nowrap">{r.expected_completion||'-'}</td>
       <td className="px-3 py-2.5 text-xs">{r.branch?.name||'-'}</td>
       <td className="px-3 py-2.5 text-xs">{r.assigned_employee?.name||'-'}</td>
       <td className="px-3 py-2.5 text-xs"><MapLink value={r.site_address}/></td>
       <td className="px-3 py-2.5 text-xs whitespace-pre-wrap">{expectedItemsText(r)||'-'}</td>
       <td className="px-3 py-2.5 text-xs">{r.interested_materials?.join(', ')||'-'}</td>
       <td className="px-3 py-2.5 text-xs whitespace-pre-wrap">{r.notes||'-'}</td>
       {onSelect&&(
        <td className="px-3 py-2.5 text-center whitespace-nowrap">
         <button
          type="button"
          title="View project"
          aria-label={`View ${r.name}`}
          onClick={e=>{e.stopPropagation();onSelect(r.id)}}
          className="inline-flex items-center justify-center p-1.5 rounded text-[#0e6b6e] hover:bg-teal-50 transition-colors"
         >
          <Eye className="w-4 h-4"/>
         </button>
        </td>
       )}
      </tr>
     ))}
     {!rows.length&&(
      <tr>
       <td colSpan={headers.length} className="p-8 text-center text-slate-500">No projects found.</td>
      </tr>
     )}
    </tbody>
   </table>
  </div>
 );
}

export function ProjectsPage(){
 const route=useRoute();
 const detail=route.projectId??null;
 const setDetail=(id:number)=>visitUrl(`/projects/${id}`);
 const w=useWorkspace();
 const[data,setData]=useState<Directory<ProjectRow>|null>(null);
 const[customers,setCustomers]=useState<{id:number;name:string;mobile:string}[]>([]);
 const[catalog,setCatalog]=useState<Catalog>({types:[],stages:[]});
 const[filters,setFilters]=useState(emptyFilters);
 const[page,setPage]=useState(1);
 const[pageSize,setPageSize]=useState(15);
 const[open,setOpen]=useState(false);
 const[error,setError]=useState('');
 const[success,setSuccess]=useState('');
 const[busy,setBusy]=useState(false);
 const[f,setF]=useState(emptyProject);

 const load=async()=>{
  try{
   setError('');
   setData(await get<Directory<ProjectRow>>('projects',{...filters,page,page_size:pageSize}));
  }catch(e){
   setError((e as Error).message);
   setData(null);
  }
 };

 useEffect(()=>{void load()},[filters,page,pageSize]);
 useEffect(()=>{Promise.all([projectCustomers(),get<Catalog>('project-catalogs')]).then(([c,k])=>{setCustomers(c);setCatalog(k)}).catch(e=>setError(e.message))},[]);

 const save=async(e:React.FormEvent)=>{
  e.preventDefault();
  setBusy(true);
  setError('');
  try{
   await mutate('projects',projectPayload(f));
   setOpen(false);
   setSuccess('Project saved.');
   get<Catalog>('project-catalogs').then(setCatalog).catch(()=>{});
   void load();
  }catch(e){
   setError((e as Error).message);
  }finally{
   setBusy(false);
  }
 };

 if(detail!==null)return <ProjectDetail id={detail} onClose={()=>{visitUrl('/projects');void load()}}/>;

 const rows=data?.results||[];
 const statusCount=(status:string)=>rows.filter(r=>r.status===status).length;

 return (
  <div className="space-y-4">
   <PageHeader
    title="Projects"
    actions={
     <Button
      variant="primary"
      onClick={()=>{
       setF({...emptyProject,branch:String(w.data?.branches.find(b=>b.status!=='Inactive')?.id||'')});
       setError('');
       setOpen(true);
      }}
     >
      Add project
     </Button>
    }
   />

   <ProjectFilters
    value={filters}
    onChange={x=>{setPage(1);setFilters(x)}}
    catalog={catalog}
    actions={<ProjectImportExport filters={filters} onDone={()=>{void load();get<Catalog>('project-catalogs').then(setCatalog).catch(()=>{});projectCustomers().then(setCustomers).catch(()=>{})}}/>}
    summary={data?(
     <>
      <span><strong className="font-semibold text-[#0F172A]">Total Projects:</strong> {data.count}</span>
      <span><strong className="font-semibold text-[#0F172A]">Planned:</strong> {statusCount('Planned')}</span>
      <span><strong className="font-semibold text-[#0F172A]">Active:</strong> {statusCount('Active')}</span>
      <span><strong className="font-semibold text-[#0F172A]">On Hold:</strong> {statusCount('On Hold')}</span>
      <span><strong className="font-semibold text-[#0F172A]">Completed:</strong> {statusCount('Completed')}</span>
     </>
    ):undefined}
   />

   {error&&<p role="alert" className="p-3 bg-red-50 border border-red-200 rounded text-red-700 text-sm">{error}</p>}
   {success&&<p role="status" className="p-3 bg-green-50 border border-green-200 rounded text-green-800 text-sm">{success}</p>}

   <div className="flex flex-wrap items-center justify-between gap-3">
    <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
     <span>Show</span>
     <select
      aria-label="Entries per page"
      className="h-8 rounded-[4px] border border-slate-300 bg-white px-2 text-[12.5px] text-[#0F172A]"
      value={pageSize}
      onChange={e=>{setPageSize(Number(e.target.value));setPage(1)}}
     >
      {[15,30,50,100].map(n=><option key={n} value={n}>{n}</option>)}
     </select>
     <span>entries</span>
    </label>

    <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
     <span>Search:</span>
     <input
      aria-label="Search"
      type="search"
      className="h-8 w-56 rounded-[4px] border border-slate-300 bg-white px-2.5 text-[12.5px] text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0e6b6e]/20 focus:border-[#0e6b6e]"
      placeholder="Project, customer or mobile"
      value={filters.search}
      onChange={e=>{setPage(1);setFilters({...filters,search:e.target.value})}}
     />
    </label>
   </div>

   {data&&(
    <>
     <ProjectTable rows={data.results} onSelect={setDetail}/>
     <div className="flex flex-wrap justify-between items-center gap-3 text-[12.5px] text-slate-600">
      <span>{data.count} projects · Page {data.page} of {data.total_pages||1}</span>
      <div className="flex gap-2">
       <Button size="sm" variant="secondary" disabled={page<=1} onClick={()=>setPage(page-1)}>Previous</Button>
       <Button size="sm" variant="secondary" disabled={page>=data.total_pages} onClick={()=>setPage(page+1)}>Next</Button>
      </div>
     </div>
    </>
   )}

   <Drawer open={open} onClose={()=>!busy&&setOpen(false)} title="Add project" widthClass="max-w-2xl">
    <form onSubmit={save} className="space-y-5">
     {error&&<p role="alert" className="p-3 bg-red-50 border border-red-200 rounded text-red-700 text-xs">{error}</p>}
     <ProjectForm value={f} onChange={setF} catalog={catalog} customers={customers}/>
     <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
      <Button disabled={busy} variant="secondary" onClick={()=>setOpen(false)}>Cancel</Button>
      <Button disabled={busy} type="submit" variant="primary">{busy?'Saving...':'Save project'}</Button>
     </div>
    </form>
   </Drawer>
  </div>
 );
}
