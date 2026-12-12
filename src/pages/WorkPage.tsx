import {LinkedCustomForms} from './CustomFormEntry';
import {MultiSelect} from '../components/ui/MultiSelect';
import {ProductCategorySelect} from '../components/ProductCategorySelect';
import {VisitMeetingFields,MeetingFields,MetContact} from '../components/VisitMeetingFields';
import React, {useEffect, useRef, useState} from 'react';
import {get, mutate, Directory, url} from '../api/workspace';
import {uploadWorkAttachments} from '../api/attachments';
import {useWorkspace} from '../context/WorkspaceContext';
import {useAuth} from '../context/AuthContext';
import {useRoute, visitUrl} from '../navigation';
import {Button} from '../components/ui/Button';
import {PageHeader} from '../components/ui/PageHeader';
import {Drawer} from '../components/ui/Drawer';
import {inputBaseClass, textareaBaseClass} from '../components/ui/FormControls';
import {useDirectory, LiveTable, ServerPagination, TextField, Notice, ExportActions, FilterCard, filterControlClass} from '../components/WorkspaceUI';
import {projectCustomers} from '../components/ProjectForm';

export const workTypes = ['Site visit', 'Measurement', 'Meeting', 'Quotation', 'Project issue', 'Other'];
export const workStatuses = ['Assigned', 'In Progress', 'Submitted', 'Approved', 'Returned', 'Cancelled'];
export interface WorkRecord {
  id: number; title: string; work_type: string; priority: string; status: string;
  customer: {id: number; name: string; mobile: string}; branch: {id: number; name: string};
  project: {id: number; name: string} | null; assigned_employee: {id: number; name: string}; assigned_employees?:{id:number;name:string}[]; categories?:{id:number;name:string}[]; met_contacts?:MetContact[]; discussed?:string; latitude?:string|null; longitude?:string|null;
  due_at: string; location: string; instructions: string; outcome: string; next_action: string;
  next_date: string | null; occurred_at: string | null; version: number; overdue: boolean; actions: string[];
  history: {id: number; action: string; actor: string; notes: string; created_at: string; snapshot: {employee: string; status: string; outcome: string; employees?:{id:number;name:string}[]; met_contacts?:MetContact[]; discussed?:string; location?:string}}[];
  attachments: {id:number;name:string;created_at:string;caption?:string;uploaded_by?:string}[];
}
export function localInput(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}T${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`;
}
export function Choice({label, value, onChange, options, required=false}: {label: string; value: string; onChange: (value:string)=>void; options: {id:string|number;name:string}[]; required?: boolean}) {
  return <label className="block text-[12.5px] font-medium text-slate-700">{label}{required&&<span className="text-red-500 ml-0.5">*</span>}<select aria-label={label} required={required} className={inputBaseClass} value={value} onChange={e=>onChange(e.target.value)}><option value="">{required?'Choose…':'All / none'}</option>{options.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>;
}
const choices=(values:string[])=>values.map(name=>({id:name,name}));

export function WorkPage() {
  const route=useRoute(); const workspace=useWorkspace(); const {user}=useAuth();
  const params=new URLSearchParams(window.location.search);
  const [filters,setFilters]=useState({search:'',status:'',work_type:'',priority:'',branch:'',employee:'',project:params.get('project')||'',from:'',to:'',overdue:''});
  const [page,setPage]=useState(1),[size,setSize]=useState(15);
  const directory=useDirectory<WorkRecord>('work',{...filters,page,page_size:size});
  const previousWorkId=useRef(route.workId);
  useEffect(()=>{
    if(previousWorkId.current&&!route.workId)directory.reload();
    previousWorkId.current=route.workId;
  },[route.workId]);
  const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [createFiles,setCreateFiles]=useState<File[]>([]),[createdWorkId,setCreatedWorkId]=useState<number|null>(null);
  const [customers,setCustomers]=useState<{id:number;name:string;mobile:string}[]>([]),[projects,setProjects]=useState<{id:number;name:string;branch:{id:number}}[]>([]),[inquiries,setInquiries]=useState<{id:number;requirements:string;branch:{id:number}}[]>([]);
  const empty={title:'',work_type:'Site visit',priority:'Medium',customer:'',inquiry:'',project:'',branch:'',assigned_employee:'',due_at:'',location:'',instructions:''};
  const [draft,setDraft]=useState(empty),[requestId,setRequestId]=useState('');
  const [team,setTeam]=useState<number[]>([]),[categories,setCategories]=useState<number[]>([]),[categoryBusy,setCategoryBusy]=useState(false);
  useEffect(()=>{if(!open)return;let live=true;projectCustomers().then(x=>{if(live)setCustomers(x)}).catch(e=>setError(e.message));return()=>{live=false}},[open]);
  useEffect(()=>{
    if(!open||!draft.customer){setProjects([]);setInquiries([]);return}
    const controller=new AbortController();
    async function load(){
      const allProjects: typeof projects=[];const allInquiries:typeof inquiries=[];
      for(const path of ['projects','inquiries']){
        let page=1,total=1;
        do {const data=await get<Directory<any>>(path,{customer:draft.customer,page,page_size:100},controller.signal);if(path==='projects')allProjects.push(...data.results);else allInquiries.push(...data.results);total=data.total_pages;page++}while(page<=total);
      }
      if(!controller.signal.aborted){setProjects(allProjects);setInquiries(allInquiries)}
    }
    load().catch(e=>{if(!controller.signal.aborted)setError(e.message)});return()=>controller.abort();
  },[open,draft.customer]);
  const filter=(key:string,value:string)=>{setFilters(x=>({...x,[key]:value}));setPage(1)};
  function add(){
    const branch=params.get('branch')||String(workspace.data?.branches.find(b=>b.status!=='Inactive')?.id||'');
    const own=workspace.data?.employees.find(e=>e.user_id===user?.id);
    setDraft({...empty,branch,customer:params.get('customer')||'',inquiry:params.get('inquiry')||'',project:params.get('project')||'',assigned_employee:own?String(own.id):'',due_at:localInput(new Date(Date.now()+3600000))});
    setTeam(own?[own.id]:[]);setCategories([]);setCreateFiles([]);setCreatedWorkId(null);setRequestId(crypto.randomUUID());setError('');setOpen(true);
  }
  async function save(e:React.FormEvent){
    e.preventDefault();if(busy||categoryBusy)return;setBusy(true);setError('');
    try {let workId=createdWorkId;if(!workId){const record=await mutate<WorkRecord>('work',{...draft,due_at:new Date(draft.due_at).toISOString(),customer:Number(draft.customer),branch:Number(draft.branch),project:draft.project?Number(draft.project):null,inquiry:draft.inquiry?Number(draft.inquiry):null,assigned_employee:Number(draft.assigned_employee),assigned_employees:[...new Set([...team,Number(draft.assigned_employee)])],categories,request_id:requestId});workId=record.id;setCreatedWorkId(record.id)}if(createFiles.length)await uploadWorkAttachments(workId,createFiles);setOpen(false);visitUrl(`/work/${workId}`)}catch(e){setError((e as Error).message)}finally{setBusy(false)}
  }
  if(route.workId)return <WorkDetail id={route.workId}/>;
  return <div className="space-y-4"><PageHeader title="Tasks & site visits" description="Assign visits, resolve project issues, submit outcomes and review work." actions={<Button variant="primary" onClick={add}>Add work / site visit</Button>}/>
    <FilterCard summary={<span><strong className="font-semibold text-[#0F172A]">Total Tasks:</strong> {directory.data.count}</span>}>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">Search work:</span>
        <input aria-label="Search work" className={filterControlClass} value={filters.search} onChange={e=>filter('search',e.target.value)}/>
      </label>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">Status:</span>
        <select aria-label="Status" className={filterControlClass} value={filters.status} onChange={e=>filter('status',e.target.value)}><option value="">All / none</option>{choices(workStatuses).map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select>
      </label>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">Work type:</span>
        <select aria-label="Work type" className={filterControlClass} value={filters.work_type} onChange={e=>filter('work_type',e.target.value)}><option value="">All / none</option>{choices(workTypes).map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select>
      </label>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">Priority:</span>
        <select aria-label="Priority" className={filterControlClass} value={filters.priority} onChange={e=>filter('priority',e.target.value)}><option value="">All / none</option>{choices(['High','Medium','Low']).map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select>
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
        <span className="whitespace-nowrap font-medium text-slate-600">Due from:</span>
        <input aria-label="Due from" type="date" className={filterControlClass} value={filters.from} onChange={e=>filter('from',e.target.value)}/>
      </label>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">Due to:</span>
        <input aria-label="Due to" type="date" className={filterControlClass} value={filters.to} onChange={e=>filter('to',e.target.value)}/>
      </label>
      <label className="inline-flex items-center gap-1.5 text-[12.5px] text-slate-700"><input type="checkbox" checked={filters.overdue==='true'} onChange={e=>filter('overdue',e.target.checked?'true':'')}/> Overdue only</label>
      <div className="inline-flex items-center gap-2 ml-auto">
        {filters.project&&<Button size="sm" variant="secondary" onClick={()=>filter('project','')}>Clear project filter</Button>}
        <Button size="sm" variant="secondary" onClick={()=>{setFilters({search:'',status:'',work_type:'',priority:'',branch:'',employee:'',project:'',from:'',to:'',overdue:''});setPage(1);}} className="!bg-slate-600 !text-white !border-slate-600 hover:!bg-slate-700">Clear filters</Button>
      </div>
    </FilterCard>
    <ExportActions path="work" query={filters}/><Notice error={error}/>
    <LiveTable rows={directory.data.results} loading={directory.loading} error={directory.error} columns={[
      {label:'Work',cell:r=><><a href={`/work/${r.id}`} className="text-blue-800 underline" onClick={e=>{e.preventDefault();visitUrl(`/work/${r.id}`)}}>{r.title}</a><p>{r.work_type} · {r.priority}</p></>},
      {label:'Customer / project',cell:r=><>{r.customer.name}<p>{r.customer.mobile}</p><p>{r.project?.name}</p></>},
      {label:'Employees',cell:r=>r.assigned_employees?.map(e=>e.name).join(', ')||r.assigned_employee.name},{label:'Products / categories',cell:r=>r.categories?.map(c=>c.name).join(', ')||'-'},{label:'Branch',cell:r=>r.branch.name},{label:'Status',cell:r=><>{r.status}{r.overdue&&<p className="text-red-700">Overdue</p>}</>},
      {label:'Due',cell:r=>new Date(r.due_at).toLocaleString()},{label:'Location',cell:r=>r.location},{label:'People met',cell:r=>r.met_contacts?.map(p=>`${p.name} ${p.phone}`).join('; ')||'-'},{label:'Discussed',cell:r=>r.discussed||'-'},{label:'Outcome / next action',cell:r=><>{r.outcome}<p>{r.next_action} {r.next_date}</p></>}
    ]}/><ServerPagination data={directory.data} setPage={setPage} setSize={setSize}/>
    <Drawer open={open} onClose={()=>{if(!busy)setOpen(false)}} title="Add work / site visit" widthClass="max-w-2xl"><form onSubmit={save} className="space-y-5"><Notice error={error}/>{createdWorkId&&<p role="status" className="text-sm text-amber-800">Work has been created. Retry to finish uploading its selected documents.</p>}<fieldset disabled={busy||createdWorkId!==null} className="grid sm:grid-cols-2 gap-4">
      <TextField label="Title / issue" required value={draft.title} onChange={v=>setDraft({...draft,title:v})}/>
      <Choice label="Work type" required value={draft.work_type} onChange={v=>setDraft({...draft,work_type:v})} options={choices(workTypes)}/>
      <Choice label="Customer" required value={draft.customer} onChange={v=>setDraft({...draft,customer:v,project:'',inquiry:''})} options={customers.map(c=>({id:c.id,name:`${c.name} · ${c.mobile}`}))}/>
      <Choice label="Branch" required value={draft.branch} onChange={v=>{setDraft({...draft,branch:v,assigned_employee:'',project:'',inquiry:''});setTeam([])}} options={workspace.data?.branches.filter(b=>b.status!=='Inactive')||[]}/>
      <Choice label="Project" value={draft.project} onChange={v=>setDraft({...draft,project:v})} options={projects.filter(p=>String(p.branch.id)===draft.branch)}/>
      <Choice label="Inquiry" value={draft.inquiry} onChange={v=>setDraft({...draft,inquiry:v})} options={inquiries.filter(i=>String(i.branch.id)===draft.branch).map(i=>({id:i.id,name:`#${i.id} ${i.requirements}`}))}/>
      <Choice label="Assigned employee" required value={draft.assigned_employee} onChange={v=>setDraft({...draft,assigned_employee:v})} options={workspace.data?.employees.filter(e=>String(e.branch_id)===draft.branch&&e.status==='Active'&&(workspace.data?.permissions.manage_employees||e.user_id===user?.id))||[]}/>
      <MultiSelect label="Additional employees" value={team} onChange={setTeam} options={workspace.data?.employees.filter(e=>String(e.branch_id)===draft.branch&&e.status==='Active'&&(workspace.data?.permissions.manage_employees||e.user_id===user?.id))||[]}/>
      <ProductCategorySelect value={categories} onChange={setCategories} onBusyChange={setCategoryBusy}/>
      <Choice label="Priority" required value={draft.priority} onChange={v=>setDraft({...draft,priority:v})} options={choices(['High','Medium','Low'])}/>
      <TextField label="Due date and time" type="datetime-local" required value={draft.due_at} onChange={v=>setDraft({...draft,due_at:v})}/>
      <TextField label="Site location" value={draft.location} onChange={v=>setDraft({...draft,location:v})}/>
      <label className="block text-[12.5px] font-medium text-slate-700 sm:col-span-2">Instructions / issue description<textarea maxLength={4000} rows={3} className={textareaBaseClass} value={draft.instructions} onChange={e=>setDraft({...draft,instructions:e.target.value})}/></label>
    </fieldset><label className="block text-[12.5px] font-medium text-slate-700">Task / visit photos and documents<input aria-label="Task and visit documents" className="mt-1 block w-full text-sm" type="file" multiple accept=".png,.jpg,.jpeg,.webp,.pdf" disabled={busy} onChange={event=>setCreateFiles(Array.from(event.target.files||[]))}/><span className="mt-1 block text-xs font-normal text-slate-500">Choose up to 20 PNG, JPEG, WebP, or PDF files, up to 5 MB each.</span></label><div className="flex justify-end gap-2 pt-3 border-t border-slate-200"><Button disabled={busy} variant="secondary" onClick={()=>setOpen(false)}>Cancel</Button><Button disabled={busy} type="submit" variant="primary">{busy?createdWorkId?'Uploading...':'Saving...':createdWorkId?'Retry document upload':'Save work'}</Button></div></form></Drawer>
  </div>;
}

