import React,{useEffect,useState} from 'react';
import {get,Directory,Option} from '../api/workspace';
import {useApp} from '../context/AppContext';
import {useWorkspace} from '../context/WorkspaceContext';
import {useAuth} from '../context/AuthContext';
import {visitUrl} from '../navigation';
import {PageHeader} from '../components/ui/PageHeader';
import {Button} from '../components/ui/Button';
import {FilterCard,TextField,SelectField,Notice,LiveTable,ServerPagination,ExportActions,filterControlClass} from '../components/WorkspaceUI';
import {EmployeePerformancePage} from './EmployeePerformancePage';
import {CustomFormsPage} from './CustomFormsPage';

type FlatRow={id:number;[key:string]:string|number|null};
interface Totals {customer_registrations:number;inquiries:number;sales_count:number;sales_value:string;projects:number;work:number;site_visits:number;activities:number;followups:number;overdue_work:number;overdue_followups:number;daily_reports:number;field_reports:number;sms?:number;conversion:{won:number;lost:number;rate:string|null};distributions:Record<string,{label:string;count:number}[]>;project_estimates:{currency:string;value:string}[]}
interface Report extends Directory<FlatRow>{columns:{key:string;label:string}[];date_basis:string;date_bases?:Record<string,string>;summary:Totals;filter_options?:Record<string,{id:string;name:string}[]>;employee_summary?:{employee_id:number;employee:string;tasks:number;visits:number;submitted:number;open:number}[]}
const sections=[['overview','Overall overview'],['performance','Employee Performance'],['custom-forms','Custom Form Reports'],['customers','Customers'],['inquiries','Inquiries'],['visits','Customer activities'],['sales','Sales Report'],['projects','Project Report'],['work','Tasks / issues'],['employee-work','Employee Daily Work'],['site-visits','Site Visit Report'],['followups','Follow-ups'],['daily','Employee Daily Report'],['field','Employee Field Report'],['branchwise','Branch-wise Report'],['sms','SMS Report']];
function today(){const date=new Date();return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`}
const cleanFilters=()=>({from:today().slice(0,8)+'01',to:today(),branch:'all',search:'',status:'',type:'',phase:'',employee:'',category:''});

export function ReportsPage(){
 const {activeSubTab}=useApp();
 if(activeSubTab==='custom-forms')return <CustomFormsPage reportsOnly/>;
 return activeSubTab==='performance'?<EmployeePerformancePage/>:<OperationalReportsPage/>;
}
function OperationalReportsPage(){
 const {activeSubTab,navigate}=useApp();const workspace=useWorkspace();const {user}=useAuth();
 const section=sections.some(([key])=>key===activeSubTab)?activeSubTab!:'overview';
 const [filters,setFilters]=useState(cleanFilters),[draft,setDraft]=useState(cleanFilters),[page,setPage]=useState(1),[size,setSize]=useState(15),[data,setData]=useState<Report|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[revision,setRevision]=useState(0),[categories,setCategories]=useState<Option[]>([]),[employeeSearch,setEmployeeSearch]=useState('');
 useEffect(()=>{const dateDefaults=section==='employee-work'?{from:today(),to:today()}:{};setDraft(value=>({...value,...dateDefaults,status:'',type:'',phase:'',employee:'',category:'',search:''}));setFilters(value=>({...value,...dateDefaults,status:'',type:'',phase:'',employee:'',category:'',search:''}));setEmployeeSearch('');setPage(1)},[section]);
 const key=JSON.stringify({...filters,section,page,page_size:size});
 useEffect(()=>{const controller=new AbortController();setLoading(true);setError('');get<Report>('reports/overview',JSON.parse(key),controller.signal).then(result=>{if(!controller.signal.aborted){setData(result);setLoading(false)}}).catch(e=>{if(!controller.signal.aborted){setError(e.message);setData(null);setLoading(false)}});return()=>controller.abort()},[key,revision]);
 useEffect(()=>{let active=true;get<{results:Option[]}>('product-categories').then(x=>{if(active)setCategories(x.results)}).catch(()=>{});return()=>{active=false}},[]);
 const categoryFilter=['inquiries','sales','work','site-visits'].includes(section);
 const employeeFilter=['inquiries','sales','projects','work','employee-work','visits','site-visits','followups','daily','field'].includes(section);
 const visibleSections=sections.filter(([key])=>key!=='sms'||workspace.data?.permissions.manage_branches);
 function apply(e:React.FormEvent){e.preventDefault();setFilters(draft);setPage(1)}
 function clear(){const empty=cleanFilters();if(section==='employee-work'){empty.from=today();empty.to=today()}setDraft(empty);setFilters(empty);setEmployeeSearch('');setPage(1)}
 const options=data?.filter_options||{};
 const employeeOptions=(workspace.data?.employees||[]).filter(employee=>(workspace.data?.permissions.manage_employees||employee.user_id===user?.id)&&(draft.branch==='all'||String(employee.branch_id)===draft.branch)&&
  (employee.name.toLowerCase().includes(employeeSearch.trim().toLowerCase())||String(employee.id)===draft.employee));
 return <div className="space-y-4"><PageHeader title="Reports" description="Live operational overview and complete filtered records from the backend." actions={<div className="flex gap-2"><Button onClick={()=>navigate('reports','performance')}>Employee performance</Button><Button onClick={()=>setRevision(x=>x+1)}>Refresh reports</Button></div>}/>
 <label className="inline-flex items-center gap-2 text-[12.5px] font-medium text-slate-700">Report section<select aria-label="Report section" className={filterControlClass} value={section} onChange={event=>navigate('reports',event.target.value)}>{visibleSections.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
 <form onSubmit={apply}><FilterCard summary={<span>{loading?'Loading report...':`${data?.count||0} matching records`} {data?.date_basis&&` | ${data.date_basis}`}</span>}>
 <TextField label="Report from" type="date" value={draft.from} onChange={from=>setDraft({...draft,from})}/><TextField label="Report to" type="date" value={draft.to} onChange={to=>setDraft({...draft,to})}/><SelectField label="Report branch" value={draft.branch} onChange={branch=>{setDraft({...draft,branch,employee:''});setEmployeeSearch('')}} options={workspace.data?.branches||[]}/>
 {!['overview','branchwise'].includes(section)&&<TextField label="Search report records" value={draft.search} onChange={search=>setDraft({...draft,search})}/>}
 {options.status&&<ReportChoice label={section==='inquiries'?'Inquiry stage':'Report status'} value={draft.status} onChange={status=>setDraft({...draft,status})} options={options.status}/>}
 {options.type&&<ReportChoice label={section==='projects'?'Project type':section==='customers'?'Customer type':'Record type / source'} value={draft.type} onChange={type=>setDraft({...draft,type})} options={options.type}/>}
 {options.phase&&<ReportChoice label="Project phase" value={draft.phase} onChange={phase=>setDraft({...draft,phase})} options={options.phase}/>}
 {employeeFilter&&<><TextField label="Find employee" value={employeeSearch} onChange={setEmployeeSearch}/><ReportChoice label="Report employee" value={draft.employee} onChange={employee=>setDraft({...draft,employee})} options={employeeOptions}/></>}
 {categoryFilter&&<ReportChoice label="Report product/category" value={draft.category} onChange={category=>setDraft({...draft,category})} options={categories}/>}
 <Button type="submit" variant="primary" size="sm">Apply report filters</Button><Button size="sm" onClick={clear}>Clear report filters</Button>
 </FilterCard></form><Notice error={error}/>
 {section==='overview'&&data?.summary&&<Overview totals={data.summary}/>}
 {section==='employee-work'&&data?.employee_summary&&<section className="bg-white border border-slate-200 rounded p-4 space-y-3"><h2 className="text-sm font-semibold">Employee totals for the selected day</h2><div className="overflow-x-auto"><table className="w-full text-left text-[12.5px]"><thead className="bg-slate-50"><tr>{['Employee','Tasks','Visits / meetings','Submitted','Open / returned'].map(label=><th key={label} className="px-3 py-2 font-medium">{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{data.employee_summary.map(row=><tr key={row.employee_id}><td className="px-3 py-2 font-medium">{row.employee}</td><td className="px-3 py-2">{row.tasks}</td><td className="px-3 py-2">{row.visits}</td><td className="px-3 py-2">{row.submitted}</td><td className="px-3 py-2">{row.open}</td></tr>)}</tbody></table></div><p className="text-xs text-slate-500">The details below include work due on the selected dates and any work submitted during those dates.</p></section>}
 <ExportActions path="reports/overview" query={{...filters,section}} disabled={loading||!!error}/>
 <LiveTable rows={data?.results||[]} loading={loading} error="" columns={[...(data?.columns||[]).map(column=>({label:column.label,cell:(row:FlatRow)=><span className="text-[12px]">{displayValue(column.key,row[column.key])}</span>})),...(!['overview','branchwise'].includes(section)?[{label:'Record',cell:(row:FlatRow)=>row._url?<a className="text-blue-800 underline text-xs" href={String(row._url)} onClick={e=>{if(e.ctrlKey||e.metaKey||e.shiftKey)return;e.preventDefault();visitUrl(String(row._url))}}>Open record</a>:null}]:[])]}/>
 {data&&<ServerPagination data={data} setPage={setPage} setSize={value=>{setSize(value);setPage(1)}}/>}
 {section==='overview'&&data?.date_bases&&<details className="text-xs bg-white border rounded p-3"><summary>Date definitions</summary><dl className="record-facts grid sm:grid-cols-3 gap-3 mt-3">{Object.entries(data.date_bases).map(([key,value])=><div key={key}><dt>{key.replaceAll('-',' ')}</dt><dd>{value}</dd></div>)}</dl><p className="mt-3">Statuses are current statuses for the selected date population. Project estimates remain separate from sales; conversion uses Won / (Won + Lost).</p></details>}
 </div>;
}
function ReportChoice({label,value,onChange,options}:{label:string;value:string;onChange:(value:string)=>void;options:{id:string|number;name:string}[]}){return <label className="text-[12px] font-medium">{label}<select aria-label={label} className="block h-8 border rounded px-2 text-[12px]" value={value} onChange={e=>onChange(e.target.value)}><option value="">All</option>{options.map(option=><option key={option.id} value={option.id}>{option.name}</option>)}</select></label>}
function displayValue(key:string,value:string|number|null|undefined){if(value===null||value===undefined||value==='')return '-';if(['created','actual','due','submitted','scheduled','processed'].includes(key)&&typeof value==='string'&&value.includes('T'))return new Date(value).toLocaleString();return String(value)}
function Overview({totals:t}:{totals:Totals}){
 const cards=[['Customer registrations',t.customer_registrations],['Inquiries registered',t.inquiries],['Recorded sales',`${t.sales_count} | NPR ${t.sales_value}`],['Projects created',t.projects],['Tasks due',t.work],['Visits / meetings recorded',t.site_visits],['Activities recorded',t.activities],['Follow-ups due',t.followups],['Overdue work',t.overdue_work],['Overdue follow-ups',t.overdue_followups],['Daily reports',t.daily_reports],['Field reports',t.field_reports],['Finalized conversion',t.conversion.rate===null?'N/A':`${t.conversion.rate}%`],...(t.sms!==undefined?[['SMS records',t.sms]]:[])];
 return <><div className="grid grid-cols-2 md:grid-cols-4 gap-3">{cards.map(([label,value])=><div key={String(label)} className="bg-white border rounded p-3"><p className="text-[11px] text-slate-500">{label}</p><p className="text-sm font-semibold mt-1">{value}</p></div>)}</div><div className="grid md:grid-cols-2 xl:grid-cols-4 gap-3">{Object.entries(t.distributions).map(([label,rows])=><section key={label} className="bg-white border rounded p-3"><h2 className="text-[12px] font-semibold mb-2">{label}</h2>{rows.length?rows.map(row=><div key={row.label} className="flex justify-between gap-3 text-[12px] py-1"><span>{row.label||'Unspecified'}</span><strong>{row.count}</strong></div>):<p className="text-xs text-slate-500">No records</p>}</section>)}</div><p className="text-xs text-slate-600">Project estimates: {t.project_estimates.map(row=>`${row.currency} ${row.value}`).join(' | ')||'No estimates in this period'}. These values are not sales revenue.</p></>;
}
