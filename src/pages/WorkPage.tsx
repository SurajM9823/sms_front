import {PdfDownloadButton} from '../components/PdfDownloadButton';
import {MapLink} from '../components/MapLink';
import {isLocationLabel} from '../utils/mapLocations';
import {LinkedCustomForms} from './CustomFormEntry';
import {MultiSelect} from '../components/ui/MultiSelect';
import {ProductCategorySelect} from '../components/ProductCategorySelect';
import {VisitMeetingFields,MeetingFields,MetContact} from '../components/VisitMeetingFields';
import React, {useEffect, useRef, useState} from 'react';
import {get, mutate, Directory} from '../api/workspace';
import {uploadWorkAttachments} from '../api/attachments';
import {useWorkspace} from '../context/WorkspaceContext';
import {useAuth} from '../context/AuthContext';
import {useRoute, visitUrl} from '../navigation';
import {Button} from '../components/ui/Button';
import {PageHeader} from '../components/ui/PageHeader';
import {StatusBadge} from '../components/ui/StatusBadge';
import {Tabs} from '../components/ui/Tabs';
import {ActivityTimeline, ActivityTimelineEntry} from '../components/ActivityTimeline';
import {AttachmentGallery} from '../components/AttachmentGallery';
import {Drawer} from '../components/ui/Drawer';
import {inputBaseClass, textareaBaseClass} from '../components/ui/FormControls';
import {useDirectory, LiveTable, ServerPagination, TextField, Notice, ExportActions, FilterCard, filterControlClass} from '../components/WorkspaceUI';
import {projectCustomers} from '../components/ProjectForm';
import {SearchSelect} from '../components/ui/SearchSelect';
import {SiteLocationPicker} from '../components/SiteLocationPicker';

