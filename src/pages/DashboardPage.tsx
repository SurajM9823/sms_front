import React, {useEffect, useState} from 'react';
import {get} from '../api/workspace';
import {useApp} from '../context/AppContext';
import {useWorkspace} from '../context/WorkspaceContext';
import {PageHeader} from '../components/ui/PageHeader';
import {Button} from '../components/ui/Button';
import {Notice, message, TextField, SelectField} from '../components/WorkspaceUI';

interface FollowUp {id: number; inquiry_id: number; customer_id: number; customer_name: string; branch_name: string; action: string; due_at: string; priority: string; employee: string}
interface Overview {
  period: {from: string; to: string}; branch: {id: number; name: string} | null; generated_at: string;
  customers_registered: number; inquiries_registered: number;
  stages: {stage: string; count: number}[]; conversion: {won: number; lost: number; eligible: number; rate: string | null};
  sales: {count: number; total: string}; follow_ups: {pending: number; overdue: number; upcoming: FollowUp[]; oldest_overdue: FollowUp[]};
  recent_sales: {id: number; customer_id: number; customer_name: string; inquiry_id: number | null; reference: string; amount: string; date: string; branch_name: string}[];
  recent_activities: {id: number; customer_id: number; customer_name: string; type: string; occurred_at: string; branch_name: string}[];
}
function dateKey(date: Date) {return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;}

