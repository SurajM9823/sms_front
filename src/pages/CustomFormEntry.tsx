import React,{useEffect,useRef,useState} from 'react';
import {FormRecord,FormSubmission,FormValue,FormFile,initialAnswers} from '../api/customForms';
import {get,mutate,Directory,Option} from '../api/workspace';
import {useWorkspace} from '../context/WorkspaceContext';
import {useRoute,visitUrl} from '../navigation';
import {CustomFormFields} from '../components/CustomFormFields';
import {PageHeader} from '../components/ui/PageHeader';
import {Button} from '../components/ui/Button';
import {Drawer} from '../components/ui/Drawer';
import {SelectField,TextField,Notice,LiveTable} from '../components/WorkspaceUI';

function drawerWidthForColumns(columns = 2){
 if(columns<=1)return 'max-w-lg';
 if(columns===2)return 'max-w-2xl';
 if(columns===3)return 'max-w-4xl';
 if(columns===4)return 'max-w-5xl';
 return 'max-w-6xl';
}

export function CustomFormEntry({id,onClose}:{id:number;onClose?:()=>void}){
 useRoute();const params=new URLSearchParams(window.location.search);const requestedRecord=params.get('record')||'',requestedBranch=params.get('branch')||'';
 const {data:workspace}=useWorkspace();
 const [form,setForm]=useState<FormRecord|null>(null),[values,setValues]=useState<Record<string,FormValue>>({}),[files,setFiles]=useState<FormFile[]>([]),[branch,setBranch]=useState(requestedBranch),[record,setRecord]=useState(requestedRecord),[search,setSearch]=useState(''),[options,setOptions]=useState<Option[]>([]),[error,setError]=useState(''),[recordError,setRecordError]=useState(''),[busy,setBusy]=useState(false),[uploading,setUploading]=useState(false);
 const reference=useRef(crypto.randomUUID());
 useEffect(()=>{if(!branch&&workspace?.branches.length)setBranch(String(workspace.branches.find(branch=>branch.status!=='Inactive')?.id||''))},[workspace,branch]);
 useEffect(()=>{let active=true;get<FormRecord>(`custom-forms/${id}`).then(result=>{if(active){setForm(result);if(result.schema)setValues(initialAnswers(result.schema))}}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[id]);
 useEffect(()=>{if(!form||form.target==='general'||!branch)return;const controller=new AbortController();setRecordError('');get<Directory<Option>>(`custom-forms/${id}/records`,{branch,search,...(record&&!search?{selected:record}:{})},controller.signal).then(result=>{if(!controller.signal.aborted)setOptions(result.results)}).catch(e=>{if(!controller.signal.aborted)setRecordError(e.message)});return()=>controller.abort()},[id,form?.target,branch,search,record]);
 async function save(e:React.FormEvent){e.preventDefault();if(!form||busy||uploading)return;setBusy(true);setError('');try{const result=await mutate<FormSubmission>(`custom-forms/${id}/submissions`,{version:form.published_version,branch:Number(branch),record:record?Number(record):null,values,request_id:reference.current});visitUrl(`/forms/submissions/${result.id}`)}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 const close=()=>onClose?onClose():visitUrl('/forms');
 const widthClass=drawerWidthForColumns(form?.schema?.columns);
 return (
  <Drawer open onClose={()=>!busy&&close()} title={form?.schema?.name||'Fill form'} widthClass={widthClass}>
   {!form?<Notice error={error||'Loading form…'}/>:!form.schema||!form.active?<Notice error="This form is not open for submissions."/>:(
    <form onSubmit={save} className="space-y-5">
     <div className="flex justify-end gap-2">
      <Button size="sm" variant="secondary" onClick={()=>visitUrl(`/forms/${id}/report`)}>View report</Button>
      <Button size="sm" variant="secondary" onClick={()=>visitUrl('/forms?view=fill')}>All forms</Button>
     </div>
     <section className="bg-slate-50 border border-slate-200 rounded-[6px] p-4 grid sm:grid-cols-3 gap-4">
      <SelectField label="Submission branch" value={branch} all={false} onChange={value=>{setBranch(value);setRecord('');setSearch('');setFiles([]);setValues(initialAnswers(form.schema!))}} options={(workspace?.branches||[]).filter(branch=>branch.status!=='Inactive')}/>
      {form.target!=='general'&&<><TextField label="Find linked record" value={search} onChange={setSearch}/><SelectField label="Linked record" value={record} all={false} onChange={setRecord} options={options}/></>}
      <Notice error={recordError}/>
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
 const [forms,setForms]=useState<FormRecord[]>([]),[selected,setSelected]=useState(''),[rows,setRows]=useState<FormSubmission[]>([]),[error,setError]=useState('');
 useEffect(()=>{const controller=new AbortController();get<Directory<FormRecord>>('custom-forms',{target,available:'true',page_size:100},controller.signal).then(result=>{if(!controller.signal.aborted)setForms(result.results||[])}).catch(e=>{if(!controller.signal.aborted)setError(e.message)});return()=>controller.abort()},[target]);
 useEffect(()=>{if(!selected){setRows([]);return}const controller=new AbortController();get<Directory<FormSubmission>>(`custom-forms/${selected}/submissions`,{record},controller.signal).then(result=>{if(!controller.signal.aborted)setRows(result.results||[])}).catch(e=>{if(!controller.signal.aborted)setError(e.message)});return()=>controller.abort()},[selected,record]);
 if(!forms.length&&!error)return null;
 return <section className="space-y-3 border rounded p-3 bg-white"><div className="flex items-end gap-3 flex-wrap"><SelectField label="Custom form" value={selected} all={false} onChange={setSelected} options={forms.map(form=>({id:form.id,name:form.name}))}/><Button disabled={!selected} onClick={()=>visitUrl(`/forms/${selected}/new?record=${record}&branch=${branch}`)}>Fill form</Button>{selected&&<Button onClick={()=>visitUrl(`/forms/${selected}/report?record=${record}`)}>Form report</Button>}</div><Notice error={error}/>{selected&&<LiveTable rows={rows} loading={false} error="" columns={[{label:'Form',cell:row=>row.form},{label:'Version',cell:row=>row.version},{label:'Submitted by',cell:row=>row.created_by},{label:'Submitted',cell:row=>new Date(row.created_at).toLocaleString()},{label:'Actions',cell:row=><Button size="sm" onClick={()=>visitUrl(`/forms/submissions/${row.id}`)}>Open</Button>}]}/>}</section>;
}
