import React, {useEffect, useRef, useState} from 'react';
import {csrfToken} from '../api/auth';
import {exportRecords,url} from '../api/workspace';
import {useWorkspace} from '../context/WorkspaceContext';
import {visitUrl} from '../navigation';
import {Button} from './ui/Button';
import {Drawer} from './ui/Drawer';
import {inputBaseClass} from './ui/FormControls';
import {LiveTable,Notice,ServerPagination,useDirectory} from './WorkspaceUI';

export type ClientContact={name:string;role:string;company:string;address:string;phone_numbers:string[]};
type ClientRecord={id:number;customer_id:number;customer_name:string;customer_mobile:string;company_name:string;
  address:string;client_status:string;project_type:string;contacts:ClientContact[];remarks:string;
  followed_at:string|null;next_due_at:string|null;created_at:string;branch:{id:number;name:string}};

export function ClientFollowUpImport({onSaved}:{onSaved?:()=>void}) {
  const workspace=useWorkspace();
  const branches=workspace.data?.branches.filter(branch=>branch.status==='Active')||[];
  const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const [errors,setErrors]=useState<string[]>([]),[information,setInformation]=useState('');
  const [branch,setBranch]=useState('');
  const file=useRef<HTMLInputElement>(null);
  async function upload(event:React.FormEvent) {
    event.preventDefault();if(busy)return;
    const selected=file.current?.files?.[0];
    if(!selected){setErrors(['Choose a CSV or Excel file.']);return}
    setBusy(true);setErrors([]);setMessage('');setInformation('');
    try {
      const payload=new FormData();payload.append('file',selected);
      if(branch||branches.length===1)payload.append('branch',branch||String(branches[0].id));
      const response=await fetch(url('client-followup-records/import'),{method:'POST',credentials:'include',headers:{'X-CSRFToken':await csrfToken()},body:payload});
      const result=await response.json();
      if(!response.ok){setErrors(result.row_errors?.length?result.row_errors:[result.error||'Import failed.']);setMessage(result.error||'No changes were saved.');return}
      setMessage(`Created ${result.created}, updated ${result.updated}, skipped ${result.skipped} unchanged follow-up record(s).`);
      setInformation(result.information||'');
      if(file.current)file.current.value='';
      await workspace.refresh?.();onSaved?.();
      window.dispatchEvent(new Event('client-followups-updated'));
      window.dispatchEvent(new Event('customers-updated'));
    } catch(error){setErrors([(error as Error).message])} finally{setBusy(false)}
  }
  return <><Button size="sm" onClick={()=>{setOpen(true);setErrors([]);setMessage('');setInformation('')}}>Import client follow-ups</Button>
    <Drawer open={open} onClose={()=>!busy&&setOpen(false)} title="Import client follow-ups" widthClass="max-w-2xl">
      <form onSubmit={upload} className="space-y-4">
        <p className="text-sm text-slate-600">Upload your Sno, Contact Person, Company name, Contact No, Address, Status, Type of Project and Remarks sheet. Missing customers and contact people are created together. Any row failure rolls back the entire upload.</p>
        <p className="text-xs text-slate-600">Construction status is saved as client status. Without an explicit next follow-up date, entries are recorded notes, with no invented deadline. Multiple people and numbers can be written on separate lines.</p>
        <div className="flex flex-wrap gap-3"><Button size="sm" disabled={busy} onClick={async()=>{try{await exportRecords('client-followup-records/export',{template:1},'xlsx')}catch(error){setErrors([(error as Error).message])}}}>Download follow-up Excel template</Button><a href="/client-followup-import-guide.md" download className="text-sm text-teal-700 underline">Download follow-up guide</a></div>
        <label className="block text-xs">Default branch<select aria-label="Client follow-up default branch" className={inputBaseClass} value={branch|| (branches.length===1?String(branches[0].id):'')} onChange={event=>setBranch(event.target.value)}><option value="">Use the row branch or customer branch</option>{branches.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="block text-xs">Client follow-up file<input ref={file} aria-label="Client follow-up file" type="file" accept=".csv,.xlsx" disabled={busy} className="mt-2 block w-full"/></label>
        {message&&<p role="status" className="rounded bg-slate-50 p-3 text-sm">{message}</p>}
        {information&&<p className="rounded bg-blue-50 p-3 text-xs text-blue-800"><strong>Information: </strong>{information}</p>}
        {errors.length>0&&<ul role="alert" className="list-disc space-y-1 rounded bg-red-50 p-4 pl-7 text-xs text-red-700">{errors.map((error,index)=><li key={index}>{error}</li>)}</ul>}
        <div className="flex gap-2"><Button type="submit" disabled={busy} variant="primary">{busy?'Importing…':'Upload follow-up records'}</Button><Button disabled={busy} onClick={()=>setOpen(false)}>Close</Button></div>
      </form>
    </Drawer></>;
}

export function ClientFollowUpRecords({customerId}:{customerId?:number}) {
  const workspace=useWorkspace();
  const [search,setSearch]=useState(''),[page,setPage]=useState(1),[size,setSize]=useState(15),[error,setError]=useState('');
  const [details,setDetails]=useState<ClientRecord|null>(null);
  const directory=useDirectory<ClientRecord>('client-followup-records',{search,page,page_size:size,...(customerId?{customer:customerId}:{})});
  useEffect(()=>{const reload=()=>directory.reload();window.addEventListener('client-followups-updated',reload);return()=>window.removeEventListener('client-followups-updated',reload)},[directory.reload]);
  async function download(format:'csv'|'xlsx'){try{await exportRecords('client-followup-records/export',{search,...(customerId?{customer:customerId}:{})},format)}catch(cause){setError((cause as Error).message)}}
  return <section className="space-y-3 rounded border border-slate-200 bg-white p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-sm font-semibold">Client follow-up records</h2><p className="text-xs text-slate-500">Recorded client notes, contacts and construction details. Scheduled actions appear separately below.</p></div><div className="flex gap-2">{!customerId&&workspace.data?.permissions?.manage_employees&&<ClientFollowUpImport/>}{workspace.data?.permissions?.manage_employees&&<><Button size="sm" onClick={()=>download('xlsx')}>Export client Excel</Button><Button size="sm" onClick={()=>download('csv')}>Export client CSV</Button></>}</div></div>
    <label className="block text-xs">Search client records<input type="search" aria-label="Search client records" className={inputBaseClass} value={search} onChange={event=>{setSearch(event.target.value);setPage(1)}}/></label>
    <Notice error={error}/>
    <LiveTable rows={directory.data.results} loading={directory.loading} error={directory.error} columns={[
      {label:'Client',cell:row=><><strong>{row.customer_name}</strong><div>{row.customer_mobile}</div><div>{row.branch?.name}</div></>},
      {label:'Company / contact people',cell:row=><><div className="whitespace-pre-wrap">{row.company_name}</div>{(row.contacts||[]).map((contact,index)=><p key={index} className="mt-1 text-xs">{contact.role?`${contact.role}: `:''}{contact.name}<span className="block">{contact.phone_numbers?.join(', ')||'No individual phone supplied'}</span></p>)}</>},
      {label:'Address',cell:row=>row.address},
      {label:'Client status',cell:row=>row.client_status||'—'},
      {label:'Type of project',cell:row=>row.project_type||'—'},
      {label:'Remarks',cell:row=><p className="whitespace-pre-wrap">{row.remarks}</p>},
      {label:'Follow-up date / next date',cell:row=><><p>{row.followed_at?new Date(row.followed_at).toLocaleString():'Follow-up date not supplied'}</p><p>{row.next_due_at?`Next: ${new Date(row.next_due_at).toLocaleString()}`:'No next date scheduled'}</p></>},
      {label:'Actions',cell:row=><><Button size="sm" onClick={()=>setDetails(row)}>View client record</Button>{!customerId&&<Button size="sm" onClick={()=>visitUrl(`/customers/${row.customer_id}/followups`)}>Open customer</Button>}</>},
    ]}/>
    <ServerPagination data={directory.data} setPage={setPage} setSize={value=>{setSize(value);setPage(1)}}/>
    {details&&<Drawer open onClose={()=>setDetails(null)} title="Client follow-up record" widthClass="max-w-2xl"><dl className="space-y-3 text-sm">{Object.entries({'Customer':details.customer_name,'Company':details.company_name,'Address':details.address,'Client status':details.client_status,'Type of project':details.project_type,'Remarks':details.remarks,'Imported at':new Date(details.created_at).toLocaleString()}).map(([label,value])=><div key={label}><dt className="font-semibold">{label}</dt><dd className="whitespace-pre-wrap">{value||'—'}</dd></div>)}</dl><div className="mt-4 space-y-3">{(details.contacts||[]).map((contact,index)=><article key={index} className="rounded border p-3 text-sm"><strong>{contact.name}</strong><p>{contact.role}</p><p className="whitespace-pre-wrap">{contact.company}</p><p>{contact.phone_numbers.join(', ')||'No individual phone supplied'}</p><p>{contact.address}</p></article>)}</div></Drawer>}
  </section>;
}
