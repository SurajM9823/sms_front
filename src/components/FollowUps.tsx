import React, {useEffect, useRef, useState} from 'react';
import {get, mutate, Option, Directory} from '../api/workspace';
import {useWorkspace} from '../context/WorkspaceContext';
import {Button} from './ui/Button';
import {Drawer} from './ui/Drawer';
import {inputBaseClass, textareaBaseClass} from './ui/FormControls';
import {useDirectory, LiveTable, ServerPagination, TextField, Notice, message, FilterCard, filterControlClass} from './WorkspaceUI';

const actions = ['Call', 'Showroom meeting', 'Site visit', 'Send quotation', 'Measurement', 'Other'];
const outcomes = ['Customer interested', 'Wants more time', 'Needs site visit', 'Quotation required', 'Purchased', 'Not interested', 'Other'];
function emptySchedule(employee = '') {return {action: 'Call', due_at: '', priority: 'Medium', assigned_employee: employee, notes: ''};}
type Schedule = ReturnType<typeof emptySchedule>;
export interface FollowUpInquiry {id: number; branch: Option; customer_name: string; assigned_employee: Option | null}
interface FollowUpRow {id: number; inquiry_id: number; customer_id: number; customer_name: string; customer_mobile: string; branch: Option; action: string; due_at: string; priority: string; notes: string; assigned_employee: Option | null; status: string; overdue: boolean; outcome: string; outcome_notes: string; created_by: string; completed_by: string | null; completed_at: string | null; previous_id: number | null; can_complete: boolean; version: number; can_reschedule: boolean; can_cancel: boolean; cancelled_by: string | null; cancelled_at: string | null; cancellation_reason: string}

function Choice({label, value, options, onChange, required = false}: {label: string; value: string; options: string[]; onChange: (value: string) => void; required?: boolean}) {
  return <label className="block text-xs">{label}<select aria-label={label} className={inputBaseClass} value={value} onChange={event => onChange(event.target.value)} required={required}>{options.map(value => <option key={value} value={value}>{value === 'all' ? 'All' : value}</option>)}</select></label>;
}
function ScheduleFields({draft, setDraft, branchId}: {draft: Schedule; setDraft: (draft: Schedule) => void; branchId: number}) {
  const workspace = useWorkspace();
  const employees = (workspace.data?.employees || []).filter(employee => employee.branch_id === branchId && employee.status === 'Active');
  const set = (key: keyof Schedule, value: string) => setDraft({...draft, [key]: value});
  return <div className="grid sm:grid-cols-2 gap-3">
    <Choice label="Next action" required value={draft.action} options={actions} onChange={value => set('action', value)} />
    <TextField label="Follow-up date and time" type="datetime-local" required value={draft.due_at} onChange={value => set('due_at', value)} />
    <Choice label="Priority" value={draft.priority} options={['High', 'Medium', 'Low']} onChange={value => set('priority', value)} />
    <label className="block text-xs">Follow-up employee<select aria-label="Follow-up employee" className={inputBaseClass} value={draft.assigned_employee} onChange={event => set('assigned_employee', event.target.value)}><option value="">Unassigned</option>{employees.map(employee => <option key={employee.id} value={employee.id}>{employee.name}</option>)}</select></label>
    <label className="block text-xs sm:col-span-2">Follow-up notes (optional)<textarea aria-label="Follow-up notes (optional)" maxLength={2000} rows={2} className={textareaBaseClass} value={draft.notes} onChange={event => set('notes', event.target.value)} /></label>
  </div>;
}
function schedulePayload(draft: Schedule) {return {...draft, due_at: draft.due_at ? new Date(draft.due_at).toISOString() : ''};}