export function DashboardPage() {
  const {effectiveBranchId, navigate} = useApp(); const workspace = useWorkspace();
  const [from, setFrom] = useState(() => dateKey(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  const [to, setTo] = useState(() => dateKey(new Date()));
  const [branch, setBranch] = useState('all');
  const [data, setData] = useState<Overview | null>(null); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [revision, setRevision] = useState(0);
  useEffect(() => {if (!workspace.loading && workspace.data) setBranch(effectiveBranchId);}, [effectiveBranchId, workspace.loading, workspace.data]);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError(''); setData(null);
    if (workspace.loading) return () => controller.abort();
    if (workspace.error || !workspace.data) {setError(workspace.error || 'Unable to load workspace. Please retry.'); setLoading(false); return () => controller.abort();}
    if (!from || !to) {setError('Choose both overview dates.'); setLoading(false); return () => controller.abort();}
    get<Overview>('crm/overview', {from, to, branch}, controller.signal).then(result => {
      if (!controller.signal.aborted) {
        if (!result.conversion || !Array.isArray(result.stages) || !result.follow_ups || !Array.isArray(result.recent_sales)) throw new Error('The CRM overview is unavailable. Update the backend and retry.');
        setData(result); setLoading(false);
      }
    }).catch(error => {if (!controller.signal.aborted) {setError(message(error)); setLoading(false);}});
    return () => controller.abort();
  }, [from, to, branch, revision, workspace.loading, workspace.error, workspace.data]);
  function openCustomer(id: number, tab: string) {navigate('customers', tab, String(id));}
  function followUps(title: string, rows: FollowUp[]) {
    return <section className="bg-white border rounded p-4 space-y-3"><h2 className="text-sm font-semibold">{title}</h2>{rows.length ? rows.map(row => <div key={row.id} className="border-t pt-2 text-sm"><button type="button" className="text-blue-900 hover:underline font-medium" onClick={() => openCustomer(row.customer_id, 'followups')}>{row.customer_name}</button><div>{row.action} · {new Date(row.due_at).toLocaleString()}</div><div className="text-xs text-slate-500">{row.employee} · {row.priority} · {row.branch_name} · Follow-up #{row.id}</div></div>) : <p className="text-sm text-slate-500">No matching pending work.</p>}</section>;
  }
  return <div className="space-y-4"><PageHeader title="Dashboard" description="Customer, inquiry, sales and follow-up overview from saved records." actions={<><Button size="sm" onClick={() => navigate('customers', 'inquiries')}>Open Inquiries</Button><Button size="sm" onClick={() => navigate('sales')}>Open Sales</Button></>} />
    <div className="flex flex-wrap gap-3 items-end"><TextField label="Overview from" type="date" value={from} onChange={setFrom} /><TextField label="Overview to" type="date" value={to} onChange={setTo} /><SelectField label="CRM branch" options={workspace.data?.customer_branches || workspace.data?.branches || []} value={branch} onChange={setBranch} /><Button size="sm" onClick={() => setRevision(value => value+1)}>Refresh overview</Button></div>
    <Notice error={error} />{error && <Button size="sm" onClick={() => setRevision(value => value+1)}>Retry overview</Button>}
    {loading && <p role="status" className="p-5 text-sm text-slate-500">Loading CRM overview...</p>}
    {!loading && data && <>
      <p className="text-xs text-slate-500">{data.branch?.name || 'All organization branches'} · {data.period.from} to {data.period.to} · Updated {new Date(data.generated_at).toLocaleString()}</p>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{[
        {label: 'New customer registrations', value: data.customers_registered, run: () => navigate('customers')},
        {label: 'Inquiries registered', value: data.inquiries_registered, run: () => navigate('customers', 'inquiries')},
        {label: 'Recorded sales', value: data.sales.count, run: () => navigate('sales')},
        {label: 'Recorded sales value', value: `NPR ${data.sales.total}`, run: () => navigate('sales')},
      ].map(item => <button type="button" key={item.label} onClick={item.run} className="text-left bg-white border rounded p-4 hover:border-blue-400"><div className="text-xs text-slate-500">{item.label}</div><strong className="block text-xl mt-1 break-words">{item.value}</strong></button>)}</div>
      <p className="text-xs text-slate-500">Registrations use their creation date and registration branch. Sales use sale date and selling branch. Links open the working lists; their own filters apply.</p>
      <section className="bg-white border rounded p-4 space-y-3"><h2 className="text-sm font-semibold">Current outcomes for inquiries registered in this period</h2><div className="flex flex-wrap gap-6 text-sm"><span>Won: <strong>{data.conversion.won}</strong></span><span>Lost: <strong>{data.conversion.lost}</strong></span><span>Finalized conversion: <strong>{data.conversion.rate === null ? 'N/A' : `${data.conversion.rate}%`}</strong></span></div><p className="text-xs text-slate-500">Won ÷ (Won + Lost). Open and On Hold inquiries are excluded. This uses current outcomes of the registration cohort, not outcomes as they stood at the end of a past period.</p><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs text-slate-500"><tr><th className="py-2">Inquiry stage</th><th className="py-2 text-right">Count</th></tr></thead><tbody>{data.stages.map(row => <tr key={row.stage} className="border-t"><td className="py-2">{row.stage}</td><td className="py-2 text-right tabular-nums">{row.count}</td></tr>)}</tbody></table></div></section>
      <section className="space-y-3"><div className="flex flex-wrap gap-3 items-center"><h2 className="text-sm font-semibold">Outstanding follow-ups now · all dates</h2><Button size="sm" onClick={() => navigate('customers', 'followups')}>Pending work: {data.follow_ups.pending}</Button><Button size="sm" onClick={() => navigate('customers', 'overdue')}>Overdue work: {data.follow_ups.overdue}</Button></div><p className="text-xs text-slate-500">These counts ignore the selected registration/sales period so older overdue work remains visible. Branch selection still applies. Refresh to update due status.</p><div className="grid lg:grid-cols-2 gap-3">{followUps('Oldest overdue follow-ups', data.follow_ups.oldest_overdue)}{followUps('Upcoming follow-ups', data.follow_ups.upcoming)}</div></section>
      <div className="grid lg:grid-cols-2 gap-3"><section className="bg-white border rounded p-4 space-y-3"><h2 className="text-sm font-semibold">Recent sales in this period</h2>{data.recent_sales.length ? data.recent_sales.map(row => <div key={row.id} className="border-t pt-2 text-sm"><button type="button" className="text-blue-900 hover:underline font-medium" onClick={() => openCustomer(row.customer_id, 'sales')}>{row.customer_name}</button><div>{row.reference} · NPR {row.amount}</div><div className="text-xs text-slate-500">{row.date} · {row.branch_name}</div></div>) : <p className="text-sm text-slate-500">No recorded sales in this period.</p>}</section><section className="bg-white border rounded p-4 space-y-3"><h2 className="text-sm font-semibold">Recent customer activity in this period</h2>{data.recent_activities.length ? data.recent_activities.map(row => <div key={row.id} className="border-t pt-2 text-sm"><button type="button" className="text-blue-900 hover:underline font-medium" onClick={() => openCustomer(row.customer_id, 'activities')}>{row.customer_name}</button><div>{row.type}</div><div className="text-xs text-slate-500">{new Date(row.occurred_at).toLocaleString()} · {row.branch_name}</div></div>) : <p className="text-sm text-slate-500">No recorded customer activity in this period.</p>}</section></div>
    </>}
  </div>;
}
