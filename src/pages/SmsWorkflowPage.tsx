import {visitUrl,useRoute} from '../navigation';
import React, {useEffect, useRef, useState} from 'react';
import {get, mutate} from '../api/workspace';
import {useWorkspace} from '../context/WorkspaceContext';
import {useApp} from '../context/AppContext';
import {PageHeader} from '../components/ui/PageHeader';
import {Button} from '../components/ui/Button';
import {Modal} from '../components/ui/Modal';
import {Notice, TextField, useDirectory, LiveTable, ServerPagination, ExportActions} from '../components/WorkspaceUI';
import {SmsSettings} from './SmsSettings';
import {Choice, localInput} from './WorkPage';
import {projectCustomers} from '../components/ProjectForm';

interface Rule {trigger:string;label:string;audience:string;enabled:boolean;template:string;delay_minutes:number;lead_minutes:number;send_hour:number}
interface Rules {results:Rule[];placeholders:string[];timezone:string}
interface Policy {quiet_hours_enabled:boolean;quiet_start_hour:number;quiet_end_hour:number;timezone:string}
interface Message {id:number;branch?:string;trigger:string;recipient:string;recipient_name:string;message:string;scheduled_at:string;status:string;detail:string;sender_id:string;processed_at:string|null;campaign_id?:number|null;attempts?:number;retryable?:boolean}
const tabs=[['campaigns','Send / schedule'],['automation','Automation'],['history','Message history'],['templates','Templates'],['schedule','Schedule settings'],['gateway','SMS gateway']];

