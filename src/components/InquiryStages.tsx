import React, {useRef, useState} from 'react';
import {mutate} from '../api/workspace';
import {Button} from './ui/Button';
import {Drawer} from './ui/Drawer';
import {inputBaseClass, textareaBaseClass} from './ui/FormControls';
import {Notice, message, useDirectory, LiveTable, ServerPagination} from './WorkspaceUI';

export const inquiryStages = ['New Inquiry', 'Contacted', 'Requirement Collected', 'Site Visit / Measurement', 'Quotation / Proposal', 'Follow-up / Negotiation', 'On Hold', 'Lost', 'Won'];
const lossReasons = ['Price too high', 'Competitor selected', 'Project cancelled', 'Product unavailable', 'Customer stopped responding', 'Poor follow-up', 'Other'];
export interface StageInquiry {id: number; status: string; version: number; customer_name: string; pending_follow_up_count: number}

export function UpdateInquiryStage({inquiry, onClose, onSaved}: {inquiry: StageInquiry; onClose: () => void; onSaved: () => void}) {
  const [status, setStatus] = useState(''); const [reason, setReason] = useState(''); const [lossReason, setLossReason] = useState('');
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const request = useRef({id: crypto.randomUUID(), payload: ''});
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (busy) return; setError('');
    const payload = {status, reason, loss_reason: status === 'Lost' ? lossReason : '', version: inquiry.version};
    const key = JSON.stringify(payload);
    if (request.current.payload && request.current.payload !== key) request.current.id = crypto.randomUUID();
    request.current.payload = key; setBusy(true);
    try {await mutate(`inquiries/${inquiry.id}/stage`, {...payload, request_id: request.current.id}); onSaved();}
    catch (error) {setError(message(error));} finally {setBusy(false);}
  }
  return <Drawer open onClose={() => !busy && onClose()} title={`Update inquiry #${inquiry.id} stage`} widthClass="max-w-xl">
    <form onSubmit={save} className="space-y-5"><p className="text-sm">{inquiry.customer_name} · Current stage: {inquiry.status}</p><Notice error={error} />
      <fieldset disabled={busy} className="space-y-3">
        <label className="block text-xs">New inquiry stage<select aria-label="New inquiry stage" required className={inputBaseClass} value={status} onChange={event => {setStatus(event.target.value); setLossReason('');}}><option value="">Choose stage...</option>{inquiryStages.filter(value => value !== inquiry.status && value !== 'Won').map(value => <option key={value}>{value}</option>)}</select></label>
        {status === 'Lost' && <label className="block text-xs">Lost reason<select aria-label="Lost reason" required className={inputBaseClass} value={lossReason} onChange={event => setLossReason(event.target.value)}><option value="">Choose reason...</option>{lossReasons.map(value => <option key={value}>{value}</option>)}</select></label>}
        <label className="block text-xs">Reason / progress notes<textarea aria-label="Reason / progress notes" required maxLength={2000} rows={3} className={textareaBaseClass} value={reason} onChange={event => setReason(event.target.value)} /></label>
      </fieldset>
      {(status === 'Lost' || status === 'On Hold') && inquiry.pending_follow_up_count > 0 && <p role="status" className="p-3 text-sm rounded bg-amber-50 text-amber-900">{inquiry.pending_follow_up_count} pending follow-up(s) will remain active. Review or cancel them separately in Follow-ups.</p>}
      <p className="text-xs text-slate-500">The previous stage, notes and staff member remain in history. No SMS is sent.</p>
      <div className="flex gap-2 pt-3 border-t border-slate-200"><Button type="submit" variant="primary" disabled={busy}>{busy ? 'Saving...' : 'Save Stage'}</Button><Button disabled={busy} onClick={onClose}>Cancel</Button></div>
    </form>
  </Drawer>;
}

interface StageChange {id: number; from_stage: string; to_stage: string; reason: string; loss_reason: string; changed_by: string; changed_at: string}
export function InquiryStageHistory({inquiry, onClose}: {inquiry: StageInquiry; onClose: () => void}) {
  const [page, setPage] = useState(1); const [size, setSize] = useState(15);
  const directory = useDirectory<StageChange>(`inquiries/${inquiry.id}/stage-history`, {page, page_size: size});
  return <Drawer open onClose={onClose} title={`Stage history · Inquiry #${inquiry.id}`} widthClass="max-w-3xl">
    <div className="space-y-3"><p className="text-sm">{inquiry.customer_name} · Current stage: {inquiry.status}</p>
      {directory.error && <Button size="sm" onClick={directory.reload}>Retry stage history</Button>}
      <LiveTable rows={directory.data.results} loading={directory.loading} error={directory.error} columns={[
        {label: 'Stage change', cell: row => <><strong>{row.from_stage} → {row.to_stage}</strong><div className="text-xs text-slate-500">{row.changed_by} · {new Date(row.changed_at).toLocaleString()}</div></>},
        {label: 'Reason / notes', cell: row => <>{row.loss_reason && <div className="font-medium">{row.loss_reason}</div>}{row.reason}</>},
      ]} /><ServerPagination data={directory.data} setPage={setPage} setSize={value => {setSize(value); setPage(1);}} />
    </div>
  </Drawer>;
}
