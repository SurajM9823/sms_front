import React,{useEffect,useState} from 'react';
import {Directory,get} from '../api/workspace';
import {useWorkspace} from '../context/WorkspaceContext';
import {useAuth} from '../context/AuthContext';
import {useRoute,visitUrl} from '../navigation';
import {PageHeader} from '../components/ui/PageHeader';
import {Button} from '../components/ui/Button';
import {FilterCard,TextField,SelectField,LiveTable,ServerPagination,ExportActions,Notice,filterControlClass} from '../components/WorkspaceUI';

type Cell=string|number|null;
interface PerformanceRow {id:number;[key:string]:Cell|Record<string,Cell>|undefined;previous?:Record<string,Cell>}
interface Column {key:string;label:string}
interface Performance extends Directory<PerformanceRow>{columns:Column[];totals?:Record<string,Cell>;previous_period?:{from:string;to:string;totals:Record<string,Cell>}|null;definitions?:Record<string,string>;period:{from:string;to:string};as_of:string;employee?:string;metric_label?:string;date_basis:string;metric_labels?:Record<string,string>}
const groups=[['overview','Overview'],['inquiries','Inquiries'],['followups','Follow-ups'],['work','Visits and tasks'],['sales-projects','Sales and projects'],['reports','Daily and field reports'],['all','All metrics']];
function today(){const parts=new Intl.DateTimeFormat('en',{timeZone:'Asia/Kathmandu',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const part=(key:string)=>parts.find(value=>value.type===key)!.value;return `${part('year')}-${part('month')}-${part('day')}`}
function initial(){const day=today();return {from:day.slice(0,8)+'01',to:day,branch:'all',employee:'all',employment:'all',department:'',search:'',group:'overview',compare:'true',sort:'employee'}}
function readFilters(){const params=new URLSearchParams(window.location.search),result=initial();for(const key of Object.keys(result) as (keyof typeof result)[]){const value=params.get(key);if(value!==null)result[key]=value}return result}
type Filters=ReturnType<typeof initial>;
const identityKeys=new Set(['employee','employee_code','branch','department','designation','employment']);
function display(key:string,value:Cell|undefined){if(value===null||value===undefined)return 'N/A';if(key==='sales_value')return new Intl.NumberFormat('en-NP',{minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(value));if(key.endsWith('_rate'))return `${value}%`;if(['created','actual','due','submitted','scheduled','processed'].includes(key)&&typeof value==='string'&&value.includes('T'))return new Date(value).toLocaleString();return String(value)||'—'}

export function EmployeePerformancePage(){
 useRoute();const search=window.location.search;
 const params=new URLSearchParams(search),filters=readFilters();
 const view=params.get('view')==='records'?'records':'employees';
 const page=Number(params.get('page')||1),size=Number(params.get('page_size')||15);
 const detailEmployee=params.get('detail_employee')||'',metric=params.get('metric')||'inquiries';
 const {data:workspace}=useWorkspace();const {user}=useAuth();
 const [draft,setDraft]=useState<Filters>(readFilters),[data,setData]=useState<Performance|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 useEffect(()=>setDraft(readFilters()),[search]);
 const query={...filters,view,page,page_size:size,...(view==='records'?{detail_employee:detailEmployee,metric}:{})};
 const queryKey=JSON.stringify(query);
 useEffect(()=>{const controller=new AbortController();setLoading(true);setData(null);setError('');get<Performance>('reports/performance',JSON.parse(queryKey),controller.signal).then(result=>{if(!controller.signal.aborted){setData(result);setLoading(false)}}).catch(e=>{if(!controller.signal.aborted){setError((e as Error).message);setLoading(false)}});return()=>controller.abort()},[queryKey,revision]);
 function navigate(values:Record<string,string|number>){const next=new URLSearchParams();Object.entries(values).forEach(([key,value])=>{if(value!==''&&value!==undefined)next.set(key,String(value))});visitUrl('/reports/performance?'+next.toString())}
 function apply(event:React.FormEvent){event.preventDefault();navigate({...draft,view:'employees',page:1,page_size:size})}
 function reset(){setDraft(initial());navigate({...initial(),view:'employees',page:1,page_size:15})}
 function drill(employee:number,selectedMetric:string){navigate({...filters,view:'records',detail_employee:employee,metric:selectedMetric,page:1,page_size:size})}
 function back(){navigate({...filters,view:'employees',page:1,page_size:size})}
 const employees=(workspace?.employees||[]).filter(employee=>(workspace?.permissions.manage_employees||employee.user_id===user?.id)&&(draft.branch==='all'||String(employee.branch_id)===draft.branch)&&(draft.employment==='all'||employee.status===draft.employment));
 const totals=data?.totals;
 const cards=[['inquiries','Assigned inquiries'],['conversion_rate','Finalized conversion'],['followups_overdue','Overdue follow-ups'],['site_visits','Visits / meetings'],['tasks_approved','Approved tasks'],['tasks_overdue','Overdue tasks'],['sales_count','Unique sales involved'],['sales_value','Unique sales value · NPR']] as const;
 return <div className="space-y-4">
  <PageHeader title="Employee Performance" description="Employee participation, outcomes and supporting records from the backend." actions={<div className="flex gap-2"><Button onClick={()=>visitUrl('/reports')}>All reports</Button><Button onClick={()=>setRevision(value=>value+1)}>Refresh performance</Button></div>}/>
  <form onSubmit={apply}><FilterCard summary={<span>{loading?'Loading performance…':`${data?.count||0} matching ${view==='records'?'records':'employees'}`} {data?.period&&` | ${data.period.from} to ${data.period.to}`}</span>}>
   <TextField label="Performance from" type="date" required value={draft.from} onChange={from=>setDraft({...draft,from})}/><TextField label="Performance to" type="date" required value={draft.to} onChange={to=>setDraft({...draft,to})}/>
   <SelectField label="Performance branch" value={draft.branch} onChange={branch=>setDraft({...draft,branch,employee:'all'})} options={workspace?.branches||[]}/>
   <SelectField label="Performance employee" value={draft.employee} onChange={employee=>setDraft({...draft,employee})} options={employees}/>
   <label className="text-xs font-medium">Employment<select aria-label="Employment" className={`block ${filterControlClass}`} value={draft.employment} onChange={event=>setDraft({...draft,employment:event.target.value,employee:'all'})}><option value="all">Active and inactive</option><option>Active</option><option>Inactive</option></select></label>
   <TextField label="Employee name, code or designation" value={draft.search} onChange={search=>setDraft({...draft,search})}/><TextField label="Department (exact)" value={draft.department} onChange={department=>setDraft({...draft,department})}/>
   <label className="text-xs font-medium">Metric group<select aria-label="Metric group" className={`block ${filterControlClass}`} value={draft.group} onChange={event=>setDraft({...draft,group:event.target.value})}>{groups.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
   <label className="text-xs font-medium">Sort by<select aria-label="Performance sort" className={`block ${filterControlClass}`} value={draft.sort} onChange={event=>setDraft({...draft,sort:event.target.value})}><option value="employee">Employee name</option><option value="-inquiries">Most assigned inquiries</option><option value="-conversion_rate">Highest finalized conversion</option><option value="-followups_overdue">Most overdue follow-ups</option><option value="-site_visits">Most recorded visits</option><option value="-tasks_approved">Most approved tasks</option><option value="-tasks_overdue">Most overdue tasks</option><option value="-sales_value">Highest sales involvement</option></select></label>
   <label className="text-xs inline-flex gap-2 items-center"><input type="checkbox" checked={draft.compare==='true'} onChange={event=>setDraft({...draft,compare:String(event.target.checked)})}/>Compare previous equal period</label>
   <Button type="submit" variant="primary" size="sm">Apply performance filters</Button><Button size="sm" onClick={reset}>Clear performance filters</Button>
  </FilterCard></form>
  <Notice error={error}/>
  <p className="text-xs text-slate-600 bg-blue-50 border border-blue-100 p-3 rounded">Shared records count once for each participant. Overall totals count each record once. Sales involvement is not an employee revenue allocation. Status and assignment are current; each metric uses its own date basis.</p>
  {view==='employees'&&totals&&<>
   <section aria-label="Overall performance totals" className="grid grid-cols-2 lg:grid-cols-4 gap-3">{cards.map(([key,label])=><div key={key} className="bg-white border border-slate-200 rounded p-3"><p className="text-[11px] text-slate-500">{label}</p><p className="text-lg font-semibold">{display(key,totals[key])}</p>{data?.previous_period&&<p className="text-xs text-slate-500">Previous: {display(key,data.previous_period.totals[key])}</p>}</div>)}</section>
   {data?.previous_period&&<p className="text-xs text-slate-500">Previous period: {data.previous_period.from} to {data.previous_period.to}. Each employee’s previous value appears below the current value.</p>}
  </>}
  {view==='records'&&<section className="bg-white border rounded p-3 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-sm font-semibold">{data?.employee||'Employee'} · {data?.metric_label||'Supporting records'}</h2><p className="text-xs text-slate-500">{data?.date_basis}. Percentage links show the eligible denominator records.</p></div><Button onClick={back}>Back to employee totals</Button></section>}
  <ExportActions path="reports/performance" query={query} disabled={loading||!!error}/>
  <LiveTable rows={data?.results||[]} loading={loading} error="" columns={[
   ...(data?.columns||[]).map(column=>({label:column.label,cell:(row:PerformanceRow)=>{
    const value=row[column.key] as Cell;
    if(view==='records'||identityKeys.has(column.key))return <span className="text-xs">{display(column.key,value)}</span>;
    return <div className="min-w-16"><button className="text-blue-800 underline font-medium" aria-label={`${column.label} for ${row.employee}`} onClick={()=>drill(row.id,column.key)}>{display(column.key,value)}</button>{row.previous&&<p className="text-[11px] text-slate-500">Previous: {display(column.key,row.previous[column.key])}</p>}</div>;
   }})),
   ...(view==='records'?[{label:'Record',cell:(row:PerformanceRow)=>row._url?<a href={String(row._url)} className="text-blue-800 underline text-xs" onClick={event=>{if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();visitUrl(String(row._url))}}>Open record</a>:null}]:[])
  ]}/>
  {data&&<ServerPagination data={data} setPage={page=>navigate({...query,page})} setSize={page_size=>navigate({...query,page:1,page_size})}/>}
  {view==='employees'&&data?.definitions&&<details className="bg-white border rounded p-4 text-xs"><summary className="font-semibold cursor-pointer">Metric definitions and attribution</summary><dl className="space-y-3 mt-3">{Object.entries(data.definitions).map(([key,value])=><div key={key}><dt className="font-medium capitalize">{key.replaceAll('_',' ')}</dt><dd className="text-slate-600 mt-1">{value}</dd></div>)}</dl></details>}
  {data?.as_of&&<p className="text-xs text-slate-500">Report generated {new Date(data.as_of).toLocaleString()}. Open a metric to inspect its supporting records.</p>}
 </div>;
}