export function ScheduleFollowUp({inquiry, onClose, onSaved}: {inquiry: FollowUpInquiry; onClose: () => void; onSaved: () => void}) {
  const [draft, setDraft] = useState(() => emptySchedule(inquiry.assigned_employee ? String(inquiry.assigned_employee.id) : ''));
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const request = useRef({id: crypto.randomUUID(), payload: ''});
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (busy) return; setError('');
    const payload = {...schedulePayload(draft), inquiry: inquiry.id};
    const key = JSON.stringify(payload);
    if (request.current.payload && request.current.payload !== key) request.current.id = crypto.randomUUID();
    request.current.payload = key; setBusy(true);
    try {await mutate('follow-ups', {...payload, request_id: request.current.id}); onSaved();}
    catch (error) {setError(message(error));} finally {setBusy(false);}
  }
  return <Drawer open onClose={() => !busy && onClose()} title={`Schedule follow-up · Inquiry #${inquiry.id}`} widthClass="max-w-xl">
    <form onSubmit={save} className="space-y-5"><p className="text-sm">{inquiry.customer_name} · {inquiry.branch.name}</p><Notice error={error} />
      <fieldset disabled={busy}><ScheduleFields draft={draft} setDraft={setDraft} branchId={inquiry.branch.id} /></fieldset>
      <p className="text-xs text-slate-500">The action will appear in pending and overdue work. No SMS is sent.</p>
      <div className="flex gap-2 pt-3 border-t border-slate-200"><Button type="submit" variant="primary" disabled={busy}>{busy ? 'Saving...' : 'Save Follow-up'}</Button><Button disabled={busy} onClick={onClose}>Cancel</Button></div>
    </form>
  </Drawer>;
}

function CompleteFollowUp({row, onClose, onSaved}: {row: FollowUpRow; onClose: () => void; onSaved: () => void}) {
  const [outcome, setOutcome] = useState(''); const [notes, setNotes] = useState('');
  const [scheduleNext, setScheduleNext] = useState(false);
  const [next, setNext] = useState(() => emptySchedule(row.assigned_employee ? String(row.assigned_employee.id) : ''));
  const nextRequest = useRef(crypto.randomUUID());
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function complete(event: React.FormEvent) {
    event.preventDefault(); if (busy) return; setBusy(true); setError('');
    const payload = {outcome, outcome_notes: notes, version: row.version, ...(scheduleNext ? {next_follow_up: {...schedulePayload(next), request_id: nextRequest.current}} : {})};
    try {await mutate(`follow-ups/${row.id}/complete`, payload); onSaved();}
    catch (error) {setError(message(error));} finally {setBusy(false);}
  }
  return <Drawer open onClose={() => !busy && onClose()} title={`Complete follow-up #${row.id}`} widthClass="max-w-xl">
    <form onSubmit={complete} className="space-y-5"><p className="text-sm">{row.customer_name} · {row.action}</p><Notice error={error} />
      <fieldset disabled={busy} className="space-y-3">
        <label className="block text-xs">Follow-up outcome<select aria-label="Follow-up outcome" required className={inputBaseClass} value={outcome} onChange={event => setOutcome(event.target.value)}><option value="">Choose outcome...</option>{outcomes.map(value => <option key={value}>{value}</option>)}</select></label>
        <label className="block text-xs">Outcome notes<textarea aria-label="Outcome notes" required maxLength={2000} rows={3} className={textareaBaseClass} value={notes} onChange={event => setNotes(event.target.value)} /></label>
        <label className="block text-sm"><input type="checkbox" checked={scheduleNext} onChange={event => setScheduleNext(event.target.checked)} /> Schedule next follow-up</label>
        {scheduleNext && <ScheduleFields draft={next} setDraft={setNext} branchId={row.branch.id} />}
      </fieldset>
      <p className="text-xs text-slate-500">Completion records this action and outcome in customer history. It does not mark the inquiry won or lost.</p>
      <div className="flex gap-2 pt-3 border-t border-slate-200"><Button type="submit" variant="primary" disabled={busy}>{busy ? 'Saving...' : 'Complete Follow-up'}</Button><Button disabled={busy} onClick={onClose}>Cancel</Button></div>
    </form>
  </Drawer>;
}

