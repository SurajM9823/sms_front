import {PdfDownloadButton} from '../components/PdfDownloadButton';
import {MapLink} from '../components/MapLink';
import {get, Directory} from '../api/workspace';
import {projectCustomers} from '../components/ProjectForm';
import React, {useState, useEffect} from 'react';
import {useWorkspace} from '../context/WorkspaceContext';
import {visitUrl} from '../navigation';
import {PageHeader} from '../components/ui/PageHeader';
import {Button} from '../components/ui/Button';
import {useDirectory, LiveTable, ServerPagination, ExportActions, Notice, FilterCard, filterControlClass} from '../components/WorkspaceUI';
import {workStatuses} from './WorkPage';

interface Visit {id:number;customer:{id:number;name:string;mobile:string};branch:string;type:string;occurred_at:string;recorded_by:string;work_id:number|null;project:string;employee:string;employees?:string;categories?:string;people_met?:string;discussed?:string;latitude?:string;longitude?:string;attachments?:{id:number;name:string;caption?:string}[];location:string;status:string;outcome:string;next_action:string;next_date:string}
export function SiteVisitsPage({embedded = false}:{embedded?: boolean}){
  const workspace=useWorkspace();const[filters,setFilters]=useState({search:'',branch:'',employee:'',project:'',status:'',customer:'',from:'',to:''}),[page,setPage]=useState(1),[size,setSize]=useState(15);
  const [lookupError,setLookupError]=useState('');
  const [projects,setProjects]=useState<{id:number;name:string}[]>([]),[customers,setCustomers]=useState<{id:number;name:string;mobile:string}[]>([]);
  useEffect(()=>{let active=true;async function load(){const all:{id:number;name:string}[]=[];let page=1,total=1;do{const data=await get<Directory<{id:number;name:string}>>('projects',{page,page_size:100});all.push(...data.results);total=data.total_pages;page++}while(page<=total);const customers=await projectCustomers();if(active){setProjects(all);setCustomers(customers)}}load().catch(e=>{if(active)setLookupError(e.message)});return()=>{active=false}},[]);
  const directory=useDirectory<Visit>('site-visits',{...filters,page,page_size:size});
  const filter=(key:string,value:string)=>{setFilters(x=>({...x,[key]:value}));setPage(1)};
  return <div className="space-y-4">{!embedded && <PageHeader title="Site visit reports" description="Actual site visits and measurements, including existing CRM activities. Report dates use the actual visit time." actions={<Button variant="primary" onClick={()=>visitUrl('/work')}>Plan / record a visit</Button>}/>}
    <FilterCard summary={<span><strong className="font-semibold text-[#0F172A]">Total Visits:</strong> {directory.data.count} recorded visits / measurements</span>}>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">Search visits:</span>
        <input aria-label="Search visits" className={filterControlClass} value={filters.search} onChange={e=>filter('search',e.target.value)}/>
      </label>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">Visit from:</span>
        <input aria-label="Visit from" type="date" className={filterControlClass} value={filters.from} onChange={e=>filter('from',e.target.value)}/>
      </label>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">Visit to:</span>
        <input aria-label="Visit to" type="date" className={filterControlClass} value={filters.to} onChange={e=>filter('to',e.target.value)}/>
      </label>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">Branch:</span>
        <select aria-label="Branch" className={filterControlClass} value={filters.branch} onChange={e=>filter('branch',e.target.value)}><option value="">All / none</option>{(workspace.data?.branches||[]).map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select>
      </label>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">Employee:</span>
        <select aria-label="Employee" className={filterControlClass} value={filters.employee} onChange={e=>filter('employee',e.target.value)}><option value="">All / none</option>{(workspace.data?.employees||[]).map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select>
      </label>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">Review status:</span>
        <select aria-label="Review status" className={filterControlClass} value={filters.status} onChange={e=>filter('status',e.target.value)}><option value="">All / none</option>{[...workStatuses,'Recorded activity'].map(name=><option key={name} value={name}>{name}</option>)}</select>
      </label>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">Project:</span>
        <select aria-label="Project" className={filterControlClass} value={filters.project} onChange={e=>filter('project',e.target.value)}><option value="">All / none</option>{projects.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select>
      </label>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">Customer:</span>
        <select aria-label="Customer" className={filterControlClass} value={filters.customer} onChange={e=>filter('customer',e.target.value)}><option value="">All / none</option>{customers.map(c=><option key={c.id} value={c.id}>{`${c.name} - ${c.mobile}`}</option>)}</select>
      </label>
      <div className="inline-flex items-center gap-2 ml-auto">
        <Button size="sm" variant="secondary" onClick={()=>{setFilters({search:'',branch:'',employee:'',project:'',status:'',customer:'',from:'',to:''});setPage(1);}} className="!bg-slate-600 !text-white !border-slate-600 hover:!bg-slate-700">Clear filters</Button>
      </div>
    </FilterCard>
    <Notice error={lookupError}/><ExportActions path="site-visits" query={filters}/>
    <LiveTable rows={directory.data.results} loading={directory.loading} error={directory.error} columns={[
      {label:'Visit',cell:r=><>{new Date(r.occurred_at).toLocaleString()}<p>{r.type}</p>{r.work_id&&<Button size="sm" onClick={()=>visitUrl(`/work/${r.work_id}`)}>Open work</Button>}</>},
      {label:'Customer / project',cell:r=><>{r.customer.name}<p>{r.customer.mobile}</p><p>{r.project}</p></>},
      {label:'Employee / branch',cell:r=><>{r.employees||r.employee}<p>{r.branch}</p></>},{label:'PDF',cell:r=><PdfDownloadButton path={r.work_id?`work/${r.work_id}/pdf`:`site-visits/${r.id}/pdf`} label={`Download site visit PDF: ${r.customer.name}`} filename={`site-visit-${r.id}.pdf`}/>},{label:'Location',cell:r=><MapLink value={r.location} latitude={r.latitude} longitude={r.longitude}/>},
      {label:'Products / categories',cell:r=>r.categories||'-'},{label:'People met / phone',cell:r=>r.people_met||'-'},{label:'Discussed',cell:r=>r.discussed||'-'},{label:'Coordinates',cell:r=>r.latitude&&r.longitude?`${r.latitude}, ${r.longitude}`:'-'},{label:'Photos / documents',cell:r=><>{r.attachments?.length||0}{r.work_id&&<Button size="sm" onClick={()=>visitUrl(`/work/${r.work_id}`)}>View record / images</Button>}</>},{label:'Status',cell:r=>r.status},{label:'Outcome',cell:r=>r.outcome},{label:'Next action',cell:r=><>{r.next_action}<p>{r.next_date}</p></>}
    ]}/><ServerPagination data={directory.data} setPage={setPage} setSize={setSize}/>
  </div>;
}