export const workTypes = ['Site visit', 'Measurement', 'Meeting', 'Quotation', 'Project issue', 'Office task', 'General work', 'Calendar event', 'Other'];
export const workStatuses = ['Assigned', 'In Progress', 'Submitted', 'Approved', 'Returned', 'Cancelled'];
export interface WorkRecord {
  id: number; title: string; work_type: string; priority: string; status: string;
  customer: {id: number; name: string; mobile: string} | null; branch: {id: number; name: string};
  project: {id: number; name: string} | null; inquiry_id: number | null;
  assigned_employee: {id: number; name: string}; assigned_employees?:{id:number;name:string}[]; categories?:{id:number;name:string}[]; met_contacts?:MetContact[]; discussed?:string; latitude?:string|null; longitude?:string|null;
  due_at: string; location: string; instructions: string; outcome: string; next_action: string;
  next_date: string | null; occurred_at: string | null; created_at: string; created_by: string;
  version: number; overdue: boolean; actions: string[];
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
  const [customers,setCustomers]=useState<{id:number;name:string;mobile:string}[]>([]),[projects,setProjects]=useState<{id:number;name:string;branch:{id:number};customer:{id:number;name:string;mobile:string};site_address?:string;inquiry_id?:number;assigned_employee?:{id:number}}[]>([]),[inquiries,setInquiries]=useState<{id:number;requirements:string;branch:{id:number};customer_id:number;customer_name:string;customer_mobile:string;customer_site_address?:string;assigned_employee?:{id:number}}[]>([]);
  const empty={title:'',work_type:'Site visit',priority:'Medium',customer:'',inquiry:'',project:'',branch:'',assigned_employee:'',due_at:'',location:'',latitude:'',longitude:'',instructions:''};
  const [draft,setDraft]=useState(empty),[requestId,setRequestId]=useState('');
  const [team,setTeam]=useState<number[]>([]),[categories,setCategories]=useState<number[]>([]),[categoryBusy,setCategoryBusy]=useState(false);
  useEffect(()=>{if(!open)return;let live=true;projectCustomers().then(x=>{if(live)setCustomers(x)}).catch(e=>setError(e.message));return()=>{live=false}},[open]);
  useEffect(()=>{
    if(!open||!draft.branch){setProjects([]);setInquiries([]);return}
    const controller=new AbortController();
    async function load(){
      const allProjects: typeof projects=[];const allInquiries:typeof inquiries=[];
      for(const path of ['projects','inquiries']){
        let page=1,total=1;
        do {const data=await get<Directory<any>>(path,{branch:draft.branch,...(draft.customer?{customer:draft.customer}:{}),page,page_size:100},controller.signal);if(path==='projects')allProjects.push(...data.results);else allInquiries.push(...data.results);total=data.total_pages;page++}while(page<=total);
      }
      if(!controller.signal.aborted){setProjects(allProjects);setInquiries(allInquiries)}
    }
    load().catch(e=>{if(!controller.signal.aborted)setError(e.message)});return()=>controller.abort();
  },[open,draft.branch,draft.customer]);
  useEffect(()=>{
    if(!open||!draft.project)return;
    const selected=projects.find(project=>String(project.id)===draft.project);
    if(!selected)return;
    setCustomers(current=>current.some(customer=>customer.id===selected.customer.id)?current:[selected.customer,...current]);
    setDraft(current=>current.project!==String(selected.id)?current:{...current,customer:String(selected.customer.id),inquiry:current.inquiry||String(selected.inquiry_id||''),location:current.location||selected.site_address||''});
  },[open,draft.project,projects]);
  useEffect(()=>{
    if(!open||!draft.inquiry)return;
    const selected=inquiries.find(inquiry=>String(inquiry.id)===draft.inquiry);
    if(!selected)return;
    setCustomers(current=>current.some(customer=>customer.id===selected.customer_id)?current:[{id:selected.customer_id,name:selected.customer_name,mobile:selected.customer_mobile},...current]);
    setDraft(current=>current.inquiry!==String(selected.id)?current:{...current,customer:String(selected.customer_id),project:current.customer&&current.customer!==String(selected.customer_id)?'':current.project,location:current.location||selected.customer_site_address||''});
  },[open,draft.inquiry,inquiries]);
  const filter=(key:string,value:string)=>{setFilters(x=>({...x,[key]:value}));setPage(1)};
  function add(){
    const branch=params.get('branch')||String(workspace.data?.branches.find(b=>b.status!=='Inactive')?.id||'');
    const own=workspace.data?.employees.find(e=>e.user_id===user?.id);
    setDraft({...empty,branch,customer:params.get('customer')||'',inquiry:params.get('inquiry')||'',project:params.get('project')||'',assigned_employee:own?String(own.id):'',due_at:localInput(new Date(Date.now()+3600000))});
    setTeam(own?[own.id]:[]);setCategories([]);setCreateFiles([]);setCreatedWorkId(null);setRequestId(crypto.randomUUID());setError('');setOpen(true);
  }
  async function save(e:React.FormEvent){
    e.preventDefault();if(busy||categoryBusy)return;setBusy(true);setError('');
    try {let workId=createdWorkId;if(!workId){const record=await mutate<WorkRecord>('work',{...draft,due_at:new Date(draft.due_at).toISOString(),customer:draft.customer?Number(draft.customer):null,branch:Number(draft.branch),project:draft.project?Number(draft.project):null,inquiry:draft.inquiry?Number(draft.inquiry):null,latitude:draft.latitude||null,longitude:draft.longitude||null,assigned_employee:Number(draft.assigned_employee),assigned_employees:[...new Set([...team,Number(draft.assigned_employee)])],categories,request_id:requestId});workId=record.id;setCreatedWorkId(record.id)}if(createFiles.length)await uploadWorkAttachments(workId,createFiles);setOpen(false);visitUrl(`/work/${workId}`)}catch(e){setError((e as Error).message)}finally{setBusy(false)}
  }
  if(route.workId)return <WorkDetail id={route.workId}/>;
  return <div className="space-y-4"><PageHeader title="Tasks & site visits" description="Assign internal work, visits and project tasks, then submit outcomes for review." actions={<Button variant="primary" onClick={add}>Add work / site visit</Button>}/>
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
      {label:'Customer / project',cell:r=><>{r.customer?.name||'Internal task'}<p>{r.customer?.mobile||''}</p><p>{r.project?.name}</p></>},
      {label:'Employees',cell:r=>r.assigned_employees?.map(e=>e.name).join(', ')||r.assigned_employee.name},{label:'Products / categories',cell:r=>r.categories?.map(c=>c.name).join(', ')||'-'},{label:'Branch',cell:r=>r.branch.name},{label:'Status',cell:r=><>{r.status}{r.overdue&&<p className="text-red-700">Overdue</p>}</>},
      {label:'Due',cell:r=>new Date(r.due_at).toLocaleString()},{label:'Location',cell:r=><MapLink value={r.location} latitude={r.latitude} longitude={r.longitude}/>},{label:'People met',cell:r=>r.met_contacts?.map(p=>`${p.name} ${p.phone}`).join('; ')||'-'},{label:'Discussed',cell:r=>r.discussed||'-'},{label:'Outcome / next action',cell:r=><>{r.outcome}<p>{r.next_action} {r.next_date}</p></>}
    ]}/><ServerPagination data={directory.data} setPage={setPage} setSize={setSize}/>
    <Drawer open={open} onClose={()=>{if(!busy)setOpen(false)}} title="Add work / site visit" widthClass="max-w-2xl"><form onSubmit={save} className="space-y-5"><Notice error={error}/>{createdWorkId&&<p role="status" className="text-sm text-amber-800">Work has been created. Retry to finish uploading its selected documents.</p>}<fieldset disabled={busy||createdWorkId!==null} className="grid sm:grid-cols-2 gap-4">
      <TextField label="Title / issue" required value={draft.title} onChange={v=>setDraft({...draft,title:v})}/>
      <Choice label="Work type" required value={draft.work_type} onChange={v=>setDraft({...draft,work_type:v})} options={choices(workTypes)}/>
      <SearchSelect label="Customer (optional)" value={draft.customer} onChange={v=>setDraft(current=>({...current,customer:v,project:'',inquiry:''}))} options={customers.map(c=>({id:c.id,name:c.name,detail:c.mobile}))}/>
      <Choice label="Branch" required value={draft.branch} onChange={v=>{setDraft({...draft,branch:v,assigned_employee:'',project:'',inquiry:''});setTeam([])}} options={workspace.data?.branches.filter(b=>b.status!=='Inactive')||[]}/>
      <SearchSelect label="Project (optional)" value={draft.project} onChange={v=>{const selected=projects.find(p=>String(p.id)===v);const lead=workspace.data?.employees.find(e=>e.id===selected?.assigned_employee?.id&&String(e.branch_id)===draft.branch&&e.status==='Active'&&(workspace.data?.permissions.manage_employees||e.user_id===user?.id));if(selected)setCustomers(current=>current.some(c=>c.id===selected.customer.id)?current:[selected.customer,...current]);setDraft(current=>({...current,project:v,customer:selected?String(selected.customer.id):current.customer,inquiry:selected?.inquiry_id?String(selected.inquiry_id):current.inquiry,assigned_employee:lead?String(lead.id):current.assigned_employee,location:selected?.site_address||current.location,latitude:'',longitude:''}))}} options={projects.filter(p=>String(p.branch.id)===draft.branch&&(!draft.customer||String(p.customer.id)===draft.customer)).map(p=>({id:p.id,name:p.name,detail:p.customer.name}))}/>
      <SearchSelect label="Inquiry (optional)" value={draft.inquiry} onChange={v=>{const selected=inquiries.find(i=>String(i.id)===v);const lead=workspace.data?.employees.find(e=>e.id===selected?.assigned_employee?.id&&String(e.branch_id)===draft.branch&&e.status==='Active'&&(workspace.data?.permissions.manage_employees||e.user_id===user?.id));if(selected)setCustomers(current=>current.some(c=>c.id===selected.customer_id)?current:[{id:selected.customer_id,name:selected.customer_name,mobile:selected.customer_mobile},...current]);setDraft(current=>({...current,inquiry:v,customer:selected?String(selected.customer_id):current.customer,project:selected&&current.customer&&String(selected.customer_id)!==current.customer?'':current.project,assigned_employee:lead?String(lead.id):current.assigned_employee,location:selected?.customer_site_address||current.location,latitude:'',longitude:''}))}} options={inquiries.filter(i=>String(i.branch.id)===draft.branch&&(!draft.customer||String(i.customer_id)===draft.customer)).map(i=>({id:i.id,name:`#${i.id} ${i.requirements}`,detail:`${i.customer_name} · ${i.customer_mobile}`}))}/>
      <SearchSelect label="Lead employee" required value={draft.assigned_employee} onChange={v=>setDraft({...draft,assigned_employee:v})} options={workspace.data?.employees.filter(e=>String(e.branch_id)===draft.branch&&e.status==='Active'&&(workspace.data?.permissions.manage_employees||e.user_id===user?.id)).map(e=>({id:e.id,name:e.name}))||[]}/>
      <MultiSelect label="Additional employees" value={team} onChange={setTeam} options={workspace.data?.employees.filter(e=>String(e.branch_id)===draft.branch&&e.status==='Active'&&(workspace.data?.permissions.manage_employees||e.user_id===user?.id))||[]}/>
      <ProductCategorySelect value={categories} onChange={setCategories} onBusyChange={setCategoryBusy}/>
      <Choice label="Priority" required value={draft.priority} onChange={v=>setDraft({...draft,priority:v})} options={choices(['High','Medium','Low'])}/>
      <TextField label="Due date and time" type="datetime-local" required value={draft.due_at} onChange={v=>setDraft({...draft,due_at:v})}/>
      <SiteLocationPicker value={{location:draft.location,latitude:draft.latitude,longitude:draft.longitude}} onChange={value=>setDraft(current=>({...current,...value}))}/>
      <label className="block text-[12.5px] font-medium text-slate-700 sm:col-span-2">Instructions / issue description<textarea maxLength={4000} rows={3} className={textareaBaseClass} value={draft.instructions} onChange={e=>setDraft({...draft,instructions:e.target.value})}/></label>
    </fieldset><label className="block text-[12.5px] font-medium text-slate-700">Task / visit photos and documents<input aria-label="Task and visit documents" className="mt-1 block w-full text-sm" type="file" multiple accept=".png,.jpg,.jpeg,.webp,.pdf" disabled={busy} onChange={event=>setCreateFiles(Array.from(event.target.files||[]))}/><span className="mt-1 block text-xs font-normal text-slate-500">Choose up to 20 PNG, JPEG, WebP, or PDF files, up to 5 MB each.</span></label><div className="flex justify-end gap-2 pt-3 border-t border-slate-200"><Button disabled={busy} variant="secondary" onClick={()=>setOpen(false)}>Cancel</Button><Button disabled={busy} type="submit" variant="primary">{busy?createdWorkId?'Uploading...':'Saving...':createdWorkId?'Retry document upload':'Save work'}</Button></div></form></Drawer>
  </div>;
}

