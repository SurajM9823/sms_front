import React, {useEffect, useRef, useState} from 'react';
import {get, mutate} from '../api/workspace';
import {useWorkspace} from '../context/WorkspaceContext';
import {useApp} from '../context/AppContext';
import {PageHeader} from '../components/ui/PageHeader';
import {Button} from '../components/ui/Button';
import {Modal} from '../components/ui/Modal';
import {Notice, TextField, useDirectory, LiveTable, ServerPagination, ExportActions, FilterCard, filterControlClass} from '../components/WorkspaceUI';
import {SmsSettings} from './SmsSettings';
import {Choice, localInput} from './WorkPage';
import {projectCustomers} from '../components/ProjectForm';

interface Rule {trigger:string;label:string;audience:string;enabled:boolean;template:string;delay_minutes:number;lead_minutes:number;send_hour:number}
interface Rules {results:Rule[];placeholders:string[];timezone:string}
interface Policy {quiet_hours_enabled:boolean;quiet_start_hour:number;quiet_end_hour:number;timezone:string}
interface Message {id:number;trigger:string;recipient:string;recipient_name:string;message:string;scheduled_at:string;status:string;detail:string;sender_id:string;processed_at:string|null}
const tabs=[['campaigns','Send / schedule'],['automation','Automation'],['history','Message history'],['templates','Templates'],['schedule','Schedule settings'],['gateway','SMS gateway']];

export function SmsWorkflowPage(){
  const {activeSubTab,navigate}=useApp();const workspace=useWorkspace();
  const tab=tabs.some(([id])=>id===activeSubTab)?activeSubTab!:'campaigns';
  const [rules,setRules]=useState<Rules|null>(null),[policy,setPolicy]=useState<Policy|null>(null),[error,setError]=useState('');
  const owner=workspace.data?.permissions.manage_branches===true;
  useEffect(()=>{if(!owner)return;const controller=new AbortController();Promise.all([get<Rules>('sms/rules',{},controller.signal),get<Policy>('sms/policy',{},controller.signal)]).then(([r,p])=>{if(!controller.signal.aborted){setRules(r);setPolicy(p)}}).catch(e=>{if(!controller.signal.aborted)setError(e.message)});return()=>controller.abort()},[owner]);
  return <div className="space-y-4"><PageHeader title="SMS Management" description="Saved automation rules, scheduled messages and provider submission history."/>
    {!owner?<p className="p-4 bg-white border rounded">The organization owner manages SMS rules, templates, schedules and messages.</p>:<>
    <div className="flex flex-wrap gap-2">{tabs.map(([id,label])=><Button key={id} variant={tab===id?'primary':'secondary'} onClick={()=>navigate('sms',id)}>{label}</Button>)}</div><Notice error={error}/>
    {tab==='gateway'&&<SmsSettings/>}
    {tab==='campaigns'&&<ComposeMessage onSaved={()=>navigate('sms','history')}/>}
    {tab==='history'&&<MessageHistory rules={rules?.results||[]}/>}
    {(tab==='automation'||tab==='templates')&&<><p className="text-sm">Rules apply to future saved events. Disabled rules do not queue messages. Birthday and joining-anniversary rules run once per year; overdue reminders run daily. Work reminders go to the assigned employee and branch managers.</p>
      <p className="text-sm text-slate-500">Available placeholders: {rules?.placeholders.map(p=>`{${p}}`).join(', ')}</p>
      {!rules?<p>Loading rules…</p>:<div className="grid xl:grid-cols-2 gap-4">{rules.results.map(rule=><RuleEditor key={rule.trigger} rule={rule} onSaved={setRules}/>)}</div>}
    </>}
    {tab==='schedule'&&<ScheduleSettings policy={policy} onSaved={setPolicy}/>}
    </>}
  </div>;
}