function WorkDetail({id}:{id:number}) {
  const workspace=useWorkspace();const [row,setRow]=useState<WorkRecord|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[success,setSuccess]=useState('');
  const [action,setAction]=useState(''),[notes,setNotes]=useState(''),[employee,setEmployee]=useState(''),[due,setDue]=useState('');
  const [participants,setParticipants]=useState<number[]>([]),[caption,setCaption]=useState('');
  const [meeting,setMeeting]=useState<MeetingFields>({met_contacts:[],discussed:'',location:'',latitude:'',longitude:''});
  const [report,setReport]=useState({outcome:'',occurred_at:localInput(new Date()),next_action:'',next_date:''});
  const fileInput=useRef<HTMLInputElement>(null);
  async function load(resetDraft=true){const r=await get<WorkRecord>(`work/${id}`);setRow(r);if(resetDraft){setParticipants((r.assigned_employees||[r.assigned_employee]).map(e=>e.id));setMeeting({met_contacts:r.met_contacts||[],discussed:r.discussed||'',location:r.location,latitude:r.latitude||'',longitude:r.longitude||''});setDue(localInput(new Date(r.due_at)));setReport({outcome:r.outcome,occurred_at:r.occurred_at?localInput(new Date(r.occurred_at)):localInput(new Date()),next_action:r.next_action,next_date:r.next_date||''})}}
  useEffect(()=>{load().catch(e=>setError(e.message))},[id]);
  async function upload(){
    const files=Array.from(fileInput.current?.files||[]);if(!files.length){setError('Choose a photo or PDF first.');return}setBusy(true);setError('');let completed=0;
    try{completed=await uploadWorkAttachments(id,files,caption);setSuccess(`${completed} attachment(s) saved.`);setCaption('')}catch(e){setError((e as Error).message)}finally{await load(false).catch(e=>setError(e.message));if(fileInput.current)fileInput.current.value='';setBusy(false)}
  }
  async function save(e:React.FormEvent){e.preventDefault();if(!row||busy)return;setBusy(true);setError('');try{
    await mutate(`work/${id}`,{action,version:row.version,notes,assigned_employee:employee,...(action==='participants'?{assigned_employees:participants}:{}),...(action==='reschedule'?{due_at:new Date(due).toISOString()}:{}),...(action==='submit'?{...report,...meeting,occurred_at:new Date(report.occurred_at).toISOString()}: {})});
    await load();setAction('');setNotes('');setSuccess('Work updated.');
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}}
  const labels:Record<string,string>={start:'Accept / start',submit:'Submit work / visit report',approve:'Approve work',return:'Return for correction',reassign:'Reassign work',reschedule:'Reschedule',cancel:'Cancel work',participants:'Manage team'};
  return <div className="space-y-4"><PageHeader title={row?.title||'Work details'} description="Work, visit outcomes and review history." actions={<Button onClick={()=>visitUrl('/work')}>Back to work</Button>}/><Notice error={error}/>{success&&<p role="status">{success}</p>}{!row?<p>Loading work…</p>:<>
    <section className="bg-white border rounded-lg p-5 space-y-3"><dl className="record-facts grid md:grid-cols-3 gap-4">{Object.entries({Type:row.work_type,Status:row.status,Priority:row.priority,Customer:`${row.customer.name} · ${row.customer.mobile}`,Project:row.project?.name||'—','Lead employee':row.assigned_employee.name,Employees:row.assigned_employees?.map(e=>e.name).join(', ')||row.assigned_employee.name,'Products / categories':row.categories?.map(c=>c.name).join(', ')||'-','People met':row.met_contacts?.map(p=>`${p.name} | ${p.phone} | ${p.role} | ${p.company}`).join('\n')||'-',Discussed:row.discussed||'-',Coordinates:row.latitude&&row.longitude?`${row.latitude}, ${row.longitude}`:'-',Branch:row.branch.name,Due:new Date(row.due_at).toLocaleString(),Location:row.location,Instructions:row.instructions,Outcome:row.outcome,'Next action':row.next_action,'Next date':row.next_date||'—'}).map(([label,value])=><div key={label}><dt className="text-sm text-slate-500">{label}</dt><dd className="whitespace-pre-wrap">{value||'—'}</dd></div>)}</dl>{row.project&&<Button onClick={()=>visitUrl(`/projects/${row.project!.id}`)}>Open project</Button>}
    <div className="flex flex-wrap gap-2">{row.actions.map(a=><Button key={a} disabled={busy} onClick={()=>{setAction(a);setError('')}}>{labels[a]}</Button>)}<Button disabled={busy} onClick={()=>load().catch(e=>setError(e.message))}>Reload latest</Button></div>
    {action&&<form onSubmit={save} className="border-t pt-4 space-y-3"><h2 className="font-semibold">{labels[action]}</h2>
      {action==='reassign'&&<Choice label="New employee" required value={employee} onChange={setEmployee} options={workspace.data?.employees.filter(e=>e.branch_id===row.branch.id&&e.id!==row.assigned_employee.id&&e.status==='Active')||[]}/>}
      {action==='participants'&&<MultiSelect label="Team employees" value={participants} onChange={setParticipants} options={workspace.data?.employees.filter(e=>e.branch_id===row.branch.id&&e.status==='Active')||[]}/>}
      {action==='reschedule'&&<TextField label="New due date and time" required type="datetime-local" value={due} onChange={setDue}/>}
      {action==='submit'&&<><VisitMeetingFields value={meeting} onChange={setMeeting}/><label className="block text-[12.5px] font-medium text-slate-700">Work performed / outcome<span className="text-red-500 ml-0.5">*</span><textarea aria-label="Work performed / outcome" required maxLength={4000} rows={3} className={textareaBaseClass} value={report.outcome} onChange={e=>setReport({...report,outcome:e.target.value})}/></label><TextField label="Actual visit / work time" required type="datetime-local" value={report.occurred_at} onChange={v=>setReport({...report,occurred_at:v})}/><TextField label="Next action" value={report.next_action} onChange={v=>setReport({...report,next_action:v})}/><TextField label="Next action date" type="date" value={report.next_date} onChange={v=>setReport({...report,next_date:v})}/></>}
      <label className="block text-[12.5px] font-medium text-slate-700">Review notes / reason{['return','reassign','participants','reschedule','cancel'].includes(action)&&<span className="text-red-500 ml-0.5">*</span>}<textarea aria-label="Review notes / reason" required={['return','reassign','participants','reschedule','cancel'].includes(action)} maxLength={4000} rows={3} className={textareaBaseClass} value={notes} onChange={e=>setNotes(e.target.value)}/></label><div className="flex gap-2"><Button disabled={busy} type="submit" variant="primary">Confirm {action}</Button><Button disabled={busy} variant="secondary" onClick={()=>setAction('')}>Cancel</Button></div>
    </form>}</section>
    <section className="bg-white border rounded-lg p-5 space-y-3"><h2 className="font-semibold">Site photos and documents</h2><p className="text-sm">PNG, JPEG, WebP or PDF, up to 5 MB each. Downloads require access to this work.</p>{(row.attachments||[]).map(a=><p key={a.id}><a className="text-blue-800 underline" href={url(`work/${id}/attachments/${a.id}`)}>{a.name}</a>{/\.(png|jpe?g|webp)$/i.test(a.name)&&<img className="mt-2 max-h-40 max-w-xs rounded border" alt={a.caption||a.name} loading="lazy" src={url(`work/${id}/attachments/${a.id}`,{preview:1})}/>}<span className="block text-xs text-slate-500">{a.caption} {a.uploaded_by} {new Date(a.created_at).toLocaleString()}</span></p>)}{!['Approved','Cancelled'].includes(row.status)&&<div className="flex flex-wrap gap-3"><input ref={fileInput} aria-label="Site photo or document" type="file" multiple accept=".png,.jpg,.jpeg,.webp,.pdf"/><TextField label="Photo / document notes" value={caption} onChange={setCaption}/><Button disabled={busy} onClick={upload}>Upload attachment</Button></div>}</section>
    <section className="bg-white border rounded-lg p-5 space-y-3"><LinkedCustomForms target="work" record={row.id} branch={row.branch.id}/><h2 className="font-semibold">Work and reassignment history</h2>{row.history.map(event=><article key={event.id} className="border-t pt-3"><strong>{event.action} · {event.actor}</strong><p>{new Date(event.created_at).toLocaleString()} · {event.snapshot.employee} · {event.snapshot.status}</p><p className="whitespace-pre-wrap">{event.notes}</p>{event.snapshot.outcome&&<p>{event.snapshot.outcome}</p>}{event.snapshot.met_contacts?.map((p,i)=><p key={i} className="text-xs">{p.name} | {p.phone} | {p.role} | {p.company}</p>)}{event.snapshot.discussed&&<p className="text-xs whitespace-pre-wrap">Discussed: {event.snapshot.discussed}</p>}{event.snapshot.employees?.length&&<p className="text-xs">Team: {event.snapshot.employees.map(e=>e.name).join(', ')}</p>}</article>)}</section>
  </>}</div>;
}
