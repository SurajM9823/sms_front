import {get, Directory} from '../api/workspace';
import {projectCustomers} from '../components/ProjectForm';
import React, {useState, useEffect} from 'react';
import {useWorkspace} from '../context/WorkspaceContext';
import {visitUrl} from '../navigation';
import {PageHeader} from '../components/ui/PageHeader';
import {Button} from '../components/ui/Button';
import {useDirectory, LiveTable, ServerPagination, TextField, ExportActions, Notice} from '../components/WorkspaceUI';
import {Choice, workStatuses} from './WorkPage';

interface Visit {id:number;customer:{id:number;name:string;mobile:string};branch:string;type:string;occurred_at:string;recorded_by:string;work_id:number|null;project:string;employee:string;location:string;status:string;outcome:string;next_action:string;next_date:string}
export function SiteVisitsPage(){
  const workspace=useWorkspace();const[filters,setFilters]=useState({search:'',branch:'',employee:'',project:'',status:'',customer:'',from:'',to:''}),[page,setPage]=useState(1),[size,setSize]=useState(15);
  const [lookupError,setLookupError]=useState('');
  const [projects,setProjects]=useState<{id:number;name:string}[]>([]),[customers,setCustomers]=useState<{id:number;name:string;mobile:string}[]>([]);
  useEffect(()=>{let active=true;async function load(){const all:{id:number;name:string}[]=[];let page=1,total=1;do{const data=await get<Directory<{id:number;name:string}>>('projects',{page,page_size:100});all.push(...data.results);total=data.total_pages;page++}while(page<=total);const customers=await projectCustomers();if(active){setProjects(all);setCustomers(customers)}}load().catch(e=>{if(active)setLookupError(e.message)});return()=>{active=false}},[]);
  const directory=useDirectory<Visit>('site-visits',{...filters,page,page_size:size});
  const filter=(key:string,value:string)=>{setFilters(x=>({...x,[key]:value}));setPage(1)};
  return <div className="space-y-4"><PageHeader title="Site visit reports" description="Actual site visits and measurements, including existing CRM activities. Report dates use the actual visit time." actions={<Button variant="primary" onClick={()=>visitUrl('/work')}>Plan / record a visit</Button>}/>
    <div className="bg-white border rounded p-4 grid md:grid-cols-4 gap-3"><TextField label="Search visits" value={filters.search} onChange={v=>filter('search',v)}/><TextField label="Visit from" type="date" value={filters.from} onChange={v=>filter('from',v)}/><TextField label="Visit to" type="date" value={filters.to} onChange={v=>filter('to',v)}/><Choice label="Branch" value={filters.branch} onChange={v=>filter('branch',v)} options={workspace.data?.branches||[]}/><Choice label="Employee" value={filters.employee} onChange={v=>filter('employee',v)} options={workspace.data?.employees||[]}/><Choice label="Review status" value={filters.status} onChange={v=>filter('status',v)} options={[...workStatuses,'Recorded activity'].map(name=>({id:name,name}))}/><Choice label="Project" value={filters.project} onChange={v=>filter('project',v)} options={projects}/><Choice label="Customer" value={filters.customer} onChange={v=>filter('customer',v)} options={customers.map(c=>({id:c.id,name:`${c.name} - ${c.mobile}`}))}/></div>
    <Notice error={lookupError}/><ExportActions path="site-visits" query={filters}/><p>{directory.data.count} recorded visits / measurements</p>
    <LiveTable rows={directory.data.results} loading={directory.loading} error={directory.error} columns={[
      {label:'Visit',cell:r=><>{new Date(r.occurred_at).toLocaleString()}<p>{r.type}</p>{r.work_id&&<Button size="sm" onClick={()=>visitUrl(`/work/${r.work_id}`)}>Open work</Button>}</>},
      {label:'Customer / project',cell:r=><>{r.customer.name}<p>{r.customer.mobile}</p><p>{r.project}</p></>},
      {label:'Employee / branch',cell:r=><>{r.employee}<p>{r.branch}</p></>},{label:'Location',cell:r=>r.location},
      {label:'Status',cell:r=>r.status},{label:'Outcome',cell:r=>r.outcome},{label:'Next action',cell:r=><>{r.next_action}<p>{r.next_date}</p></>}
    ]}/><ServerPagination data={directory.data} setPage={setPage} setSize={setSize}/>
  </div>;
}