interface QueueSnapshot {
  paused:boolean;counts:Record<string,number>;due:number;
  gateway:{ready:boolean;enabled:boolean;has_token:boolean;error:string};
  worker:{online:boolean;heartbeat_at:string|null;error:string};
  campaigns:{id:number;audience:string;recipients:number;skipped:number;paused:boolean;scheduled_at:string;counts:Record<string,number>}[];
}
function QueuePanel({campaignId=''}:{campaignId?:string}){
  const {navigate}=useApp();const[data,setData]=useState<QueueSnapshot|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  useEffect(()=>{let active=true;async function load(){try{const result=await get<QueueSnapshot>('sms/queue',{campaign:campaignId});if(active){setData(result);setError('')}}catch(e){if(active)setError((e as Error).message)}}void load();const timer=window.setInterval(load,5000);window.addEventListener('sms-queue-updated',load);return()=>{active=false;window.clearInterval(timer);window.removeEventListener('sms-queue-updated',load)}},[campaignId]);
  async function control(action:string,campaign?:number){setBusy(true);setError('');try{await mutate('sms/queue/action',{action,...(campaign?{campaign}:{})});window.dispatchEvent(new Event('sms-queue-updated'))}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
  const counts=data?.counts||{};
  return <section className="bg-white border rounded-lg p-4 space-y-2"><div className="flex flex-wrap justify-between gap-2 items-center"><h2 className="font-semibold">Sending queue</h2><Button size="sm" disabled={busy||!data} onClick={()=>control(data?.paused?'resume':'pause')}>{data?.paused?'Resume sending':'Pause sending'}</Button></div>
    <p className="text-sm">Pending {counts.Pending||0} · Sending {counts.Sending||0} · Accepted {counts.Queued||0} · Failed {counts.Failed||0} · Unknown {counts.Unknown||0}</p>
    {data?.paused&&<p role="status" className="text-sm text-amber-800">Sending is paused. Messages already being sent may finish.</p>}
    {data?.gateway&&!data.gateway.ready&&<div className="flex flex-wrap gap-2 items-center text-sm text-amber-800"><span>{data.gateway.error||'Save your SMS token and sender ID, then enable the gateway to send.'}</span><Button size="sm" onClick={()=>navigate('sms','gateway')}>Configure SMS gateway</Button></div>}
    {data?.worker&&<p className={`text-sm ${data.worker.online?'text-green-700':'text-amber-800'}`}>{data.worker.online?(data.paused?'Scheduler running; sending paused.':!data.gateway?.ready?'Scheduler running; waiting for SMS gateway.':'Scheduler running. Due messages send automatically.'):'Scheduler offline. Messages stay saved until the sender starts.'}{data.worker.error&&` ${data.worker.error}`}</p>}
    <Notice error={error}/>
    {!!data?.campaigns?.length&&<details><summary className="text-sm cursor-pointer">{campaignId?'Campaign progress':'Recent campaigns'}</summary><div className="space-y-3 mt-3">{data.campaigns.map(campaign=><div key={campaign.id} className="border-t pt-3 space-y-2"><p className="text-sm">Campaign #{campaign.id} · {campaign.recipients} recipients · {campaign.counts.Pending||0} pending · {campaign.counts.Queued||0} accepted · {campaign.counts.Failed||0} failed · {campaign.skipped} skipped</p><div className="flex flex-wrap gap-2"><Button size="sm" disabled={busy} onClick={()=>visitUrl(`/sms/history?campaign=${campaign.id}`)}>View campaign #{campaign.id}</Button><Button size="sm" disabled={busy||!campaign.counts.Pending} onClick={()=>control(campaign.paused?'resume':'pause',campaign.id)}>{campaign.paused?'Resume':'Pause'} campaign #{campaign.id}</Button><Button size="sm" disabled={busy||!campaign.counts.Pending} onClick={()=>control('cancel_pending',campaign.id)}>Cancel pending in campaign #{campaign.id}</Button></div></div>)}</div></details>}
  </section>;
}

export function SmsWorkflowPage(){
  const {activeSubTab,navigate}=useApp();const workspace=useWorkspace();
  const tab=tabs.some(([id])=>id===activeSubTab)?activeSubTab!:'campaigns';
  const [rules,setRules]=useState<Rules|null>(null),[policy,setPolicy]=useState<Policy|null>(null),[error,setError]=useState('');
  const owner=workspace.data?.permissions.manage_sms_organization===true;
  useEffect(()=>{if(!owner)return;const controller=new AbortController();Promise.all([get<Rules>('sms/rules',{},controller.signal),get<Policy>('sms/policy',{},controller.signal)]).then(([r,p])=>{if(!controller.signal.aborted){setRules(r);setPolicy(p)}}).catch(e=>{if(!controller.signal.aborted)setError(e.message)});return()=>controller.abort()},[owner]);
  return <div className="space-y-4"><PageHeader title="SMS Management" description="Saved automation rules, scheduled messages and provider submission history."/>
    {!owner?<p className="p-4 bg-white border rounded">An organization-wide SMS permission is required to manage rules, templates, schedules and messages.</p>:<>
    <div className="flex flex-wrap gap-2">{tabs.map(([id,label])=><Button key={id} variant={tab===id?'primary':'secondary'} onClick={()=>navigate('sms',id)}>{label}</Button>)}</div><Notice error={error}/>
    {tab==='gateway'&&<SmsSettings/>}
    {tab==='campaigns'&&<><QueuePanel/><ComposeMessage onSaved={campaign=>campaign?visitUrl(`/sms/history?campaign=${campaign}`):navigate('sms','history')}/></>}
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

function ComposeMessage({onSaved}:{onSaved:(campaign?:number)=>void}){
  const workspace=useWorkspace();const[recipients,setRecipients]=useState(''),[text,setText]=useState(''),[scheduled,setScheduled]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[customers,setCustomers]=useState<{id:number;name:string;mobile:string}[]>([]);
  const [audience,setAudience]=useState('selected'),[branch,setBranch]=useState(''),[preview,setPreview]=useState<{count:number;skipped:number}|null>(null),[previewBusy,setPreviewBusy]=useState(false),[lookupBusy,setLookupBusy]=useState(0);
  useEffect(()=>{if(audience==='selected'){setPreview(null);return}const controller=new AbortController();setPreviewBusy(true);setError('');get<{count:number;skipped:number}>('sms/audience',{audience,branch},controller.signal).then(x=>{if(!controller.signal.aborted){setPreview(x);setPreviewBusy(false)}}).catch(e=>{if(!controller.signal.aborted){setError(e.message);setPreview(null);setPreviewBusy(false)}});return()=>controller.abort()},[audience,branch]);
  const request=useRef<{key:string;id:string}|null>(null);
  useEffect(()=>{let active=true;projectCustomers().then(x=>{if(active)setCustomers(x)}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[]);
  const add=(mobile:string)=>{if(mobile)setRecipients(previous=>[...new Set([...previous.split(/[,;\n]/).map(x=>x.trim()).filter(Boolean),mobile])].join('\n'))};
  async function save(e:React.FormEvent){e.preventDefault();if(busy||lookupBusy||previewBusy)return;setBusy(true);setError('');try{
    const payload={audience,branch,recipients:recipients.split(/[,;\n]/).map(x=>x.trim()).filter(Boolean),message:text,scheduled_at:scheduled?new Date(scheduled).toISOString():null};
    const key=JSON.stringify(payload);if(request.current?.key!==key)request.current={key,id:crypto.randomUUID()};
    const result=await mutate<{campaign_id?:number}>('sms/messages',{...payload,request_id:request.current.id});onSaved(result.campaign_id);
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}}
  return <form onSubmit={save} className="bg-white border rounded-lg p-5 space-y-4 max-w-3xl"><h2 className="font-semibold">Send or schedule a message</h2><div className="grid md:grid-cols-2 gap-3"><Choice label="Send to" value={audience} required onChange={setAudience} options={[{id:'selected',name:'Selected recipients'},{id:'all_customers',name:'All customers'},{id:'all_employees',name:'All employees'},{id:'all_people',name:'All customers and employees'}]}/><Choice label="Audience branch" value={branch} onChange={setBranch} options={workspace.data?.branches.filter(b=>b.status!=='Inactive')||[]}/></div>{audience!=='selected'&&<p role="status" className="text-sm">{previewBusy?'Counting recipients...':preview?`${preview.count} unique recipients; ${preview.skipped} contacts skipped because their mobile is missing or invalid.`:'Choose an audience to preview recipients.'}</p>}<fieldset disabled={audience!=='selected'||busy} className="space-y-3"><div className="grid md:grid-cols-2 gap-3"><Choice label="Add customer recipient" value="" onChange={add} options={customers.map(c=>({id:c.mobile,name:`${c.name} · ${c.mobile}`}))}/><Choice label="Add employee recipient" value="" onChange={id=>{const employee=workspace.data?.employees.find(e=>String(e.id)===id);if(employee){setLookupBusy(n=>n+1);get<{phone:string}>(`employees/${employee.id}`).then(x=>{if(!x.phone)throw new Error('This employee has no mobile number. Update their profile first.');add(x.phone)}).catch(e=>setError(e.message)).finally(()=>setLookupBusy(n=>n-1))}}} options={workspace.data?.employees.filter(e=>e.status==='Active')||[]}/></div>
    <label className="block text-sm">Recipient mobile numbers (one per line or comma-separated)<textarea required={audience==='selected'} rows={3} className="block border rounded p-2 w-full" value={recipients} onChange={e=>setRecipients(e.target.value)}/></label></fieldset><label className="block text-sm">Message<textarea required maxLength={1000} rows={4} className="block border rounded p-2 w-full" value={text} onChange={e=>setText(e.target.value)}/></label><TextField label="Schedule date and time (optional)" type="datetime-local" value={scheduled} onChange={setScheduled}/><p className="text-sm text-slate-500">Leave the schedule blank to queue for the next worker run. Saved organization and branch names are added automatically. You can use {'{organization_label}'}, {'{organization}'} and {'{branch_name}'} in the message. Live sending follows the saved SMS gateway setting and quiet hours.</p><Notice error={error}/><Button disabled={busy||lookupBusy>0||previewBusy||(audience!=='selected'&&!preview?.count)} type="submit" variant="primary">{scheduled?'Schedule messages':'Queue messages'}</Button>
  </form>;
}

export function MessageHistory({rules=[]}:{rules?:Rule[]}){
  const[filters,setFilters]=useState({search:'',status:'',trigger:'',from:'',to:'',campaign:new URLSearchParams(window.location.search).get('campaign')||''}),[page,setPage]=useState(1),[size,setSize]=useState(15),[error,setError]=useState(''),[selected,setSelected]=useState<Message|null>(null),[scheduled,setScheduled]=useState(''),[busy,setBusy]=useState(false);
  const directory=useDirectory<Message>('sms/messages',{...filters,page,page_size:size});
  useRoute();
  const campaignFromUrl=new URLSearchParams(window.location.search).get('campaign')||'';
  useEffect(()=>{setFilters(current=>current.campaign===campaignFromUrl?current:{...current,campaign:campaignFromUrl});setPage(1)},[campaignFromUrl]);
  const [selectedIds,setSelectedIds]=useState<number[]>([]),[feedback,setFeedback]=useState('');
  useEffect(()=>{const timer=window.setInterval(directory.reload,5000);window.addEventListener('sms-queue-updated',directory.reload);return()=>{window.clearInterval(timer);window.removeEventListener('sms-queue-updated',directory.reload)}},[]);
  useEffect(()=>setSelectedIds([]),[page,JSON.stringify(filters)]);
  async function bulk(action:string){if(!selectedIds.length)return;setBusy(true);setError('');try{const result=await mutate<{changed:number}>('sms/queue/action',{action,ids:selectedIds});setFeedback(`${result.changed} messages ${action==='retry_failed'?'returned to the queue':'cancelled'}.`);setSelectedIds([]);directory.reload();window.dispatchEvent(new Event('sms-queue-updated'))}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
  const filter=(key:string,value:string)=>{setFilters(x=>({...x,[key]:value}));setPage(1)};
  async function action(row:Message,action:string){setBusy(true);setError('');try{await mutate(`sms/messages/${row.id}`,{action,...(action==='reschedule'?{scheduled_at:new Date(scheduled).toISOString()}: {})});setSelected(null);directory.reload();window.dispatchEvent(new Event('sms-queue-updated'))}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
  return <div className="space-y-4"><QueuePanel campaignId={filters.campaign}/>{filters.campaign&&<Button onClick={()=>{filter('campaign','');visitUrl('/sms/history')}}>Show all campaigns</Button>}<p className="text-sm">Queued means the provider accepted the message; handset delivery is unconfirmed. Unknown results are never automatically retried. Check the provider before creating a new message.</p><div className="bg-white border rounded p-4 grid md:grid-cols-5 gap-3"><TextField label="Search messages" value={filters.search} onChange={v=>filter('search',v)}/><Choice label="Message status" value={filters.status} onChange={v=>filter('status',v)} options={['Pending','Sending','Queued','Failed','Unknown','Cancelled'].map(name=>({id:name,name}))}/><Choice label="Event" value={filters.trigger} onChange={v=>filter('trigger',v)} options={[{id:'manual',name:'Manual / scheduled'},...rules.map(r=>({id:r.trigger,name:r.label}))]}/><TextField label="Created from" type="date" value={filters.from} onChange={v=>filter('from',v)}/><TextField label="Created to" type="date" value={filters.to} onChange={v=>filter('to',v)}/></div><ExportActions path="sms/messages" query={filters}/><Notice error={error}/>{feedback&&<p role="status" className="text-sm">{feedback}</p>}<div className="flex flex-wrap gap-2 items-center"><Button onClick={directory.reload}>Refresh history</Button><label className="text-sm"><input type="checkbox" aria-label="Select all messages on page" checked={directory.data.results.length>0&&directory.data.results.every(r=>selectedIds.includes(r.id))} onChange={e=>setSelectedIds(e.target.checked?directory.data.results.map(r=>r.id):[])}/> Select page</label><Button disabled={busy||!selectedIds.length} onClick={()=>bulk('cancel_pending')}>Cancel selected pending</Button><Button disabled={busy||!selectedIds.length} onClick={()=>bulk('retry_failed')}>Retry selected failed</Button><span className="text-sm">{selectedIds.length} selected</span></div>
    <LiveTable rows={directory.data.results} loading={directory.loading} error={directory.error} columns={[
      {label:'Select',cell:r=><input type="checkbox" aria-label={`Select message ${r.id}`} checked={selectedIds.includes(r.id)} onChange={e=>setSelectedIds(ids=>e.target.checked?[...ids,r.id]:ids.filter(id=>id!==r.id))}/>},
      {label:'Recipient',cell:r=><>{r.recipient_name}<p>{r.recipient}</p></>},{label:'Event',cell:r=>rules.find(rule=>rule.trigger===r.trigger)?.label||r.trigger},
      {label:'Branch',cell:r=>r.branch||'-'},{label:'Attempts',cell:r=>r.attempts||0},{label:'Message',cell:r=>r.message},{label:'Scheduled',cell:r=>new Date(r.scheduled_at).toLocaleString()},
      {label:'Status',cell:r=><>{r.status}<p className="text-xs text-slate-500">{r.detail}</p></>},
      {label:'Actions',cell:r=>r.status==='Pending'?<div className="flex gap-2"><Button size="sm" disabled={busy} onClick={()=>{setScheduled(localInput(new Date(Date.now()+3600000)));setSelected(r)}}>Reschedule</Button><Button size="sm" disabled={busy} onClick={()=>action(r,'cancel')}>Cancel message</Button></div>:null}
    ]}/><ServerPagination data={directory.data} setPage={setPage} setSize={setSize}/><Modal open={!!selected} onClose={()=>setSelected(null)} title="Reschedule message"><form className="space-y-3" onSubmit={e=>{e.preventDefault();if(selected)void action(selected,'reschedule')}}><Notice error={error}/><TextField label="New send date and time" type="datetime-local" required value={scheduled} onChange={setScheduled}/><Button type="submit" disabled={busy} variant="primary">Save new schedule</Button></form></Modal>
  </div>;
}

export function SmsHistoryReport(){
  const workspace=useWorkspace();
  return workspace.data?.permissions.manage_sms_organization?<MessageHistory/>:<p>You do not have permission to view SMS history.</p>;
}
