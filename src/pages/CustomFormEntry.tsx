import React,{useEffect,useRef,useState} from 'react';
import {FormRecord,FormSubmission,FormValue,FormFile,initialAnswers} from '../api/customForms';
import {get,mutate,Directory,Option} from '../api/workspace';
import {useWorkspace} from '../context/WorkspaceContext';
import {useRoute,visitUrl} from '../navigation';
import {CustomFormFields} from '../components/CustomFormFields';
import {PageHeader} from '../components/ui/PageHeader';
import {Button} from '../components/ui/Button';
import {Drawer} from '../components/ui/Drawer';
import {Modal} from '../components/ui/Modal';
import {formContextQuery,formSourceHref} from '../components/formLinks';
import {SelectField,TextField,Notice,LiveTable,useDirectory,ServerPagination} from '../components/WorkspaceUI';

function drawerWidthForColumns(columns = 2){
 if(columns<=1)return 'max-w-lg';
 if(columns===2)return 'max-w-2xl';
 if(columns===3)return 'max-w-4xl';
 if(columns===4)return 'max-w-5xl';
 return 'max-w-6xl';
}

export function CustomFormEntry({id,onClose,initialRecord,initialBranch,onSaved}:{id:number;onClose?:()=>void;initialRecord?:number;initialBranch?:number;onSaved?:(row:FormSubmission)=>void}){
 useRoute();const params=new URLSearchParams(window.location.search);const requestedRecord=initialRecord!==undefined?String(initialRecord):params.get('record')||'',requestedBranch=initialBranch!==undefined?String(initialBranch):params.get('branch')||'';const locked=initialRecord!==undefined&&initialBranch!==undefined;
 const {data:workspace}=useWorkspace();
 const [form,setForm]=useState<FormRecord|null>(null),[values,setValues]=useState<Record<string,FormValue>>({}),[files,setFiles]=useState<FormFile[]>([]),[branch,setBranch]=useState(requestedBranch),[record,setRecord]=useState(requestedRecord),[search,setSearch]=useState(''),[options,setOptions]=useState<Option[]>([]),[error,setError]=useState(''),[recordError,setRecordError]=useState(''),[busy,setBusy]=useState(false),[uploading,setUploading]=useState(false);
 const reference=useRef(crypto.randomUUID());
 useEffect(()=>{if(!branch&&workspace?.branches.length)setBranch(String(workspace.branches.find(branch=>branch.status!=='Inactive')?.id||''))},[workspace,branch]);
 useEffect(()=>{let active=true;get<FormRecord>(`custom-forms/${id}`).then(result=>{if(active){setForm(result);if(result.schema)setValues(initialAnswers(result.schema))}}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[id]);
 useEffect(()=>{if(!form||form.target==='general'||!branch)return;const controller=new AbortController();setRecordError('');get<Directory<Option>>(`custom-forms/${id}/records`,{branch,search,...(record&&!search?{selected:record}:{})},controller.signal).then(result=>{if(!controller.signal.aborted)setOptions(result.results)}).catch(e=>{if(!controller.signal.aborted)setRecordError(e.message)});return()=>controller.abort()},[id,form?.target,branch,search,record]);
 async function save(e:React.FormEvent){e.preventDefault();if(!form||busy||uploading)return;setBusy(true);setError('');try{const result=await mutate<FormSubmission>(`custom-forms/${id}/submissions`,{version:form.published_version,branch:Number(branch),record:record?Number(record):null,values,request_id:reference.current});if(onSaved)onSaved(result);else visitUrl(`/forms/submissions/${result.id}`)}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 const close=()=>onClose?onClose():visitUrl(formSourceHref(form?.target||'',requestedRecord,id)||'/forms');
 const widthClass=drawerWidthForColumns(form?.schema?.columns);
 return (
  <Drawer open onClose={()=>!busy&&close()} title={form?.schema?.name||'Fill form'} widthClass={widthClass}>
   {!form?<Notice error={error||'Loading form…'}/>:!form.schema||!form.active?<Notice error="This form is not open for submissions."/>:(
    <form onSubmit={save} className="space-y-5">
     <div className="flex justify-end gap-2">
      <Button size="sm" variant="secondary" onClick={()=>visitUrl(`/forms/${id}/report`+(requestedRecord?`?${formContextQuery(form.target,requestedRecord,requestedBranch)}`:''))}>View report</Button>
      <Button size="sm" variant="secondary" onClick={()=>visitUrl('/forms?view=fill')}>All forms</Button>
     </div>
     <section className="bg-slate-50 border border-slate-200 rounded-[6px] p-4 grid sm:grid-cols-3 gap-4">
      {locked?<dl className="record-facts sm:col-span-3 grid sm:grid-cols-2 gap-3"><div><dt>Branch</dt><dd>{workspace?.branches.find(branch=>String(branch.id)===requestedBranch)?.name||requestedBranch}</dd></div><div><dt>Linked record</dt><dd>{options.find(option=>String(option.id)===requestedRecord)?.name||`#${requestedRecord}`}</dd></div></dl>:<><SelectField label="Submission branch" value={branch} all={false} onChange={value=>{setBranch(value);setRecord('');setSearch('');setFiles([]);setValues(initialAnswers(form.schema!))}} options={(workspace?.branches||[]).filter(branch=>branch.status!=='Inactive')}/>
      {form.target!=='general'&&<><TextField label="Find linked record" value={search} onChange={setSearch}/><SelectField label="Linked record" value={record} all={false} onChange={setRecord} options={options}/></>}
      </>}<Notice error={recordError}/>
     </section>
     <section className="bg-white border border-slate-200 rounded-[6px] p-4">
      <CustomFormFields schema={form.schema} values={values} onChange={setValues} formId={id} versionId={form.published_version||undefined} branch={branch} files={files} onFiles={setFiles} onBusy={setUploading}/>
     </section>
     <Notice error={error}/>
     <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
      <Button type="button" variant="secondary" disabled={busy} onClick={close}>Cancel</Button>
      <Button type="submit" disabled={busy||uploading||!!recordError} variant="primary">{busy?'Saving…':'Submit form'}</Button>
     </div>
    </form>
   )}
  </Drawer>
 );
}

export function CustomFormSubmissionPage({id}:{id:number}){
 const [row,setRow]=useState<FormSubmission|null>(null),[values,setValues]=useState<Record<string,FormValue>>({}),[files,setFiles]=useState<FormFile[]>([]),[error,setError]=useState(''),[editing,setEditing]=useState(false),[reason,setReason]=useState(''),[busy,setBusy]=useState(false),[uploading,setUploading]=useState(false);
 const [openHistoryId,setOpenHistoryId]=useState<number|null>(null);
 useEffect(()=>{let active=true;get<FormSubmission>(`custom-form-submissions/${id}`).then(result=>{if(active){setRow(result);setValues(result.values);setFiles(result.files)}}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[id]);
 async function save(e:React.FormEvent){e.preventDefault();if(!row||busy||uploading)return;setBusy(true);setError('');try{const result=await mutate<FormSubmission>(`custom-form-submissions/${id}`,{values,revision:row.revision,reason});setRow(result);setValues(result.values);setFiles(result.files);setEditing(false);setReason('')}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 if(!row)return <Notice error={error||'Loading submission…'}/>;
 return <div className="space-y-4">
  <PageHeader title={row.form} actions={<div className="flex gap-2 flex-wrap"><Button size="sm" variant="secondary" onClick={()=>visitUrl('/forms?view=fill')}>All forms</Button><Button size="sm" variant="secondary" onClick={()=>visitUrl(`/forms/${row.form_id}/new?branch=${row.branch_id}${row.target_id?`&record=${row.target_id}`:''}`)}>Fill another</Button><Button size="sm" variant="secondary" onClick={()=>visitUrl(`/forms/${row.form_id}/report`)}>Report</Button>{row.target_url&&<Button size="sm" variant="secondary" onClick={()=>visitUrl(row.target_url!)}>Open linked record</Button>}{row.can_edit&&!editing&&<Button size="sm" variant="primary" onClick={()=>setEditing(true)}>Correct submission</Button>}</div>}/>
  <section className="bg-white border border-slate-200 rounded-[6px] p-4"><dl className="record-facts grid sm:grid-cols-5 gap-3">{Object.entries({Branch:row.branch,Record:row.target||'—','Submitted by':row.created_by,Submitted:new Date(row.created_at).toLocaleString(),Version:row.version}).map(([key,value])=><div key={key}><dt className="text-[11.5px] font-medium text-slate-600">{key}</dt><dd className="text-[13px] text-[#0F172A] mt-0.5">{value}</dd></div>)}</dl></section>
  <form onSubmit={save} className="space-y-4"><section className="bg-white border border-slate-200 rounded-[6px] p-4"><CustomFormFields schema={row.schema} values={values} onChange={setValues} formId={row.form_id} versionId={row.form_version_id} branch={String(row.branch_id)} files={files} onFiles={setFiles} onBusy={setUploading} disabled={!editing}/></section>{editing&&<div className="bg-white border border-slate-200 rounded-[6px] p-4 space-y-3"><TextField label="Correction reason" required value={reason} onChange={setReason}/><div className="flex gap-2"><Button type="submit" variant="primary" disabled={busy||uploading}>Save correction</Button><Button type="button" variant="secondary" onClick={()=>{setEditing(false);setValues(row.values);setFiles(row.files);setReason('');setError('')}}>Cancel</Button></div></div>}<Notice error={error}/></form>
  <section className="bg-white border border-slate-200 rounded-[6px] overflow-hidden">
   <div className="bg-[#0e6b6e] text-white px-4 py-2.5 text-[13px] font-medium">Submission History ({row.history.length})</div>
   {row.history.length===0?<p className="p-4 text-xs text-slate-600">No edits recorded for this submission.</p>:(
    <div className="divide-y divide-slate-200">
     {row.history.map(history=>{
      const isOpen=openHistoryId===history.id;
      return (
       <div key={history.id} className="p-3.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
         <div><strong className="text-[#0F172A]">{history.actor}</strong> <span className="text-slate-600">· {new Date(history.created_at).toLocaleString()}</span>{history.reason&&<span className="text-slate-700"> · {history.reason}</span>}</div>
         <Button size="sm" variant="secondary" onClick={()=>setOpenHistoryId(isOpen?null:history.id)}>{isOpen?'Hide':'View'}</Button>
        </div>
        {isOpen&&<div className="pt-2 border-t border-slate-100"><CustomFormFields schema={row.schema} values={history.values} onChange={()=>{}} files={row.files} disabled/></div>}
       </div>
      );
     })}
    </div>
   )}
  </section>
 </div>;
}

export function LinkedCustomForms({target,record,branch}:{target:string;record:number;branch:number}){
 const [forms,setForms]=useState<FormRecord[]>([]),[selected,setSelected]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(true),[canDesign,setCanDesign]=useState(false),[revision,setRevision]=useState(0),[search,setSearch]=useState(''),[creating,setCreating]=useState(false),[name,setName]=useState(''),[busy,setBusy]=useState(false),[filling,setFilling]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>{const controller=new AbortController();setLoading(true);setError('');get<Directory<FormRecord>&{can_design?:boolean}>('custom-forms',{target,available:'true',search,page_size:100},controller.signal).then(result=>{if(!controller.signal.aborted){const rows=result.results||[];setForms(rows);setCanDesign(result.can_design===true);const requested=new URLSearchParams(window.location.search).get('custom_form');setSelected(current=>rows.some(form=>String(form.id)===(requested||current))?(requested||current):rows.length===1?String(rows[0].id):'')}}).catch(error=>{if(!controller.signal.aborted)setError(error.message)}).finally(()=>{if(!controller.signal.aborted)setLoading(false)});return()=>controller.abort()},[target,search,revision]);
 const context=formContextQuery(target,record,branch);
 async function create(event:React.FormEvent){event.preventDefault();setBusy(true);setError('');try{const form=await mutate<FormRecord>('custom-forms',{schema:{name,target,columns:4,fields:[]}});visitUrl(`/forms/${form.id}/design?${context}`)}catch(error){setError((error as Error).message)}finally{setBusy(false)}}
 return <section className="space-y-3 border border-slate-200 rounded p-3 bg-white"><div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-slate-600">Use an existing form type or create one. Entries are saved to this record.</p><div className="flex gap-2">{canDesign&&<Button size="sm" onClick={()=>{setName('');setError('');setCreating(true)}}>Create form type</Button>}<Button size="sm" onClick={()=>setRevision(value=>value+1)}>Refresh forms</Button></div></div><TextField label="Search form types" value={search} onChange={setSearch}/>{loading?<p role="status" className="text-xs">Loading forms...</p>:forms.length?<div className="flex items-end gap-3 flex-wrap"><SelectField label="Custom form" value={selected} all={false} onChange={value=>{setSelected(value);setMessage('')}} options={forms.map(form=>({id:form.id,name:form.name}))}/><Button disabled={!selected} onClick={()=>setFilling(true)}>Fill form</Button>{selected&&<Button onClick={()=>visitUrl(`/forms/${selected}/report?${context}`)}>Form report</Button>}</div>:!error&&<p className="text-xs text-slate-600">No published form types available.{!canDesign?' Ask the organization owner to create and publish one.':''}</p>}<Notice error={error}/>{message&&<p role="status" className="text-xs text-green-700">{message}</p>}{selected&&<LinkedFormEntries key={`${selected}:${record}:${revision}`} form={selected} record={record} branch={branch}/>}
 <Modal open={creating} onClose={()=>!busy&&setCreating(false)} title="Create form type"><form onSubmit={create} className="space-y-4"><TextField label="Form name" value={name} onChange={setName} required/><p className="text-xs text-slate-600">Linked to {target==='work'?'tasks / site visits':target==='project'?'projects':target}. Add fields in the designer, then publish.</p><Notice error={error}/><Button type="submit" disabled={busy}>Create and design</Button></form></Modal>
 {filling&&selected&&<CustomFormEntry id={Number(selected)} initialRecord={record} initialBranch={branch} onClose={()=>setFilling(false)} onSaved={()=>{setFilling(false);setRevision(value=>value+1);setMessage('Form submitted and linked to this record.')}}/>}</section>;
}
function LinkedFormEntries({form,record,branch}:{form:string;record:number;branch:number}){
 const [page,setPage]=useState(1),[size,setSize]=useState(15);const directory=useDirectory<FormSubmission>(`custom-forms/${form}/submissions`,{record,branch,page,page_size:size});
 return <div className="space-y-3"><LiveTable rows={directory.data.results} loading={directory.loading} error={directory.error} columns={[{label:'Form',cell:row=>row.form},{label:'Version',cell:row=>row.version},{label:'Submitted by',cell:row=>row.created_by},{label:'Submitted',cell:row=>new Date(row.created_at).toLocaleString()},{label:'Actions',cell:row=><Button size="sm" onClick={()=>visitUrl(`/forms/submissions/${row.id}`)}>Open</Button>}]}/><ServerPagination data={directory.data} setPage={setPage} setSize={value=>{setSize(value);setPage(1)}}/></div>;
}