function ChangeFollowUp({row, kind, onClose, onSaved}: {row: FollowUpRow; kind: 'reschedule' | 'cancel'; onClose: () => void; onSaved: () => void}) {
  const [due, setDue] = useState(''); const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const request = useRef({id: crypto.randomUUID(), payload: ''});
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (busy) return; setError('');
    const payload = {version: row.version, reason, ...(kind === 'reschedule' ? {due_at: due ? new Date(due).toISOString() : ''} : {})};
    const key = JSON.stringify(payload);
    if (request.current.payload && request.current.payload !== key) request.current.id = crypto.randomUUID();
    request.current.payload = key; setBusy(true);
    try {await mutate(`follow-ups/${row.id}/${kind}`, {...payload, request_id: request.current.id}); onSaved();}
    catch (error) {setError(message(error));} finally {setBusy(false);}
  }
  return <Drawer open onClose={() => !busy && onClose()} title={`${kind === 'reschedule' ? 'Reschedule' : 'Cancel'} follow-up #${row.id}`} widthClass="max-w-xl">
    <form className="space-y-5" onSubmit={save}>
      <div className="text-sm"><strong>{row.customer_name} · {row.action}</strong><p>Current due: {new Date(row.due_at).toLocaleString()}</p></div>
      <Notice error={error} />
      <fieldset disabled={busy} className="space-y-3">
        {kind === 'reschedule' && <TextField label="New follow-up date and time" type="datetime-local" required value={due} onChange={setDue} />}
        <label className="block text-xs">Reason for {kind === 'reschedule' ? 'rescheduling' : 'cancellation'}<textarea aria-label={kind === 'reschedule' ? 'Reason for rescheduling' : 'Reason for cancellation'} required maxLength={2000} rows={3} value={reason} onChange={event => setReason(event.target.value)} className={textareaBaseClass} /></label>
      </fieldset>
      <p className="text-xs text-slate-500">{kind === 'reschedule' ? 'The previous schedule and your reason remain in history.' : 'The follow-up stays in history as cancelled. This does not mark the inquiry lost.'} No SMS is sent.</p>
      <div className="flex gap-2 pt-3 border-t border-slate-200"><Button type="submit" variant={kind === 'cancel' ? 'danger' : 'primary'} disabled={busy}>{busy ? 'Saving...' : kind === 'cancel' ? 'Confirm Cancellation' : 'Save New Schedule'}</Button><Button onClick={onClose} disabled={busy}>Keep Unchanged</Button></div>
    </form>
  </Drawer>;
}

interface ChangeRow {id: number; kind: string; old_due_at: string; new_due_at: string; old_status: string; new_status: string; reason: string; changed_by: string; changed_at: string}
function FollowUpHistory({row, onClose}: {row: FollowUpRow; onClose: () => void}) {
  const [page, setPage] = useState(1); const [size, setSize] = useState(15);
  const directory = useDirectory<ChangeRow>(`follow-ups/${row.id}/history`, {page, page_size: size});
  return <Drawer open onClose={onClose} title={`Schedule changes · Follow-up #${row.id}`} widthClass="max-w-3xl">
    <div className="space-y-3"><p className="text-sm">{row.customer_name} · {row.action} · {row.status}</p><p className="text-xs text-slate-500">Created by {row.created_by}. Current due: {new Date(row.due_at).toLocaleString()}. Reschedules and cancellations appear below.</p>
      {directory.error && <Button size="sm" onClick={directory.reload}>Retry change history</Button>}
      <LiveTable rows={directory.data.results} loading={directory.loading} error={directory.error} columns={[
        {label: 'Change', cell: item => <><strong>{item.kind}</strong><div className="text-xs text-slate-500">{item.changed_by} · {new Date(item.changed_at).toLocaleString()}</div></>},
        {label: 'Schedule / status', cell: item => <><div>Previous: {new Date(item.old_due_at).toLocaleString()}</div><div>{item.kind === 'Rescheduled' ? `New: ${new Date(item.new_due_at).toLocaleString()}` : `${item.old_status} → ${item.new_status}`}</div></>},
        {label: 'Reason', cell: item => item.reason},
      ]} /><ServerPagination data={directory.data} setPage={setPage} setSize={value => {setSize(value); setPage(1);}} />
    </div>
  </Drawer>;
}

