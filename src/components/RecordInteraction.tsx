import React, {useEffect, useRef, useState} from 'react';
import {Directory, get, mutate} from '../api/workspace';
import {useWorkspace} from '../context/WorkspaceContext';
import {useApp} from '../context/AppContext';
import {Button} from './ui/Button';
import {Drawer} from './ui/Drawer';
import {inputBaseClass, textareaBaseClass} from './ui/FormControls';
import {Notice, message, TextField, SelectField} from './WorkspaceUI';

export const manualInteractionTypes = ['Phone call', 'Showroom visit', 'Site visit', 'Meeting', 'Online message', 'Other interaction'];
function localNow() {const now = new Date(); return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);}
interface InquiryOption {id: number; status: string; requirements: string}

export function RecordInteraction({customerId, onClose, onSaved}: {customerId: number; onClose: () => void; onSaved: () => void}) {
  const workspace = useWorkspace(); const {effectiveBranchId} = useApp();
  const branches = (workspace.data?.branches || []).filter(branch => branch.status !== 'Inactive');
  const [draft, setDraft] = useState({branch: branches.length === 1 ? String(branches[0].id) : effectiveBranchId !== 'all' ? effectiveBranchId : '',
    inquiry: '', activity_type: '', occurred_at: localNow(), notes: ''});
  const [options, setOptions] = useState<InquiryOption[]>([]); const [loading, setLoading] = useState(true);
  const [lookupError, setLookupError] = useState(''); const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const request = useRef({id: crypto.randomUUID(), payload: ''});
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setLookupError('');
    async function load() {
      try {
        const all: InquiryOption[] = []; let page = 1; let pages = 1;
        do {const data = await get<Directory<InquiryOption>>('inquiries', {customer: customerId, page, page_size: 100}, controller.signal); all.push(...data.results); pages = data.total_pages; page += 1;} while (page <= pages && !controller.signal.aborted);
        if (!controller.signal.aborted) {setOptions(all); setLoading(false);}
      } catch (error) {if (!controller.signal.aborted) {setLookupError(message(error)); setLoading(false);}}
    }
    void load(); return () => controller.abort();
  }, [customerId, retry]);
  function set(key: keyof typeof draft, value: string) {setDraft(previous => ({...previous, [key]: value}));}
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (busy) return; setError('');
    const payload = {...draft, inquiry: draft.inquiry || null, occurred_at: draft.occurred_at ? new Date(draft.occurred_at).toISOString() : ''};
    const key = JSON.stringify(payload);
    if (request.current.payload && request.current.payload !== key) request.current.id = crypto.randomUUID();
    request.current.payload = key; setBusy(true);
    try {await mutate(`customers/${customerId}/activities`, {...payload, request_id: request.current.id}); onSaved();}
    catch (error) {setError(message(error));} finally {setBusy(false);}
  }
  return <Drawer open onClose={() => !busy && onClose()} title="Record Customer Interaction" widthClass="max-w-xl"><form className="space-y-5" onSubmit={save}>
    <Notice error={error} />
    <fieldset disabled={busy} className="space-y-3">
      <SelectField label="Recording branch" options={branches} value={draft.branch} onChange={value => set('branch', value)} all={false} />
      <label className="block text-xs">Interaction type<select aria-label="Interaction type" className={inputBaseClass} required value={draft.activity_type} onChange={event => set('activity_type', event.target.value)}><option value="">Choose...</option>{manualInteractionTypes.map(value => <option key={value}>{value}</option>)}</select></label>
      <TextField label="When did it happen?" required type="datetime-local" value={draft.occurred_at} onChange={value => set('occurred_at', value)} />
      <label className="block text-xs">Related inquiry (optional)<select aria-label="Related inquiry (optional)" className={inputBaseClass} disabled={loading || !!lookupError} value={draft.inquiry} onChange={event => set('inquiry', event.target.value)}><option value="">General customer interaction</option>{options.map(option => <option key={option.id} value={option.id}>#{option.id} · {option.status} · {option.requirements}</option>)}</select></label>
      {loading && <p role="status" className="text-xs">Loading inquiries...</p>}<Notice error={lookupError} />{lookupError && <Button size="sm" onClick={() => setRetry(value => value + 1)}>Retry related inquiries</Button>}
      <label className="block text-xs">Interaction notes / outcome<textarea aria-label="Interaction notes / outcome" required rows={4} maxLength={4000} value={draft.notes} onChange={event => set('notes', event.target.value)} className={textareaBaseClass} /></label>
    </fieldset>
    <p className="text-xs text-slate-500">Record an interaction that already happened. Use Follow-ups for planned work. This adds history without changing inquiry stages, completing follow-ups or sending SMS.</p>
    <div className="flex gap-2 pt-3 border-t border-slate-200"><Button type="submit" variant="primary" disabled={busy || loading || !!lookupError}>{busy ? 'Saving...' : 'Save Interaction'}</Button><Button disabled={busy} onClick={onClose}>Cancel</Button></div>
  </form></Drawer>;
}
