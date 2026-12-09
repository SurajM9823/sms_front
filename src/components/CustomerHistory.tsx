import React, {useState} from 'react';
import {Option} from '../api/workspace';
import {Button} from './ui/Button';
import {ScheduleFollowUp} from './FollowUps';
import {useDirectory, LiveTable, ServerPagination} from './WorkspaceUI';

interface InquiryRow {id: number; customer_name: string; customer_mobile: string; branch: Option; source: string; requirements: string; interested_in: string; status: string; registered_by: string; assigned_employee: Option | null; estimated_value: string | null; next_follow_up: string | null; created_at: string; can_schedule: boolean}
interface Activity {id: number; inquiry_id: number; activity_type: string; notes: string; branch: Option; recorded_by: string; occurred_at: string}
export function InquiryList({customerId, revision = 0}: {customerId?: number; revision?: number}) {
  const [page, setPage] = useState(1); const [size, setSize] = useState(15);
  const [scheduling, setScheduling] = useState<InquiryRow | null>(null);
  const [success, setSuccess] = useState('');
  const directory = useDirectory<InquiryRow>('inquiries', {page, page_size: size, ...(customerId ? {customer: customerId} : {}), revision});
  return <div className="space-y-3">{success && <p role="status" className="p-3 text-sm rounded bg-green-50 text-green-800">{success}</p>}{directory.error && <Button size="sm" onClick={directory.reload}>Retry inquiries</Button>}<LiveTable rows={directory.data.results} loading={directory.loading} error={directory.error} columns={[
    ...(!customerId ? [{label: 'Customer', cell: (row: InquiryRow) => <>{row.customer_name}<div className="text-xs text-slate-500">{row.customer_mobile}</div></>}] : []),
    {label: 'Inquiry', cell: row => <><strong>#{row.id} · {row.status}</strong><div className="text-xs text-slate-500">{new Date(row.created_at).toLocaleString()}</div>{row.requirements}{row.interested_in && <div className="text-xs">Interest: {row.interested_in}</div>}</>},
    {label: 'Source / branch', cell: row => <>{row.source}<div className="text-xs text-slate-500">{row.branch.name}</div></>},
    {label: 'Assignment', cell: row => <>{row.assigned_employee?.name || 'Unassigned'}<div className="text-xs text-slate-500">Registered by {row.registered_by}</div></>},
    {label: 'Estimate / initial follow-up date', cell: row => <>{row.estimated_value !== null ? `NPR ${row.estimated_value}` : 'No estimate'}<div className="text-xs text-slate-500">{row.next_follow_up || 'No initial follow-up date'}</div></>},
    {label: 'Action', cell: row => row.can_schedule ? <Button size="sm" onClick={() => {setSuccess(''); setScheduling(row);}}>Schedule follow-up</Button> : <span className="text-xs text-slate-500">View only</span>},
  ]} /><ServerPagination data={directory.data} setPage={setPage} setSize={value => {setSize(value); setPage(1);}} />{scheduling && <ScheduleFollowUp inquiry={scheduling} onClose={() => setScheduling(null)} onSaved={() => {setScheduling(null); setSuccess('Follow-up scheduled successfully.'); directory.reload();}} />}</div>;
}
export function ActivityHistory({customerId}: {customerId: number}) {
  const [page, setPage] = useState(1); const [size, setSize] = useState(15);
  const directory = useDirectory<Activity>(`customers/${customerId}/activities`, {page, page_size: size});
  return <div className="space-y-3">{directory.error && <Button size="sm" onClick={directory.reload}>Retry activity history</Button>}<LiveTable rows={directory.data.results} loading={directory.loading} error={directory.error} columns={[
    {label: 'Interaction', cell: row => <><strong>{row.activity_type}</strong><div className="text-xs text-slate-500">{new Date(row.occurred_at).toLocaleString()}</div>{row.notes}</>},
    {label: 'Recorded by / branch', cell: row => <>{row.recorded_by}<div className="text-xs text-slate-500">{row.branch.name} · Inquiry #{row.inquiry_id}</div></>},
  ]} /><ServerPagination data={directory.data} setPage={setPage} setSize={value => {setSize(value); setPage(1);}} /></div>;
}
