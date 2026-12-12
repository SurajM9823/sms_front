import {ProjectWork} from './ProjectWork';
import {LinkedCustomForms} from '../pages/CustomFormEntry';
import {visitUrl} from '../navigation';
import React,{useEffect,useRef,useState} from 'react';
import {CheckCircle2} from 'lucide-react';
import {get,mutate,url} from '../api/workspace';
import {uploadProjectAttachments} from '../api/attachments';
import {Button} from './ui/Button';
import {StatusBadge} from './ui/StatusBadge';
import {inputBaseClass,textareaBaseClass} from './ui/FormControls';
import {ProjectForm,ProjectFields,emptyProject,projectPayload,projectCustomers,Catalog} from './ProjectForm';
import {useWorkspace} from '../context/WorkspaceContext';
type P={id:number;name:string;customer:{id:number;name:string;mobile:string};inquiry_id:number|null;inquiry:{id:number;status:string}|null;branch:{id:number;name:string};project_type_id:number|null;stage_id:number|null;project_type:string|null;stage:string|null;assigned_employee:{id:number;name:string}|null;status:string;site_address:string;expected_quantity:string|null;quantity_unit:string;estimated_value:string|null;currency:string;expected_completion:string|null;notes:string;interested_materials:string[];attachments?:{id:number;name:string;caption:string;uploaded_by:string;created_at:string}[];contacts:{id:number;role:string;name:string;mobile:string;email:string;organization_name:string;address:string;notes:string}[];activities:{id:number;type:string;notes:string;occurred_at:string}[];stage_history:{id:number;from_stage:string;to_stage:string;reason:string;changed_at:string}[]};
export function ProjectDetail({id,onClose}:{id:number;onClose:()=>void}){
 const workspace=useWorkspace();
 const[p,setP]=useState<P|null>(null),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[editing,setEditing]=useState(false),[f,setF]=useState<ProjectFields>(emptyProject),[catalog,setCatalog]=useState<Catalog>({types:[],stages:[]}),[customers,setCustomers]=useState<{id:number;name:string;mobile:string}[]>([]),[phase,setPhase]=useState(''),[reason,setReason]=useState('');
 const[contact,setContact]=useState({role:'Company',name:'',organization_name:'',mobile:'',email:'',address:'',notes:''}),[activity,setActivity]=useState({activity_type:'Site visit',notes:''});
 const documentInput=useRef<HTMLInputElement>(null);
 const load=async()=>{const [p,k,c]=await Promise.all([get<P>(`projects/${id}`),get<Catalog>('project-catalogs'),projectCustomers()]);setP(p);setCatalog(k);setCustomers(c.some(x=>x.id===p.customer.id)?c:[p.customer,...c]);setPhase(p.stage||'');setF({...emptyProject,...Object.fromEntries(Object.keys(emptyProject).map(key=>[key,String((p as unknown as Record<string,unknown>)[key]??'')])),customer:String(p.customer.id),branch:String(p.branch.id),project_type:String(p.project_type_id||''),stage:String(p.stage_id||''),assigned_employee:String(p.assigned_employee?.id||'')});};
 useEffect(()=>{load().catch(e=>setError(e.message))},[id]);
 const uploadDocuments=async()=>{const files=Array.from(documentInput.current?.files||[]);if(!files.length){setError('Choose one or more project documents first.');return}setBusy(true);setError('');try{const count=await uploadProjectAttachments(id,files);setMessage(`${count} project document(s) uploaded.`);if(documentInput.current)documentInput.current.value='';await load()}catch(e){setError((e as Error).message);await load().catch(loadError=>setError(loadError.message))}finally{setBusy(false)}};
 const run=async(action:()=>Promise<unknown>,message:string)=>{setBusy(true);setError('');try{await action();await load();setMessage(message)}catch(e){setError((e as Error).message)}finally{setBusy(false)}};
 const card='bg-white border border-slate-200 rounded-[6px] p-5 space-y-4';
 return <div className="space-y-5">
  <div className="flex flex-wrap justify-between items-start gap-3">
   <div>
    <div className="flex items-center gap-2.5 flex-wrap">
     <h1 className="text-xl font-semibold text-[#0F172A]">{p?.name||'Project details'}</h1>
     {p&&<StatusBadge status={p.status}/>}
    </div>
    <p className="text-[13px] text-slate-600 mt-0.5">{p?.customer.name} · {p?.customer.mobile}</p>
    {p?.inquiry&&<p className="text-sm text-slate-600 mt-1">Linked inquiry #{p.inquiry.id} · {p.inquiry.status} <Button size="sm" variant="ghost" onClick={()=>visitUrl(`/customers/${p.customer.id}/inquiries`)}>Open inquiry</Button></p>}
   </div>
   <div className="flex flex-wrap items-center gap-2">
    {p&&p.status!=='Completed'&&(
     <Button
      size="sm"
      disabled={busy}
      onClick={()=>void run(()=>mutate(`projects/${id}`,{status:'Completed'},'PATCH'),'Project marked as Completed.')}
      className="!bg-[#16a34a] !text-white !border-[#16a34a] hover:!bg-[#15803d]"
     >
      <CheckCircle2 className="w-3.5 h-3.5"/>
      Mark Completed
     </Button>
    )}
    <Button size="sm" onClick={onClose} variant="secondary">Back to projects</Button>
   </div>
  </div>
  {error&&<p role="alert" className="bg-red-50 border border-red-200 rounded p-3 text-sm text-red-700">{error}</p>}
  {message&&<p role="status" className="bg-green-50 border border-green-200 rounded p-3 text-sm text-green-800">{message}</p>}
  {!p?<p className="text-sm text-slate-500">Loading project...</p>:<>
  <section className={card}>
   <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-100 pb-3">
    <h2 className="text-[14px] font-semibold text-[#0F172A]">Project information</h2>
    <div className="flex flex-wrap items-center gap-2">
     <Button size="sm" variant="secondary" onClick={()=>visitUrl(`/work?project=${p.id}&customer=${p.customer.id}&branch=${p.branch.id}`)}>Tasks, site visits &amp; issues</Button>
     {!editing&&<Button size="sm" variant="primary" onClick={()=>setEditing(true)}>Edit project</Button>}
    </div>
   </div>
   {editing?<form className="space-y-4" onSubmit={e=>{e.preventDefault();void run(async()=>{await mutate(`projects/${id}`,{...projectPayload(f),interested_materials:p.interested_materials||[],reason},'PATCH');setEditing(false)},'Project saved.')}}>
    <ProjectForm value={f} onChange={setF} catalog={catalog} customers={customers}/>
    <label className="block text-[12.5px] font-medium text-slate-700">Reason for phase change<input aria-label="Reason for phase change" className={inputBaseClass} value={reason} onChange={e=>setReason(e.target.value)}/></label>
    <div className="flex gap-2 pt-3 border-t border-slate-200"><Button disabled={busy} type="submit" variant="primary">{busy?'Saving...':'Save changes'}</Button><Button disabled={busy} type="button" variant="secondary" onClick={()=>{setEditing(false);void load()}}>Cancel edit</Button></div>
   </form>:<dl className="record-facts grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">{[['Customer',`${p.customer.name} - ${p.customer.mobile}`],['Branch',p.branch.name],['Assigned employee',p.assigned_employee?.name],['Project type',p.project_type],['Phase',p.stage],['Status',p.status],['Site address',p.site_address],['Quantity',`${p.expected_quantity||'-'} ${p.quantity_unit}`],['Estimated value',`${p.currency} ${p.estimated_value||'-'}`],['Expected completion',p.expected_completion],['Notes',p.notes]].map(([key,value])=><div key={key}><dt className="text-[11.5px] font-medium text-slate-500">{key}</dt><dd className="text-[13px] text-[#0F172A] mt-0.5 whitespace-pre-wrap">{value||'-'}</dd></div>)}</dl>}
  </section>
  <section className={card}>
   <h2 className="text-[14px] font-semibold text-[#0F172A] border-b border-slate-100 pb-2">Change phase</h2>
   <form className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end" onSubmit={e=>{e.preventDefault();void run(()=>mutate(`projects/${id}/stage`,{stage:phase,reason}),'Phase updated.')}}>
    <label className="block text-[12.5px] font-medium text-slate-700">Phase<span className="text-red-500 ml-0.5">*</span><select aria-label="Phase" required className={inputBaseClass} value={phase} onChange={e=>setPhase(e.target.value)}><option value="">Select phase</option>{catalog.stages.map(s=><option key={s.id}>{s.name}</option>)}</select></label>
    <label className="block text-[12.5px] font-medium text-slate-700">Reason<input aria-label="Reason" className={inputBaseClass} value={reason} onChange={e=>setReason(e.target.value)}/></label>
    <div><Button disabled={busy||phase===p.stage} type="submit" variant="primary">Change phase</Button></div>
   </form>
   <div className="pt-2">
    <h3 className="text-[12.5px] font-semibold text-slate-700 mb-2">Phase history</h3>
    {p.stage_history.length?<div className="space-y-1.5">{p.stage_history.map(h=><p key={h.id} className="text-[12.5px] text-slate-700">{h.from_stage||'Start'} → <strong>{h.to_stage}</strong>{h.reason?` · ${h.reason}`:''} <span className="text-xs text-slate-500 ml-1">{new Date(h.changed_at).toLocaleString()}</span></p>)}</div>:<p className="text-xs text-slate-500">No phase changes recorded.</p>}
   </div>
  </section>
  <LinkedCustomForms target="project" record={p.id} branch={p.branch.id}/>
  <ProjectWork project={{id:p.id,name:p.name}} customer={{id:p.customer.id,name:p.customer.name}} branch={p.branch}/>
  <section className={card}>
   <h2 className="text-[14px] font-semibold text-[#0F172A] border-b border-slate-100 pb-2">Project documents</h2>
   <p className="text-sm text-slate-600">Upload up to 20 PNG, JPEG, WebP, or PDF files, up to 5 MB each.</p>
   {p.attachments?.length?<div className="space-y-2">{p.attachments.map(document=><article key={document.id} className="border-t border-slate-100 pt-2 text-sm"><a className="text-blue-800 underline" href={url(`projects/${id}/attachments/${document.id}`)}>{document.name}</a><p className="text-xs text-slate-500">{document.caption} {document.uploaded_by} {new Date(document.created_at).toLocaleString()}</p></article>)}</div>:<p className="text-sm text-slate-500">No project documents uploaded.</p>}
   {workspace.data?.permissions?.manage_employees&&<div className="flex flex-wrap items-end gap-3"><label className="block text-[12.5px] font-medium text-slate-700">Add project documents<input ref={documentInput} aria-label="Project documents" className="mt-1 block w-full text-sm" type="file" multiple accept=".png,.jpg,.jpeg,.webp,.pdf" disabled={busy}/></label><Button disabled={busy} onClick={()=>void uploadDocuments()}>{busy?'Uploading...':'Upload documents'}</Button></div>}
  </section>
  <section className={card}>
   <h2 className="text-[14px] font-semibold text-[#0F172A] border-b border-slate-100 pb-2">Project contacts</h2>
   {p.contacts.length>0&&<div className="grid md:grid-cols-2 gap-3">{p.contacts.map(c=><article key={c.id} className="border border-slate-200 rounded-[4px] p-3 text-[12.5px] bg-slate-50/50"><strong className="text-[#0F172A]">{c.role}: {c.name}</strong>{c.organization_name&&<p className="text-slate-600">{c.organization_name}</p>}<p className="text-slate-600">{c.mobile} {c.email}</p>{c.address&&<p className="text-slate-500">{c.address}</p>}{c.notes&&<p className="text-slate-500 mt-1">{c.notes}</p>}</article>)}</div>}
   <form className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4" onSubmit={e=>{e.preventDefault();void run(async()=>{await mutate(`projects/${id}/contacts`,contact);setContact({...contact,name:'',mobile:'',email:'',organization_name:'',address:'',notes:''})},'Contact added.')}}>
    <label className="block text-[12.5px] font-medium text-slate-700">Contact role<select aria-label="Contact role" className={inputBaseClass} value={contact.role} onChange={e=>setContact({...contact,role:e.target.value})}>{['Company','Consultant','Contractor','Owner','Other'].map(r=><option key={r}>{r}</option>)}</select></label>
    {(['name','organization_name','mobile','email','address','notes'] as const).map(key=><label key={key} className="block text-[12.5px] font-medium text-slate-700 capitalize">{key.replaceAll('_',' ')}{key==='name'&&<span className="text-red-500 ml-0.5">*</span>}<input required={key==='name'} type={key==='email'?'email':'text'} className={inputBaseClass} value={contact[key]} onChange={e=>setContact({...contact,[key]:e.target.value})}/></label>)}
    <div className="sm:col-span-2 lg:col-span-3"><Button disabled={busy} type="submit" variant="primary">Add contact</Button></div>
   </form>
  </section>
  <section className={card}>
   <h2 className="text-[14px] font-semibold text-[#0F172A] border-b border-slate-100 pb-2">Project activity and outcomes</h2>
   <form className="space-y-4" onSubmit={e=>{e.preventDefault();void run(async()=>{await mutate(`projects/${id}/activities`,activity);setActivity({...activity,notes:''})},'Activity added.')}}>
    <div className="grid sm:grid-cols-2 gap-4">
     <label className="block text-[12.5px] font-medium text-slate-700">Activity type<span className="text-red-500 ml-0.5">*</span><input required maxLength={40} className={inputBaseClass} value={activity.activity_type} onChange={e=>setActivity({...activity,activity_type:e.target.value})}/></label>
    </div>
    <label className="block text-[12.5px] font-medium text-slate-700">Activity notes / outcome<span className="text-red-500 ml-0.5">*</span><textarea required maxLength={4000} rows={3} className={textareaBaseClass} value={activity.notes} onChange={e=>setActivity({...activity,notes:e.target.value})}/></label>
    <Button disabled={busy} type="submit" variant="primary">Add activity</Button>
   </form>
   <div className="pt-2">
    <h3 className="text-[12.5px] font-semibold text-slate-700 mb-2">Activity history</h3>
    {p.activities.length?p.activities.map(a=><article key={a.id} className="border-t border-slate-100 pt-3 text-[13px]"><strong className="text-[#0F172A]">{a.type}</strong><p className="whitespace-pre-wrap text-slate-700 mt-0.5">{a.notes}</p><time className="text-xs text-slate-500">{new Date(a.occurred_at).toLocaleString()}</time></article>):<p className="text-xs text-slate-500">No activity recorded.</p>}
   </div>
  </section>
  </>}
 </div>;
}
