import {MultiSelect} from './ui/MultiSelect';
import {ProductCategorySelect} from './ProductCategorySelect';
import React, {useEffect, useRef, useState} from 'react';
import {get, mutate, Directory, Option} from '../api/workspace';
import {useWorkspace} from '../context/WorkspaceContext';
import {Button} from './ui/Button';
import {Drawer} from './ui/Drawer';
import {CustomerTypeInput} from './ui/CustomerTypeInput';
import {inputBaseClass, textareaBaseClass} from './ui/FormControls';
import {Notice, message, TextField, SelectField} from './WorkspaceUI';

export interface InquiryCustomer {id: number; name: string; mobile: string; status: string; branch: Option}
const sources = ['Showroom visit', 'Phone inquiry', 'Website / Social media', 'Employee reference', 'Employee site visit', 'Other'];
function localNow() {const now = new Date(); return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);}
const initial = () => ({branch: '', source: '', assigned_employees: [] as number[], categories: [] as number[], requirements: '', estimated_value: '', next_follow_up: '', occurred_at: localNow()});

export function InquiryRegistration({open, customer, defaultBranch, types, createType, onClose, onSaved}: {
  open: boolean; customer: InquiryCustomer | null; defaultBranch: string; types: string[];
  createType: (name: string) => Promise<string>; onClose: () => void; onSaved: () => void;
}) {
  const workspace = useWorkspace();
  const [draft, setDraft] = useState(initial);
  const [categoryBusy,setCategoryBusy]=useState(false);
  const [newCustomer, setNewCustomer] = useState({name: '', mobile: '', customer_type: 'Homeowner', address: '', email: ''});
  const [mode, setMode] = useState<'existing' | 'new'>('existing');
  const [selected, setSelected] = useState<InquiryCustomer | null>(null);
  const [query, setQuery] = useState(''); const [matches, setMatches] = useState<InquiryCustomer[]>([]);
  const [loading, setLoading] = useState(false); const [searchError, setSearchError] = useState('');
  const [retry, setRetry] = useState(0); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const requestId = useRef(''); const lastPayload = useRef('');
  useEffect(() => {
    if (!open) return;
    setDraft({...initial(), branch: defaultBranch}); setMode('existing'); setSelected(customer); setQuery(''); setError('');
    setNewCustomer({name: '', mobile: '', customer_type: 'Homeowner', address: '', email: ''});
    requestId.current = crypto.randomUUID(); lastPayload.current = '';
  }, [open, customer, defaultBranch]);
  useEffect(() => {
    if (!open || mode !== 'existing' || selected) return;
    const controller = new AbortController(); setLoading(true); setSearchError('');
    get<Directory<InquiryCustomer>>('customers', {search: query, status: 'Active', page_size: 15}, controller.signal)
      .then(data => {if (!controller.signal.aborted) {setMatches(data.results); setLoading(false);}})
      .catch(error => {if (!controller.signal.aborted) {setMatches([]); setSearchError(message(error)); setLoading(false);}});
    return () => controller.abort();
  }, [open, mode, selected, query, retry]);
  const branches = (workspace.data?.branches || []).filter(branch => branch.status !== 'Inactive');
  const employees = (workspace.data?.employees || []).filter(employee => employee.status === 'Active' && String(employee.branch_id) === draft.branch);
  const set = (key: keyof typeof draft, value: string) => setDraft(previous => ({...previous, [key]: value, ...(key === 'branch' ? {assigned_employees: []} : {})}));
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (busy || categoryBusy) return; setError('');
    if (mode === 'existing' && !selected) {setError('Select an existing customer before saving.'); return;}
    if (mode === 'new' && !newCustomer.customer_type) {setError('Select or add a customer type.'); return;}
    const payload = {...draft, occurred_at: draft.occurred_at ? new Date(draft.occurred_at).toISOString() : '',
      ...(mode === 'existing' ? {customer_id: selected!.id} : {new_customer: newCustomer})};
    const key = JSON.stringify(payload);
    if (lastPayload.current && lastPayload.current !== key) requestId.current = crypto.randomUUID();
    lastPayload.current = key;
    setBusy(true);
    try {await mutate('inquiries', {...payload, request_id: requestId.current}); onSaved();}
    catch (error) {setError(message(error));} finally {setBusy(false);}
  }
  return <Drawer open={open} onClose={() => !busy && !categoryBusy && onClose()} title="Record Customer Inquiry" widthClass="max-w-2xl">
    <form onSubmit={save} className="space-y-5">
      <Notice error={error} />
      <fieldset disabled={busy || categoryBusy} className="space-y-4">
        <div className="flex gap-5 text-sm"><label className="inline-flex items-center gap-2"><input type="radio" name="customer-mode" checked={mode === 'existing'} onChange={() => setMode('existing')} /> Existing customer</label><label className="inline-flex items-center gap-2"><input type="radio" name="customer-mode" checked={mode === 'new'} onChange={() => setMode('new')} /> New customer</label></div>
        {mode === 'existing' ? selected ? <div className="rounded border p-3 text-sm space-y-2"><div><strong>{selected.name}</strong><div>{selected.mobile} · {selected.branch.name}</div></div><Button size="sm" onClick={() => setSelected(null)}>Change customer</Button></div> : <div className="space-y-2">
          <TextField label="Find customer by name or mobile" value={query} onChange={setQuery} />
          <Notice error={searchError} />{searchError && <Button size="sm" onClick={() => setRetry(value => value + 1)}>Retry customer search</Button>}
          {loading ? <p role="status" className="text-sm">Searching customers...</p> : !searchError && <div className="max-h-40 overflow-auto border rounded">{matches.length ? matches.map(customer => <button type="button" key={customer.id} onClick={() => setSelected(customer)} className="block w-full p-2 text-left text-sm hover:bg-slate-50 border-b">{customer.name} · {customer.mobile} · {customer.branch.name}</button>) : <p className="p-3 text-sm text-slate-500">No matching active customers. Choose New customer to register one.</p>}</div>}
        </div> : <div className="grid sm:grid-cols-2 gap-4">
          <TextField label="Customer name" required value={newCustomer.name} onChange={name => setNewCustomer(previous => ({...previous, name}))} />
          <TextField label="Mobile number" type="tel" required value={newCustomer.mobile} onChange={mobile => setNewCustomer(previous => ({...previous, mobile}))} />
          <CustomerTypeInput value={newCustomer.customer_type} options={types} onChange={customer_type => setNewCustomer(previous => ({...previous, customer_type}))} onCreate={createType} />
          <TextField label="Email (optional)" type="email" value={newCustomer.email} onChange={email => setNewCustomer(previous => ({...previous, email}))} />
          <div className="sm:col-span-2"><TextField label="Address (optional)" value={newCustomer.address} onChange={address => setNewCustomer(previous => ({...previous, address}))} /></div>
        </div>}
        <div className="grid sm:grid-cols-2 gap-4">
          <SelectField label="Inquiry branch" value={draft.branch} options={branches} all={false} onChange={value => set('branch', value)} />
          <label className="block text-xs">How did this interaction happen?<select aria-label="How did this interaction happen?" required className={inputBaseClass} value={draft.source} onChange={event => set('source', event.target.value)}><option value="">Choose...</option>{sources.map(source => <option key={source}>{source}</option>)}</select></label>
          <MultiSelect label="Assigned employees" value={draft.assigned_employees} options={employees} onChange={assigned_employees=>setDraft(previous=>({...previous,assigned_employees}))}/>
          <TextField label="Interaction date and time" required type="datetime-local" value={draft.occurred_at} onChange={value => set('occurred_at', value)} />
          <ProductCategorySelect value={draft.categories} onChange={categories=>setDraft(previous=>({...previous,categories}))} onBusyChange={setCategoryBusy}/>
          <TextField label="Estimated opportunity value NPR (optional)" value={draft.estimated_value} onChange={value => set('estimated_value', value)} />
          <TextField label="Next follow-up date (optional)" type="date" value={draft.next_follow_up} onChange={value => set('next_follow_up', value)} />
        </div>
        <label className="block text-xs">Customer requirements<textarea aria-label="Customer requirements" required maxLength={4000} className={textareaBaseClass} rows={3} value={draft.requirements} onChange={event => set('requirements', event.target.value)} /></label>
      </fieldset>
      <p className="text-xs text-slate-500">SMS follows the configured event rules. This reference follow-up date does not create a scheduled follow-up; use Schedule follow-up for reminders.</p>
      <div className="flex gap-2 pt-3 border-t border-slate-200"><Button type="submit" variant="primary" disabled={busy || categoryBusy}>{busy ? 'Saving...' : 'Save Inquiry'}</Button><Button disabled={busy || categoryBusy} onClick={onClose}>Cancel</Button></div>
    </form>
  </Drawer>;
}