export function FollowUps({customerId, initialStatus = 'Pending'}: {customerId?: number; initialStatus?: 'Pending' | 'Overdue'}) {
  const [filters, setFilters] = useState({status: initialStatus as string, priority: 'all', search: '', from: '', to: ''});
  const [page, setPage] = useState(1); const [size, setSize] = useState(15);
  const [completing, setCompleting] = useState<FollowUpRow | null>(null); const [success, setSuccess] = useState('');
  const [changing, setChanging] = useState<{row: FollowUpRow; kind: 'reschedule' | 'cancel'} | null>(null);
  const [history, setHistory] = useState<FollowUpRow | null>(null);
  const directory = useDirectory<FollowUpRow>('follow-ups', {...filters, page, page_size: size, ...(customerId ? {customer: customerId} : {})});
  function filter(key: keyof typeof filters, value: string) {setFilters(previous => ({...previous, [key]: value})); setPage(1);}
  return <div className="space-y-3">
    <RecordFollowUpButton customerId={customerId} onSaved={()=>{directory.reload();setSuccess('Follow-up recorded.')}}/>
    {success && <p role="status" className="p-3 text-sm rounded bg-green-50 text-green-800">{success}</p>}
    <FilterCard>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">Follow-up status:</span>
        <select aria-label="Follow-up status" className={filterControlClass} value={filters.status} onChange={event => filter('status', event.target.value)}>
          {['Pending', 'Overdue', 'Completed', 'Cancelled', 'all'].map(option => <option key={option} value={option}>{option === 'all' ? 'All' : option}</option>)}
        </select>
      </label>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">Follow-up priority:</span>
        <select aria-label="Follow-up priority" className={filterControlClass} value={filters.priority} onChange={event => filter('priority', event.target.value)}>
          {['all', 'High', 'Medium', 'Low'].map(option => <option key={option} value={option}>{option === 'all' ? 'All' : option}</option>)}
        </select>
      </label>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">Search follow-ups:</span>
        <input aria-label="Search follow-ups" className={filterControlClass} value={filters.search} onChange={event => filter('search', event.target.value)} />
      </label>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">Due from:</span>
        <input aria-label="Due from" type="date" className={filterControlClass} value={filters.from} onChange={event => filter('from', event.target.value)} />
      </label>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">Due to:</span>
        <input aria-label="Due to" type="date" className={filterControlClass} value={filters.to} onChange={event => filter('to', event.target.value)} />
      </label>
      <div className="inline-flex items-center gap-2 ml-auto">
        <Button size="sm" variant="secondary" onClick={() => {setFilters({status: 'Pending', priority: 'all', search: '', from: '', to: ''}); setPage(1);}} className="!bg-slate-600 !text-white !border-slate-600 hover:!bg-slate-700">Clear follow-up filters</Button>
        <Button size="sm" variant="secondary" onClick={directory.reload}>Refresh follow-ups</Button>
      </div>
    </FilterCard>
    <p className="text-xs text-slate-500">Schedule work from an inquiry using Schedule follow-up. Pending includes overdue actions.</p>
    <LiveTable rows={directory.data.results} loading={directory.loading} error={directory.error} columns={[
      {label: 'Customer / inquiry', cell: row => <>{row.customer_name}<div className="text-xs text-slate-500">{row.customer_mobile} · Inquiry #{row.inquiry_id} · {row.branch.name}</div></>},
      {label: 'Action / due', cell: row => <><strong>{row.action}</strong><div>{new Date(row.due_at).toLocaleString()}</div><span className={row.overdue ? 'text-red-700 font-medium' : 'text-slate-500'}>{row.overdue ? 'Overdue' : row.status} · {row.priority}</span>{row.notes && <div className="text-xs">{row.notes}</div>}{row.previous_id && <div className="text-xs text-slate-500">After follow-up #{row.previous_id}</div>}</>},
      {label: 'Responsibility', cell: row => <>{row.assigned_employee?.name || 'Unassigned'}<div className="text-xs text-slate-500">Created by {row.created_by}</div></>},
      {label: 'Outcome', cell: row => row.status === 'Completed' ? <>{row.outcome}<div className="text-xs">{row.outcome_notes}</div><div className="text-xs text-slate-500">{row.completed_by} · {row.completed_at ? new Date(row.completed_at).toLocaleString() : ''}</div></> : row.status === 'Cancelled' ? <>Cancelled<div className="text-xs">{row.cancellation_reason}</div><div className="text-xs text-slate-500">{row.cancelled_by} · {row.cancelled_at ? new Date(row.cancelled_at).toLocaleString() : ''}</div></> : 'Pending'},
      {label: 'Actions', cell: row => <div className="flex flex-wrap gap-1">{row.can_complete && <Button size="sm" onClick={() => {setSuccess(''); setCompleting(row);}}>Complete</Button>}{row.can_reschedule && <Button size="sm" onClick={() => {setSuccess(''); setChanging({row, kind: 'reschedule'});}}>Reschedule</Button>}{row.can_cancel && <Button size="sm" onClick={() => {setSuccess(''); setChanging({row, kind: 'cancel'});}}>Cancel Follow-up</Button>}<Button size="sm" variant="ghost" onClick={() => setHistory(row)}>Change History</Button></div>},
    ]} />
    <ServerPagination data={directory.data} setPage={setPage} setSize={value => {setSize(value); setPage(1);}} />
    {completing && <CompleteFollowUp row={completing} onClose={() => setCompleting(null)} onSaved={() => {setCompleting(null); setSuccess('Follow-up completed and customer history updated.'); directory.reload();}} />}
    {changing && <ChangeFollowUp row={changing.row} kind={changing.kind} onClose={() => setChanging(null)} onSaved={() => {setSuccess(changing.kind === 'reschedule' ? 'Follow-up rescheduled. Previous schedule preserved in history.' : 'Follow-up cancelled. History preserved.'); setChanging(null); directory.reload();}} />}
    {history && <FollowUpHistory row={history} onClose={() => setHistory(null)} />}
  </div>;
}

export function RecordFollowUpButton({customerId,inquiryId,onSaved}:{customerId?:number;inquiryId?:number|null;onSaved?:()=>void}) {
  const [open,setOpen]=useState(false),[selected,setSelected]=useState<FollowUpInquiry|null>(null),[inquiries,setInquiries]=useState<(FollowUpInquiry&{status:string;can_schedule?:boolean})[]>([]),[error,setError]=useState('');
  useEffect(()=>{if(!open)return;let active=true;setError('');(async()=>{let results:(FollowUpInquiry&{status:string;can_schedule?:boolean})[]=[];let page=1;let total=1;do{const data=await get<Directory<FollowUpInquiry&{status:string;can_schedule?:boolean}>>('inquiries',{...(customerId?{customer:customerId}:{}),page,page_size:100});results.push(...data.results);total=data.total_pages;page++}while(page<=total);if(active){const available=results.filter(x=>x.status!=='Lost'&&x.can_schedule!==false);setInquiries(available);if(inquiryId){const linked=available.find(x=>x.id===inquiryId);if(linked)setSelected(linked)}}})().catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[open,customerId,inquiryId]);
  const close=()=>{setOpen(false);setSelected(null)};
  return <><Button size="sm" onClick={()=>setOpen(true)}>Record follow-up</Button>{open&&(selected?<ScheduleFollowUp inquiry={selected} onClose={close} onSaved={()=>{close();onSaved?.()}}/>:<Drawer open onClose={close} title="Record follow-up" widthClass="max-w-xl"><Notice error={error}/><p className="text-sm mb-3">Choose the inquiry for this follow-up. If the customer has no open inquiry, record an inquiry first.</p><select aria-label="Follow-up inquiry" className={inputBaseClass} value="" onChange={e=>setSelected(inquiries.find(x=>x.id===Number(e.target.value))||null)}><option value="">Choose inquiry</option>{inquiries.map(x=><option key={x.id} value={x.id}>#{x.id} · {x.customer_name} · {x.status}</option>)}</select></Drawer>)}</>;
}