export function WorkDetail({id,onClose}:{id:number;onClose?:()=>void}) {
  const workspace=useWorkspace();const [row,setRow]=useState<WorkRecord|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[success,setSuccess]=useState('');
  const [action,setAction]=useState(''),[notes,setNotes]=useState(''),[employee,setEmployee]=useState(''),[due,setDue]=useState('');
  const [participants,setParticipants]=useState<number[]>([]),[caption,setCaption]=useState('');
  const [tab,setTab]=useState<'overview'|'report'|'activity'|'documents'|'forms'>(()=>{const value=new URLSearchParams(window.location.search).get('tab');return !onClose&&['overview','report','activity','documents','forms'].includes(value||'')?value as 'overview'|'report'|'activity'|'documents'|'forms':'overview'});
  const [meeting,setMeeting]=useState<MeetingFields>({met_contacts:[],discussed:'',location:'',latitude:'',longitude:''});
  const [report,setReport]=useState({outcome:'',occurred_at:localInput(new Date()),next_action:'',next_date:''});
  const fileInput=useRef<HTMLInputElement>(null);
  async function load(resetDraft=true){const r=await get<WorkRecord>(`work/${id}`);setRow(r);if(resetDraft){setParticipants((r.assigned_employees||[r.assigned_employee]).map(e=>e.id));setMeeting({met_contacts:r.met_contacts||[],discussed:r.discussed||'',location:r.location,latitude:r.latitude||'',longitude:r.longitude||''});setDue(localInput(new Date(r.due_at)));setReport({outcome:r.outcome,occurred_at:r.occurred_at?localInput(new Date(r.occurred_at)):localInput(new Date()),next_action:r.next_action,next_date:r.next_date||''})}}
  useEffect(()=>{const value=new URLSearchParams(window.location.search).get('tab');setTab(!onClose&&['overview','report','activity','documents','forms'].includes(value||'')?value as typeof tab:'overview');load().catch(e=>setError(e.message))},[id]);
  async function upload(){
    const files=Array.from(fileInput.current?.files||[]);if(!files.length){setError('Choose a photo or PDF first.');return}setBusy(true);setError('');let completed=0;
    try{completed=await uploadWorkAttachments(id,files,caption);setSuccess(`${completed} attachment(s) saved.`);setCaption('')}catch(e){setError((e as Error).message)}finally{await load(false).catch(e=>setError(e.message));if(fileInput.current)fileInput.current.value='';setBusy(false)}
  }
  async function save(e:React.FormEvent){e.preventDefault();if(!row||busy)return;setBusy(true);setError('');try{
    await mutate(`work/${id}`,{action,version:row.version,notes,assigned_employee:employee,...(action==='participants'?{assigned_employees:participants}:{}),...(action==='reschedule'?{due_at:new Date(due).toISOString()}:{}),...(action==='submit'?{...report,...meeting,occurred_at:new Date(report.occurred_at).toISOString()}: {})});
    await load();setAction('');setNotes('');setSuccess('Work updated.');
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}}
  const labels:Record<string,string>={start:'Accept / start',submit:'Submit work / visit report',approve:'Approve work',return:'Return for correction',reassign:'Reassign work',reschedule:'Reschedule',cancel:'Cancel work',participants:'Manage team'};
  const timeline:ActivityTimelineEntry[]=row?[
    {id:`created-${row.id}`,title:'Work assigned',date:row.created_at,actor:row.created_by,description:`${row.work_type} · due ${new Date(row.due_at).toLocaleString()}`,status:row.status},
    ...row.history.map(event=>({
      id:`event-${event.id}`,title:labels[event.action]||event.action,date:event.created_at,actor:event.actor,
      description:[
        event.notes,
        event.snapshot.outcome&&`Outcome: ${event.snapshot.outcome}`,
        event.snapshot.met_contacts?.length&&`People met: ${event.snapshot.met_contacts.map(person=>`${person.name} ${person.phone}`).join(', ')}`,
        event.snapshot.discussed&&`Discussed: ${event.snapshot.discussed}`,
        event.snapshot.employees?.length&&`Team: ${event.snapshot.employees.map(person=>person.name).join(', ')}`,
      ].filter(Boolean).join('\n'),
      status:event.snapshot.status,
    })),
  ].map(item=>({...item,pdfPath:`work/${id}/pdf`,pdfActivity:item.id})):[];
  const tabs=[
    {id:'overview',label:'Overview'},
    {id:'report',label:'Visit report'},
    {id:'activity',label:'Activity timeline',count:timeline.length},
    {id:'documents',label:'Documents',count:row?.attachments.length||0},
    {id:'forms',label:'Forms'},
  ];
  return <div className="space-y-4">
    <PageHeader title={row?.title||'Work details'}
      description={row?`${row.customer?`${row.customer.name} · ${row.customer.mobile}`:'Internal task'} · ${row.work_type}`:'Work assignment, visit report and history.'}
      actions={<>{row&&<><StatusBadge status={row.status}/><PdfDownloadButton path={`work/${id}/pdf`} label="Download visit / work PDF" filename={`work-${id}-report.pdf`} iconOnly={false}/></>}<Button size="sm" variant="secondary" onClick={()=>onClose?onClose():visitUrl('/work')}>{onClose?'Close visit':'Back to work'}</Button></>}/>
    <Notice error={error}/>
    {success&&<p role="status" className="rounded border border-green-200 bg-green-50 p-3 text-sm text-green-800">{success}</p>}
    {!row?<p role="status" className="text-sm text-slate-500">Loading work record…</p>:<>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span><span className="text-slate-500">Customer:</span> <strong>{row.customer?.name||'Internal task'}</strong></span>
          {row.project&&<span><span className="text-slate-500">Project:</span> <strong>{row.project.name}</strong></span>}
          {row.inquiry_id&&<span><span className="text-slate-500">Inquiry:</span> <strong>#{row.inquiry_id}</strong></span>}
        </div>
        <div className="flex flex-wrap gap-2">
          {row.project&&<Button size="sm" variant="secondary" onClick={()=>visitUrl(`/projects/${row.project!.id}`)}>Open project</Button>}
          {row.inquiry_id&&row.customer&&<Button size="sm" variant="secondary" onClick={()=>visitUrl(`/customers/${row.customer!.id}/inquiries`)}>Open inquiry #{row.inquiry_id}</Button>}
        </div>
      </div>
      <Tabs tabs={tabs} activeTab={tab} onChange={value=>{setTab(value as typeof tab);if(onClose)return;const params=new URLSearchParams(window.location.search);params.set('tab',value);visitUrl(window.location.pathname+'?'+params)}}/>
      {tab==='overview'&&<section className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
        <div><h2 className="text-sm font-semibold text-slate-900">Assignment details</h2><p className="text-xs text-slate-500">Schedule, ownership and instructions for this visit or task.</p></div>
        <dl className="record-facts grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries({
            Type:row.work_type,Priority:row.priority,Branch:row.branch.name,Due:new Date(row.due_at).toLocaleString(),
            Location:row.location||'—',Instructions:row.instructions||'—',
            'Lead employee':row.assigned_employee.name,
            Employees:row.assigned_employees?.map(person=>person.name).join(', ')||row.assigned_employee.name,
            'Products / categories':row.categories?.map(category=>category.name).join(', ')||'—',
          }).map(([label,value])=><div key={label}><dt className="text-xs font-medium text-slate-500">{label}</dt><dd className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-800">{isLocationLabel(label)?<MapLink value={String(value||'')} latitude={row.latitude} longitude={row.longitude}/>:value||'—'}</dd></div>)}
        </dl>
        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          {row.actions.map(item=><Button key={item} size="sm" disabled={busy} onClick={()=>{setAction(item);setError('');setSuccess('')}}>{labels[item]}</Button>)}
          <Button size="sm" variant="secondary" disabled={busy} onClick={()=>load().catch(cause=>setError((cause as Error).message))}>Reload latest</Button>
        </div>
        {action&&<form onSubmit={save} className="space-y-3 border-t border-slate-100 pt-4">
          <h3 className="text-sm font-semibold text-slate-900">{labels[action]}</h3>
          {action==='reassign'&&<Choice label="New employee" required value={employee} onChange={setEmployee} options={workspace.data?.employees.filter(item=>item.branch_id===row.branch.id&&item.id!==row.assigned_employee.id&&item.status==='Active')||[]}/>}
          {action==='participants'&&<MultiSelect label="Team employees" value={participants} onChange={setParticipants} options={workspace.data?.employees.filter(item=>item.branch_id===row.branch.id&&item.status==='Active')||[]}/>}
          {action==='reschedule'&&<TextField label="New due date and time" required type="datetime-local" value={due} onChange={setDue}/>}
          {action==='submit'&&<>
            <VisitMeetingFields value={meeting} onChange={setMeeting}/>
            <label className="block text-xs font-medium text-slate-700">Work performed / outcome<span className="ml-0.5 text-red-500">*</span>
              <textarea aria-label="Work performed / outcome" required maxLength={4000} rows={3} className={textareaBaseClass} value={report.outcome} onChange={event=>setReport({...report,outcome:event.target.value})}/>
            </label>
            <TextField label="Actual visit / work time" required type="datetime-local" value={report.occurred_at} onChange={value=>setReport({...report,occurred_at:value})}/>
            <TextField label="Next action" value={report.next_action} onChange={value=>setReport({...report,next_action:value})}/>
            <TextField label="Next action date" type="date" value={report.next_date} onChange={value=>setReport({...report,next_date:value})}/>
          </>}
          <label className="block text-xs font-medium text-slate-700">Review notes / reason{['return','reassign','participants','reschedule','cancel'].includes(action)&&<span className="ml-0.5 text-red-500">*</span>}
            <textarea aria-label="Review notes / reason" required={['return','reassign','participants','reschedule','cancel'].includes(action)} maxLength={4000} rows={3} className={textareaBaseClass} value={notes} onChange={event=>setNotes(event.target.value)}/>
          </label>
          <div className="flex gap-2"><Button disabled={busy} type="submit" variant="primary">Confirm {action}</Button><Button disabled={busy} variant="secondary" onClick={()=>setAction('')}>Cancel</Button></div>
        </form>}
      </section>}
      {tab==='report'&&<section className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
        <div><h2 className="text-sm font-semibold text-slate-900">Visit report</h2><p className="text-xs text-slate-500">Recorded outcome, contacts, location and next steps.</p></div>
        {row.outcome||row.discussed||row.met_contacts?.length||row.next_action||row.occurred_at?<dl className="record-facts grid gap-x-6 gap-y-4 sm:grid-cols-2">
          {[
            ['Outcome',row.outcome],['Actual visit time',row.occurred_at?new Date(row.occurred_at).toLocaleString():''],
            ['Discussed',row.discussed],['People met',row.met_contacts?.map(person=>`${person.name} · ${person.phone}${person.role?` · ${person.role}`:''}`).join('\n')],
            ['Location',row.location],['Coordinates',row.latitude&&row.longitude?`${row.latitude}, ${row.longitude}`:''],
            ['Next action',row.next_action],['Next action date',row.next_date],
          ].map(([label,value])=><div key={label}><dt className="text-xs font-medium text-slate-500">{label}</dt><dd className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-800">{isLocationLabel(label)?<MapLink value={String(value||'')} latitude={row.latitude} longitude={row.longitude}/>:value||'—'}</dd></div>)}
        </dl>:<p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">No visit report has been submitted yet.</p>}
      </section>}
      {tab==='activity'&&<section className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
        <div><h2 className="text-sm font-semibold text-slate-900">Work and review timeline</h2><p className="text-xs text-slate-500">Assignment, progress, submission, review and correction history.</p></div>
        <ActivityTimeline items={timeline} emptyText="No work history has been recorded."/>
      </section>}
      {tab==='documents'&&<section className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
        <div><h2 className="text-sm font-semibold text-slate-900">Site photos and documents</h2><p className="text-xs text-slate-500">Images and PDFs can be previewed, with downloads available for each file.</p></div>
        <AttachmentGallery items={row.attachments||[]} basePath={`work/${id}/attachments`} emptyText="No photos or documents uploaded for this work record."/>
        {!['Approved','Cancelled'].includes(row.status)&&<div className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <label className="min-w-0 flex-1 text-xs font-medium text-slate-700">Add photos or documents
            <input ref={fileInput} aria-label="Site photo or document" className="mt-1 block w-full rounded border border-slate-300 bg-white p-2 text-sm file:mr-3 file:rounded file:border-0 file:bg-blue-50 file:px-3 file:py-1 file:text-xs file:font-medium file:text-blue-800" type="file" multiple accept=".png,.jpg,.jpeg,.webp,.pdf" disabled={busy}/>
            <span className="mt-1 block font-normal text-slate-500">Up to 20 files, PNG/JPEG/WebP/PDF, 5 MB each.</span>
          </label>
          <div className="min-w-[220px] flex-1"><TextField label="Photo / document notes" value={caption} onChange={setCaption}/></div>
          <Button disabled={busy} onClick={upload}>{busy?'Uploading...':'Upload selected files'}</Button>
        </div>}
      </section>}
      {tab==='forms'&&<section className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
        <div><h2 className="text-sm font-semibold text-slate-900">Work forms</h2><p className="text-xs text-slate-500">Review custom form submissions linked to this task or visit.</p></div>
        <LinkedCustomForms target="work" record={row.id} branch={row.branch.id}/>
      </section>}
    </>}
  </div>;
}
