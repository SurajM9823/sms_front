import {formContextQuery,formSourceHref} from '../components/formLinks';
import React,{useEffect,useState} from 'react';
import {get,mutate,Directory} from '../api/workspace';
import {FormRecord,FormSchema,FormField,fieldTypes,targets,choiceTypes,numericTypes,multiTypes,layoutTypes,initialAnswers} from '../api/customForms';
import {useRoute,visitUrl} from '../navigation';
import {PageHeader} from '../components/ui/PageHeader';
import {Button} from '../components/ui/Button';
import {Modal} from '../components/ui/Modal';
import {useDirectory,LiveTable,ServerPagination,FilterCard,TextField,Notice,filterControlClass} from '../components/WorkspaceUI';
import {CustomFormFields} from '../components/CustomFormFields';
import {CustomFormEntry,CustomFormSubmissionPage} from './CustomFormEntry';
import {CustomFormReport} from './CustomFormReport';

export function CustomFormsPage({reportsOnly=false}:{reportsOnly?:boolean}){
 const route=useRoute();
 if(route.submissionId)return <CustomFormSubmissionPage key={route.submissionId} id={route.submissionId}/>;
 if(route.customFormId){
  if(route.formMode==='design')return <FormDesigner key={route.customFormId} id={route.customFormId}/>;
  if(route.formMode==='report')return <CustomFormReport key={route.customFormId} id={route.customFormId}/>;
  return <><FormDirectory reportsOnly={reportsOnly}/><CustomFormEntry key={String(route.customFormId)+window.location.search} id={route.customFormId}/></>;
 }
 return <FormDirectory reportsOnly={reportsOnly}/>;
}
function FormDirectory({reportsOnly}:{reportsOnly:boolean}){
 useRoute();
 const params=new URLSearchParams(window.location.search),contextTarget=params.get('target')||'',contextRecord=params.get('record')||'',contextBranch=params.get('branch')||'';
 const ready=!reportsOnly&&params.get('view')==='fill';
 const [search,setSearch]=useState(''),[target,setTarget]=useState(contextTarget),[status,setStatus]=useState(''),[page,setPage]=useState(1),[size,setSize]=useState(15),[open,setOpen]=useState(false),[name,setName]=useState(''),[newTarget,setNewTarget]=useState('general'),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{setTarget(contextTarget);setPage(1)},[contextTarget,ready,reportsOnly]);
 const directory=useDirectory<FormRecord>('custom-forms',{search,target,status:ready?'':status,page,page_size:size,...(reportsOnly?{published:'true'}:ready?{available:'true'}:{})});
 const manage=!!(directory.data as Directory<FormRecord>&{can_design?:boolean}).can_design;
 function directoryView(fill:boolean){const next=new URLSearchParams(window.location.search);if(fill)next.set('view','fill');else next.delete('view');setStatus('');setPage(1);visitUrl('/forms'+(next.size?'?'+next.toString():''))}
 function entryUrl(row:FormRecord){const query=new URLSearchParams();if(contextTarget===row.target&&contextRecord){query.set('record',contextRecord);if(contextBranch)query.set('branch',contextBranch)}return `/forms/${row.id}/new`+(query.size?'?'+query.toString():'')}
 async function create(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');try{const result=await mutate<FormRecord>('custom-forms',{schema:{name,target:newTarget,columns:4,fields:[]}});visitUrl(`/forms/${result.id}/design`)}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 return <div className="space-y-4">
  <PageHeader title={reportsOnly?'Custom Form Reports':'Custom Forms'} actions={manage&&!reportsOnly?<Button onClick={()=>{setOpen(true);setName('');setError('')}}>Add form</Button>:undefined}/>
  {!directory.loading&&!directory.error&&!manage&&!reportsOnly&&<p role="status" className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Only the organization owner can create or design custom forms. Sign in with the owner account to add a form.</p>}
  <nav aria-label="Custom form actions" className="flex flex-wrap gap-2">
   <Button variant={!reportsOnly&&!ready?'primary':'secondary'} onClick={()=>directoryView(false)}>All forms</Button>
   <Button variant={ready?'primary':'secondary'} onClick={()=>directoryView(true)}>Ready to fill</Button>
   <Button variant={reportsOnly?'primary':'secondary'} onClick={()=>visitUrl('/reports/custom-forms')}>View reports</Button>
  </nav>
  <FilterCard><TextField label="Search forms" value={search} onChange={value=>{setSearch(value);setPage(1)}}/><Choice label="Record type" value={target} onChange={value=>{setTarget(value);setPage(1)}} options={targets} all/>{!ready&&<Choice label="Form status" value={status} onChange={value=>{setStatus(value);setPage(1)}} options={['Draft','Published','Archived'].map(value=>[value,value])} all/>}<Button onClick={()=>{setSearch('');setTarget('');setStatus('');setPage(1)}}>Clear filters</Button><Button onClick={directory.reload}>Refresh</Button></FilterCard>
  <LiveTable rows={directory.data.results} loading={directory.loading} error={directory.error} columns={[
   {label:'Form',cell:row=>row.active&&row.published_version?<a className="text-teal-800 font-medium hover:underline" href={entryUrl(row)} onClick={e=>{if(!e.ctrlKey&&!e.metaKey){e.preventDefault();visitUrl(entryUrl(row))}}}>{row.name}</a>:row.name},
   {label:'Actions',cell:row=><div className="flex flex-wrap gap-2">{row.active&&row.published_version&&<Button size="sm" variant="primary" onClick={()=>visitUrl(entryUrl(row))}>Fill form</Button>}{row.published_version&&<Button size="sm" onClick={()=>visitUrl(`/forms/${row.id}/report`)}>View report</Button>}{row.can_design&&!reportsOnly&&<Button size="sm" onClick={()=>visitUrl(`/forms/${row.id}/design`)}>Design</Button>}{row.active&&!row.published_version&&<span className="text-xs text-slate-500">Publish to enable entries</span>}</div>},
   {label:'Record type',cell:row=>targets.find(([key])=>key===row.target)?.[1]||row.target},
   {label:'Status',cell:row=>!row.active?'Archived':row.published_version?row.draft_changes?'Unpublished changes':'Published':'Draft'},
   {label:'Version',cell:row=>row.published_number||'?'},
   {label:'Fields',cell:row=>row.field_count},
   {label:'Updated',cell:row=>new Date(row.updated_at).toLocaleString()}
  ]}/>
  <ServerPagination data={directory.data} setPage={setPage} setSize={value=>{setSize(value);setPage(1)}}/>
  <Modal open={open} onClose={()=>!busy&&setOpen(false)} title="Add form"><form onSubmit={create} className="space-y-4"><TextField label="Form name" value={name} onChange={setName} required/><Choice label="Link to" value={newTarget} onChange={setNewTarget} options={targets}/><Notice error={error}/><Button type="submit" disabled={busy}>Create form</Button></form></Modal>
 </div>;
}
export function Choice({label,value,onChange,options,all=false}:{label:string;value:string;onChange:(value:string)=>void;options:string[][];all?:boolean}){return <label className="block text-xs font-medium">{label}<select aria-label={label} className={`block w-full mt-1 ${filterControlClass}`} value={value} onChange={e=>onChange(e.target.value)}>{all&&<option value="">All</option>}{options.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>}

function FormDesigner({id}:{id:number}){
 const contextParams=new URLSearchParams(window.location.search);const contextRecord=contextParams.get('record')||'',contextBranch=contextParams.get('branch')||'';
 const [record,setRecord]=useState<FormRecord|null>(null),[schema,setSchema]=useState<FormSchema|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[field,setField]=useState<FormField|null>(null),[fieldIndex,setFieldIndex]=useState(-1),[preview,setPreview]=useState(false);
 useEffect(()=>{let active=true;get<FormRecord>(`custom-forms/${id}`).then(result=>{if(active){setRecord(result);setSchema(result.draft||result.schema||null)}}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[id]);
 if(!record||!schema)return <Notice error={error||'Loading form…'}/>;
 if(!record.can_design)return <Notice error="Form design is available to the organization administrator."/>;
 const context=contextRecord?`?${formContextQuery(schema.target,contextRecord,contextBranch)}`:'';const source=formSourceHref(schema.target,contextRecord,id);
 function patchField(index:number,patch:Partial<FormField>){setSchema(current=>current?{...current,fields:current.fields.map((field,i)=>i===index?{...field,...patch}:field)}:current)}
 function move(index:number,delta:number){setSchema(current=>{if(!current)return current;const fields=[...current.fields];[fields[index],fields[index+delta]]=[fields[index+delta],fields[index]];return {...current,fields}})}
 function add(){setFieldIndex(-1);setField({key:'f_'+crypto.randomUUID().replaceAll('-',''),label:'',type:'text',span:1,required:false,report_column:true,filterable:false,sortable:false,new_row:false,max_length:500,max_files:1})}
 async function save(action:string){if(!schema||!record)return;setBusy(true);setError('');setMessage('');try{const result=await mutate<FormRecord>(`custom-forms/${id}`,{action,revision:record.revision,schema});setRecord(result);setSchema(result.draft!);setMessage(action==='publish'?'Published.':'Saved.')}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 return <div className="space-y-4"><PageHeader title={record.name} actions={<div className="flex gap-2 flex-wrap"><Button onClick={()=>visitUrl('/forms')}>All forms</Button>{source&&<Button disabled={busy} onClick={()=>visitUrl(source)}>Back to record</Button>}{record.active&&record.published_version&&<Button variant="primary" disabled={busy} onClick={()=>visitUrl(`/forms/${id}/new${context}`)}>Fill form</Button>}{record.published_version&&<Button disabled={busy} onClick={()=>visitUrl(`/forms/${id}/report${context}`)}>View report</Button>}<Button onClick={()=>setPreview(true)}>Preview</Button><Button disabled={busy} onClick={()=>{setSchema(record.draft||record.schema!);setError('');setMessage('')}}>Cancel changes</Button><Button disabled={busy} onClick={()=>void save('save')}>Save draft</Button><Button disabled={busy||!record.active} onClick={()=>void save('publish')}>Publish</Button><Button disabled={busy} onClick={()=>void save(record.active?'archive':'restore')}>{record.active?'Archive':'Restore'}</Button></div>}/>
  {!record.published_version&&<p className="text-xs text-slate-500">Publish the form, then use Fill form to add entries and View report to see submissions.</p>}
  <section className="grid sm:grid-cols-3 gap-4 bg-white border rounded p-4"><TextField label="Form name" value={schema.name} onChange={name=>setSchema({...schema,name})}/><Choice label="Link to" value={schema.target} onChange={target=>{if(!record.published_version&&!contextRecord)setSchema({...schema,target})}} options={record.published_version||contextRecord?targets.filter(([key])=>key===schema.target):targets}/><Choice label="Columns per row" value={String(schema.columns)} onChange={value=>{const columns=Number(value);setSchema({...schema,columns,fields:schema.fields.map(field=>({...field,span:Math.min(field.span,columns)}))})}} options={[1,2,3,4,5].map(value=>[String(value),String(value)])}/></section>
  <Notice error={error}/>{message&&<p role="status" className="text-xs text-green-700">{message}</p>}
  <div className="flex justify-between"><Button onClick={add} disabled={schema.fields.length>=100}>Add field</Button><span className="text-xs text-slate-500">{schema.fields.length} fields · Version {record.published_number||'—'}</span></div>
  <LiveTable rows={schema.fields.map((field,index)=>({...field,id:index}))} loading={false} error="" columns={[{label:'Order',cell:row=>row.id+1},{label:'Label',cell:row=>row.label},{label:'Type',cell:row=>fieldTypes.find(([key])=>key===row.type)?.[1]||row.type},{label:'Width',cell:row=>row.span},...(['required','report_column','filterable','sortable'] as const).map((key,index)=>({label:['Required','Report column','Filter','Sort'][index],cell:(row:FormField&{id:number})=><input type="checkbox" aria-label={`${['Required','Report column','Filter','Sort'][index]} ${row.label}`} checked={row[key]} disabled={layoutTypes.includes(row.type)||(key==='sortable'&&multiTypes.includes(row.type))} onChange={e=>patchField(row.id,{[key]:e.target.checked})}/>})),{label:'Actions',cell:row=><div className="flex gap-2"><button className="text-blue-800 underline" onClick={()=>{setFieldIndex(row.id);setField({...row})}}>Edit</button><button aria-label={`Move ${row.label} up`} disabled={row.id===0} onClick={()=>move(row.id,-1)}>↑</button><button aria-label={`Move ${row.label} down`} disabled={row.id===schema.fields.length-1} onClick={()=>move(row.id,1)}>↓</button><button className="text-blue-800 underline" disabled={schema.fields.length>=100} onClick={()=>setSchema({...schema,fields:[...schema.fields,{...row,key:'f_'+crypto.randomUUID().replaceAll('-',''),label:row.label+' copy'}]})}>Duplicate</button><button className="text-red-700" onClick={()=>setSchema({...schema,fields:schema.fields.filter((_,i)=>i!==row.id)})}>Remove</button></div>} ]}/>
  {field&&<FieldEditor key={field.key} field={field} columns={schema.columns} onClose={()=>setField(null)} onSave={field=>{setSchema({...schema,fields:fieldIndex<0?[...schema.fields,field]:schema.fields.map((old,i)=>i===fieldIndex?field:old)});setField(null)}}/>}
  <Modal open={preview} onClose={()=>setPreview(false)} title={schema.name} maxWidthClass="max-w-7xl"><Preview schema={schema}/></Modal>
 </div>;
}
function Preview({schema}:{schema:FormSchema}){const [values,setValues]=useState(()=>initialAnswers(schema));return <CustomFormFields schema={schema} values={values} onChange={setValues} preview/>}
function FieldEditor({field,columns,onClose,onSave}:{field:FormField;columns:number;onClose:()=>void;onSave:(field:FormField)=>void}){
 const [draft,setDraft]=useState(field),[optionsText,setOptionsText]=useState((field.options||[]).map(option=>option.label).join('\n')),[error,setError]=useState('');
 function save(e:React.FormEvent){e.preventDefault();if(!draft.label.trim()){setError('Enter a field label.');return}const next={...draft};if(choiceTypes.includes(draft.type)){const labels=optionsText.split('\n').map(value=>value.trim()).filter(Boolean);if(!labels.length){setError('Add options.');return}next.options=labels.map((label,i)=>({label,value:draft.options?.[i]?.value||'o_'+crypto.randomUUID().replaceAll('-','')}))}if(layoutTypes.includes(next.type)){next.required=false;next.report_column=false;next.filterable=false;next.sortable=false}onSave(next)}
 return <Modal open onClose={onClose} title={field.label?'Edit field':'Add field'} maxWidthClass="max-w-3xl"><form onSubmit={save} className="space-y-4"><div className="grid sm:grid-cols-3 gap-4"><TextField label="Field label" required value={draft.label} onChange={label=>setDraft({...draft,label})}/><Choice label="Field type" value={draft.type} onChange={type=>setDraft({...draft,type,default:undefined,sortable:multiTypes.includes(type)||layoutTypes.includes(type)?false:draft.sortable})} options={fieldTypes}/><Choice label="Column span" value={String(draft.span)} onChange={value=>setDraft({...draft,span:Number(value)})} options={Array.from({length:columns},(_,i)=>[String(i+1),String(i+1)])}/></div>
  {choiceTypes.includes(draft.type)&&<label className="block text-xs font-medium">Options<textarea aria-label="Options" className="w-full border rounded p-2 mt-1" rows={5} value={optionsText} onChange={e=>{const text=e.target.value;setOptionsText(text);const options=text.split('\n').map(label=>label.trim()).filter(Boolean).map((label,i)=>({label,value:draft.options?.[i]?.value||'o_'+crypto.randomUUID().replaceAll('-','')}));setDraft({...draft,options})}}/></label>}
  <div className="grid sm:grid-cols-3 gap-4">{numericTypes.includes(draft.type)&&(['min','max','step'] as const).map(key=><TextField key={key} label={{min:'Minimum',max:'Maximum',step:'Step'}[key]} type="number" step="any" value={draft[key]||''} onChange={value=>setDraft({...draft,[key]:value})}/>)}{['file','image'].includes(draft.type)?<TextField label="Maximum files" type="number" value={String(draft.max_files||1)} onChange={value=>setDraft({...draft,max_files:Number(value)})}/>:['text','textarea','email','phone','url','address'].includes(draft.type)&&<TextField label="Maximum characters" type="number" value={String(draft.max_length||500)} onChange={value=>setDraft({...draft,max_length:Number(value)})}/>}<TextField label="Help text" value={draft.help||''} onChange={help=>setDraft({...draft,help})}/></div>
  <div className="flex flex-wrap gap-4 text-xs">{(['required','report_column','filterable','sortable','new_row'] as const).map((key,index)=><label key={key} className="flex items-center gap-2"><input type="checkbox" checked={draft[key]} disabled={key==='sortable'&&multiTypes.includes(draft.type)||key!=='new_row'&&layoutTypes.includes(draft.type)} onChange={e=>setDraft({...draft,[key]:e.target.checked})}/>{['Required','Report column','Use in filters','Allow sorting','Start new row'][index]}</label>)}</div>
  {!layoutTypes.includes(draft.type)&&!['file','image'].includes(draft.type)&&<CustomFormFields schema={{name:'',target:'general',columns:1,fields:[{...draft,label:'Default value',required:false,help:''}]}} values={{[draft.key]:draft.default??null}} onChange={values=>setDraft({...draft,default:values[draft.key]})} preview/>}
  <Notice error={error}/><div className="flex gap-2"><Button type="submit">Save field</Button><Button onClick={onClose}>Cancel</Button></div>
 </form></Modal>;
}