function RuleEditor({rule,onSaved}:{rule:Rule;onSaved:(r:Rules)=>void}){
  const[draft,setDraft]=useState(rule),[busy,setBusy]=useState(false),[error,setError]=useState(''),[success,setSuccess]=useState('');
  async function save(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');setSuccess('');try{const result=await mutate<Rules>('sms/rules',draft,'PATCH');onSaved(result);setSuccess('Rule and template saved.')}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
  return <form onSubmit={save} className="bg-white border rounded-lg p-5 space-y-3"><h2 className="font-semibold">{rule.label}</h2><p className="text-sm text-slate-500">Recipient: {rule.audience}</p><label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={draft.enabled} onChange={e=>setDraft({...draft,enabled:e.target.checked})}/> Enable {rule.label.toLowerCase()}</label><label className="block text-sm">Message template<textarea required maxLength={1000} className="block w-full border rounded p-2" rows={3} value={draft.template} onChange={e=>setDraft({...draft,template:e.target.value})}/></label>
    <div className="grid md:grid-cols-2 gap-3"><TextField label="Delay after event (minutes)" type="number" value={String(draft.delay_minutes)} onChange={v=>setDraft({...draft,delay_minutes:Number(v)})}/>
    {rule.trigger==='followup_due'&&<TextField label="Reminder lead time (minutes)" type="number" value={String(draft.lead_minutes)} onChange={v=>setDraft({...draft,lead_minutes:Number(v)})}/>}
    {['birthday','joining_anniversary','followup_overdue','work_overdue'].includes(rule.trigger)&&<TextField label="Daily send hour (0–23)" type="number" value={String(draft.send_hour)} onChange={v=>setDraft({...draft,send_hour:Number(v)})}/>}</div>
    <Notice error={error}/>{success&&<p role="status">{success}</p>}<Button disabled={busy} type="submit" variant="primary">Save {rule.label.toLowerCase()}</Button>
  </form>;
}

function ScheduleSettings({policy,onSaved}:{policy:Policy|null;onSaved:(p:Policy)=>void}){
  const[draft,setDraft]=useState<Policy|null>(policy),[busy,setBusy]=useState(false),[error,setError]=useState(''),[success,setSuccess]=useState('');
  useEffect(()=>setDraft(policy),[policy]);
  async function save(e:React.FormEvent){e.preventDefault();if(!draft)return;setBusy(true);setError('');try{onSaved(await mutate<Policy>('sms/policy',draft,'PATCH'));setSuccess('Schedule settings saved.')}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
  if(!draft)return <p>Loading schedule settings…</p>;
  return <form onSubmit={save} className="bg-white border rounded-lg p-5 space-y-4 max-w-xl"><h2 className="font-semibold">Sending schedule</h2><p>Timezone: {draft.timezone}. Messages due during quiet hours wait until quiet hours end. Gateway and event switches must also be enabled.</p><label className="flex gap-2"><input type="checkbox" checked={draft.quiet_hours_enabled} onChange={e=>setDraft({...draft,quiet_hours_enabled:e.target.checked})}/> Enable quiet hours</label><TextField label="Quiet hours start (0–23)" type="number" value={String(draft.quiet_start_hour)} onChange={v=>setDraft({...draft,quiet_start_hour:Number(v)})}/><TextField label="Quiet hours end (0–23)" type="number" value={String(draft.quiet_end_hour)} onChange={v=>setDraft({...draft,quiet_end_hour:Number(v)})}/><Notice error={error}/>{success&&<p role="status">{success}</p>}<Button disabled={busy} type="submit" variant="primary">Save schedule settings</Button></form>;
}

function ComposeMessage({onSaved}:{onSaved:()=>void}){
  const workspace=useWorkspace();const[recipients,setRecipients]=useState(''),[text,setText]=useState(''),[scheduled,setScheduled]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[customers,setCustomers]=useState<{id:number;name:string;mobile:string}[]>([]);
  const request=useRef<{key:string;id:string}|null>(null);
  useEffect(()=>{let active=true;projectCustomers().then(x=>{if(active)setCustomers(x)}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[]);
  const add=(mobile:string)=>{if(mobile)setRecipients(previous=>[...new Set([...previous.split(/[,;\n]/).map(x=>x.trim()).filter(Boolean),mobile])].join('\n'))};
  async function save(e:React.FormEvent){e.preventDefault();if(busy)return;setBusy(true);setError('');try{
    const payload={recipients:recipients.split(/[,;\n]/).map(x=>x.trim()).filter(Boolean),message:text,scheduled_at:scheduled?new Date(scheduled).toISOString():null};
    const key=JSON.stringify(payload);if(request.current?.key!==key)request.current={key,id:crypto.randomUUID()};
    await mutate('sms/messages',{...payload,request_id:request.current.id});onSaved();
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}}
  return <form onSubmit={save} className="bg-white border rounded-lg p-5 space-y-4 max-w-3xl"><h2 className="font-semibold">Send or schedule a message</h2><div className="grid md:grid-cols-2 gap-3"><Choice label="Add customer recipient" value="" onChange={add} options={customers.map(c=>({id:c.mobile,name:`${c.name} · ${c.mobile}`}))}/><Choice label="Add employee recipient" value="" onChange={id=>{const employee=workspace.data?.employees.find(e=>String(e.id)===id);if(employee)get<{phone:string}>(`employees/${employee.id}`).then(x=>add(x.phone)).catch(e=>setError(e.message))}} options={workspace.data?.employees.filter(e=>e.status==='Active')||[]}/></div>
    <label className="block text-sm">Recipient mobile numbers (one per line or comma-separated, maximum 100)<textarea required rows={3} className="block border rounded p-2 w-full" value={recipients} onChange={e=>setRecipients(e.target.value)}/></label><label className="block text-sm">Message<textarea required maxLength={1000} rows={4} className="block border rounded p-2 w-full" value={text} onChange={e=>setText(e.target.value)}/></label><TextField label="Schedule date and time (optional)" type="datetime-local" value={scheduled} onChange={setScheduled}/><p className="text-sm text-slate-500">Leave the schedule blank to queue for the next worker run. Sending uses your SMS balance and respects quiet hours.</p><Notice error={error}/><Button disabled={busy} type="submit" variant="primary">{scheduled?'Schedule messages':'Queue messages'}</Button>
  </form>;
}

export function MessageHistory({rules=[]}:{rules?:Rule[]}){
  const[filters,setFilters]=useState({search:'',status:'',trigger:'',from:'',to:''}),[page,setPage]=useState(1),[size,setSize]=useState(15),[error,setError]=useState(''),[selected,setSelected]=useState<Message|null>(null),[scheduled,setScheduled]=useState(''),[busy,setBusy]=useState(false);
  const directory=useDirectory<Message>('sms/messages',{...filters,page,page_size:size});
  const filter=(key:string,value:string)=>{setFilters(x=>({...x,[key]:value}));setPage(1)};
  async function action(row:Message,action:string){setBusy(true);setError('');try{await mutate(`sms/messages/${row.id}`,{action,...(action==='reschedule'?{scheduled_at:new Date(scheduled).toISOString()}: {})});setSelected(null);directory.reload()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
  return <div className="space-y-4"><p className="text-sm">Queued means the provider accepted the message; handset delivery is unconfirmed. Unknown results are never automatically retried. Check the provider before creating a new message.</p><FilterCard><label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700"><span className="whitespace-nowrap font-medium text-slate-600">Search messages:</span><input aria-label="Search messages" className={filterControlClass} value={filters.search} onChange={e=>filter('search',e.target.value)}/></label><label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700"><span className="whitespace-nowrap font-medium text-slate-600">Message status:</span><select aria-label="Message status" className={filterControlClass} value={filters.status} onChange={e=>filter('status',e.target.value)}><option value="">All / none</option>{['Pending','Sending','Queued','Failed','Unknown','Cancelled'].map(name=><option key={name} value={name}>{name}</option>)}</select></label><label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700"><span className="whitespace-nowrap font-medium text-slate-600">Event:</span><select aria-label="Event" className={filterControlClass} value={filters.trigger} onChange={e=>filter('trigger',e.target.value)}><option value="">All / none</option>{[{id:'manual',name:'Manual / scheduled'},...rules.map(r=>({id:r.trigger,name:r.label}))].map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label><label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700"><span className="whitespace-nowrap font-medium text-slate-600">Created from:</span><input aria-label="Created from" type="date" className={filterControlClass} value={filters.from} onChange={e=>filter('from',e.target.value)}/></label><label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700"><span className="whitespace-nowrap font-medium text-slate-600">Created to:</span><input aria-label="Created to" type="date" className={filterControlClass} value={filters.to} onChange={e=>filter('to',e.target.value)}/></label><div className="inline-flex items-center gap-2 ml-auto"><Button size="sm" variant="secondary" onClick={()=>{setFilters({search:'',status:'',trigger:'',from:'',to:''});setPage(1);}} className="!bg-slate-600 !text-white !border-slate-600 hover:!bg-slate-700">Clear filters</Button><Button size="sm" variant="secondary" onClick={directory.reload}>Refresh history</Button></div></FilterCard><ExportActions path="sms/messages" query={filters}/><Notice error={error}/>
    <LiveTable rows={directory.data.results} loading={directory.loading} error={directory.error} columns={[
      {label:'Recipient',cell:r=><>{r.recipient_name}<p>{r.recipient}</p></>},{label:'Event',cell:r=>rules.find(rule=>rule.trigger===r.trigger)?.label||r.trigger},
      {label:'Message',cell:r=>r.message},{label:'Scheduled',cell:r=>new Date(r.scheduled_at).toLocaleString()},
      {label:'Status',cell:r=><>{r.status}<p className="text-xs text-slate-500">{r.detail}</p></>},
      {label:'Actions',cell:r=>r.status==='Pending'?<div className="flex gap-2"><Button size="sm" disabled={busy} onClick={()=>{setScheduled(localInput(new Date(Date.now()+3600000)));setSelected(r)}}>Reschedule</Button><Button size="sm" disabled={busy} onClick={()=>action(r,'cancel')}>Cancel message</Button></div>:null}
    ]}/><ServerPagination data={directory.data} setPage={setPage} setSize={setSize}/><Modal open={!!selected} onClose={()=>setSelected(null)} title="Reschedule message"><form className="space-y-3" onSubmit={e=>{e.preventDefault();if(selected)void action(selected,'reschedule')}}><Notice error={error}/><TextField label="New send date and time" type="datetime-local" required value={scheduled} onChange={setScheduled}/><Button type="submit" disabled={busy} variant="primary">Save new schedule</Button></form></Modal>
  </div>;
}

export function SmsHistoryReport(){
  const workspace=useWorkspace();
  return workspace.data?.permissions.manage_branches?<MessageHistory/>:<p>The organization owner can view SMS history.</p>;
}
