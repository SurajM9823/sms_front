import React, {useEffect, useState} from 'react';
import {Directory, get} from '../api/workspace';
import {useApp} from '../context/AppContext';
import {useWorkspace} from '../context/WorkspaceContext';
import {PageHeader} from '../components/ui/PageHeader';
import {Button} from '../components/ui/Button';
import {Notice, message, FilterCard, filterControlClass} from '../components/WorkspaceUI';
import {visitUrl} from '../navigation';

interface FollowUp {id: number; inquiry_id: number; customer_id: number; customer_name: string; branch_name: string; action: string; due_at: string; priority: string; employee: string}
interface Overview {
  period: {from: string; to: string}; branch: {id: number; name: string} | null; generated_at: string;
  customers_registered: number; inquiries_registered: number;
  stages: {stage: string; count: number}[]; conversion: {won: number; lost: number; eligible: number; rate: string | null};
  sales: {count: number; total: string}; follow_ups: {pending: number; overdue: number; upcoming: FollowUp[]; oldest_overdue: FollowUp[]};
  recent_sales: {id: number; customer_id: number; customer_name: string; inquiry_id: number | null; reference: string; amount: string; date: string; branch_name: string}[];
  recent_activities: {id: number; customer_id: number; customer_name: string; type: string; occurred_at: string; branch_name: string}[];
}
interface DashboardCalendarEvent {
  id: string; record_type: 'work' | 'follow-up'; record_id: number; title: string;
  work_type: string; start: string; status: string; customer: {id: number; name: string};
  project: {id: number; name: string} | null; employee: string;
}
function dateKey(date: Date) {return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;}
function addDays(date: Date, count: number) {const result = new Date(date.getFullYear(), date.getMonth(), date.getDate()); result.setDate(result.getDate() + count); return result;}

export function DashboardPage() {
  const {effectiveBranchId, navigate} = useApp(); const workspace = useWorkspace();
  const [from, setFrom] = useState(() => dateKey(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  const [to, setTo] = useState(() => dateKey(new Date()));
  const [branch, setBranch] = useState('all');
  const [data, setData] = useState<Overview | null>(null); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [revision, setRevision] = useState(0);
  const [projects, setProjects] = useState<{id: number; status: string}[]>([]);
  const [workItems, setWorkItems] = useState<{id: number; status: string; overdue: boolean}[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<DashboardCalendarEvent[]>([]);
  const [calendarError, setCalendarError] = useState('');
  useEffect(() => {if (!workspace.loading && workspace.data) setBranch(effectiveBranchId);}, [effectiveBranchId, workspace.loading, workspace.data]);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError(''); setData(null);
    if (workspace.loading) return () => controller.abort();
    if (workspace.error || !workspace.data) {setError(workspace.error || 'Unable to load workspace. Please retry.'); setLoading(false); return () => controller.abort();}
    if (!from || !to) {setError('Choose both overview dates.'); setLoading(false); return () => controller.abort();}
    const branchParam: Record<string,string> = branch !== 'all' ? {branch} : {};
    const agendaFrom = dateKey(new Date());
    const agendaTo = dateKey(addDays(new Date(), 13));
    setCalendarError('');
    get<{events: DashboardCalendarEvent[]}>('calendar', {from: agendaFrom, to: agendaTo, ...branchParam}, controller.signal)
      .then(result => {if (!controller.signal.aborted) setCalendarEvents(result.events);})
      .catch(cause => {if (!controller.signal.aborted) setCalendarError(message(cause));});
    Promise.all([
      get<Overview>('crm/overview', {from, to, branch}, controller.signal),
      get<Directory<{id: number; status: string}>>('projects', {...branchParam, page_size: 100}, controller.signal).catch(() => null),
      get<Directory<{id: number; status: string; overdue: boolean}>>('work', {...branchParam, page_size: 100}, controller.signal).catch(() => null),
    ]).then(([result, projectDir, workDir]) => {
      if (!controller.signal.aborted) {
        if (!result.conversion || !Array.isArray(result.stages) || !result.follow_ups || !Array.isArray(result.recent_sales)) throw new Error('The CRM overview is unavailable. Update the backend and retry.');
        setData(result);
        setProjects(Array.isArray(projectDir?.results) ? projectDir.results : []);
        setWorkItems(Array.isArray(workDir?.results) ? workDir.results : []);
        setLoading(false);
      }
    }).catch(error => {if (!controller.signal.aborted) {setError(message(error)); setLoading(false);}});
    return () => controller.abort();
  }, [from, to, branch, revision, workspace.loading, workspace.error, workspace.data]);
  function openCustomer(id: number, tab: string) {navigate('customers', tab, String(id));}
  function openCalendarEvent(event: DashboardCalendarEvent) {
    if (event.record_type === 'work') visitUrl(`/work/${event.record_id}`);
    else navigate('customers', 'followups', String(event.customer.id));
  }
  function followUps(title: string, rows: FollowUp[]) {
    return <section className="bg-white border rounded p-4 space-y-3"><h2 className="text-sm font-semibold">{title}</h2>{rows.length ? rows.map(row => <div key={row.id} className="border-t pt-2 text-sm"><button type="button" className="text-blue-900 hover:underline font-medium" onClick={() => openCustomer(row.customer_id, 'followups')}>{row.customer_name}</button><div>{row.action} · {new Date(row.due_at).toLocaleString()}</div><div className="text-xs text-slate-500">{row.employee} · {row.priority} · {row.branch_name} · Follow-up #{row.id}</div></div>) : <p className="text-sm text-slate-500">No matching pending work.</p>}</section>;
  }
  return <div className="space-y-4"><PageHeader title="Dashboard" actions={<><Button size="sm" onClick={() => navigate('customers', 'inquiries')}>Open Inquiries</Button><Button size="sm" onClick={() => navigate('sales')}>Open Sales</Button></>} />
    <FilterCard>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">Overview from:</span>
        <input aria-label="Overview from" type="date" className={filterControlClass} value={from} onChange={event => setFrom(event.target.value)} />
      </label>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">Overview to:</span>
        <input aria-label="Overview to" type="date" className={filterControlClass} value={to} onChange={event => setTo(event.target.value)} />
      </label>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">CRM branch:</span>
        <select aria-label="CRM branch" className={filterControlClass} value={branch} onChange={event => setBranch(event.target.value)}>
          <option value="all">All crm branch</option>
          {(workspace.data?.customer_branches || workspace.data?.branches || []).map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
        </select>
      </label>
      <div className="inline-flex items-center gap-2 ml-auto">
        <Button size="sm" variant="secondary" onClick={() => setRevision(value => value+1)}>Refresh overview</Button>
      </div>
    </FilterCard>
    <Notice error={error} />{error && <Button size="sm" onClick={() => setRevision(value => value+1)}>Retry overview</Button>}
    {loading && <p role="status" className="p-5 text-sm text-slate-500">Loading CRM overview...</p>}
    {!loading && data && <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{[
        {label: 'New customer registrations', value: data.customers_registered, run: () => navigate('customers')},
        {label: 'Inquiries registered', value: data.inquiries_registered, run: () => navigate('customers', 'inquiries')},
        {label: 'Recorded sales', value: data.sales.count, run: () => navigate('sales')},
        {label: 'Recorded sales value', value: `NPR ${data.sales.total}`, run: () => navigate('sales')},
      ].map(item => <button type="button" key={item.label} onClick={item.run} className="text-left bg-white border rounded p-4 hover:border-blue-400"><div className="text-xs text-slate-500">{item.label}</div><strong className="block text-xl mt-1 break-words">{item.value}</strong></button>)}</div>
      <div className="grid lg:grid-cols-2 gap-3">
        <section className="bg-white border rounded p-4 space-y-3"><h2 className="text-sm font-semibold">Current outcomes for inquiries registered in this period</h2><div className="flex flex-wrap gap-6 text-sm"><span>Won: <strong>{data.conversion.won}</strong></span><span>Lost: <strong>{data.conversion.lost}</strong></span><span>Finalized conversion: <strong>{data.conversion.rate === null ? 'N/A' : `${data.conversion.rate}%`}</strong></span></div><p className="text-xs text-slate-500">Won ÷ (Won + Lost). Open and On Hold inquiries are excluded. This uses current outcomes of the registration cohort, not outcomes as they stood at the end of a past period.</p><div className="overflow-x-auto border border-slate-200 rounded-[4px]"><table className="w-full text-left text-[12.5px] border-collapse"><thead className="bg-[#0e6b6e] text-white"><tr className="divide-x divide-[#0a5457]"><th className="px-3 py-2 font-medium">Inquiry stage</th><th className="px-3 py-2 font-medium text-right">Count</th></tr></thead><tbody className="divide-y divide-slate-200">{data.stages.map(row => <tr key={row.stage} className="divide-x divide-slate-200 hover:bg-slate-50/80"><td className="px-3 py-2">{row.stage}</td><td className="px-3 py-2 text-right tabular-nums">{row.count}</td></tr>)}</tbody></table></div></section>
        <div className="space-y-3">
          <section className="bg-white border rounded p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Project status</h2>
              <Button size="sm" variant="secondary" onClick={() => navigate('projects')}>Open Projects</Button>
            </div>
            <div className="overflow-x-auto border border-slate-200 rounded-[4px]">
              <table className="w-full text-left text-[12.5px] border-collapse">
                <thead className="bg-[#0e6b6e] text-white"><tr className="divide-x divide-[#0a5457]"><th className="px-3 py-2 font-medium">Project status</th><th className="px-3 py-2 font-medium text-right">Count</th></tr></thead>
                <tbody className="divide-y divide-slate-200">
                  {['Planned', 'Active', 'On Hold', 'Completed', 'Cancelled'].map(status => (
                    <tr key={status} className="divide-x divide-slate-200 hover:bg-slate-50/80">
                      <td className="px-3 py-2">{status}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{projects.filter(p => p.status === status).length}</td>
                    </tr>
                  ))}
                  <tr className="divide-x divide-slate-200 bg-slate-50 font-semibold">
                    <td className="px-3 py-2">Total projects</td>
                    <td className="px-3 py-2 text-right tabular-nums">{projects.length}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
          <section className="bg-white border rounded p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Field &amp; site visit status</h2>
              <Button size="sm" variant="secondary" onClick={() => navigate('work')}>Open Visits &amp; Tasks</Button>
            </div>
            <div className="overflow-x-auto border border-slate-200 rounded-[4px]">
              <table className="w-full text-left text-[12.5px] border-collapse">
                <thead className="bg-[#0e6b6e] text-white"><tr className="divide-x divide-[#0a5457]"><th className="px-3 py-2 font-medium">Visit / task status</th><th className="px-3 py-2 font-medium text-right">Count</th></tr></thead>
                <tbody className="divide-y divide-slate-200">
                  {['Assigned', 'In Progress', 'Submitted', 'Approved', 'Returned', 'Cancelled'].map(status => (
                    <tr key={status} className="divide-x divide-slate-200 hover:bg-slate-50/80">
                      <td className="px-3 py-2">{status}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{workItems.filter(w => w.status === status).length}</td>
                    </tr>
                  ))}
                  <tr className="divide-x divide-slate-200 hover:bg-slate-50/80 text-red-700 font-medium">
                    <td className="px-3 py-2">Overdue</td>
                    <td className="px-3 py-2 text-right tabular-nums">{workItems.filter(w => w.overdue).length}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
      <section className="space-y-3"><div className="flex flex-wrap gap-3 items-center"><h2 className="text-sm font-semibold">Outstanding follow-ups now · all dates</h2><Button size="sm" onClick={() => navigate('customers', 'followups')}>Pending work: {data.follow_ups.pending}</Button><Button size="sm" onClick={() => navigate('customers', 'overdue')}>Overdue work: {data.follow_ups.overdue}</Button></div><p className="text-xs text-slate-500">These counts ignore the selected registration/sales period so older overdue work remains visible. Branch selection still applies. Refresh to update due status.</p><div className="grid lg:grid-cols-2 gap-3">{followUps('Oldest overdue follow-ups', data.follow_ups.oldest_overdue)}{followUps('Upcoming follow-ups', data.follow_ups.upcoming)}</div></section>
      <section className="rounded border bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div><h2 className="text-sm font-semibold">Upcoming schedule</h2><p className="text-xs text-slate-500">Visits, project work and follow-ups for the next 14 days.</p></div>
          <Button size="sm" variant="secondary" onClick={() => navigate('calendar')}>Open calendar</Button>
        </div>
        {calendarError ? <Notice error={`Could not load upcoming schedules: ${calendarError}`} /> : null}
        {!calendarError && calendarEvents.filter(event => new Date(event.start) >= new Date() && event.status !== 'Cancelled' && event.status !== 'Completed' && event.status !== 'Approved').slice(0, 6).map(event =>
          <button key={event.id} type="button" onClick={() => openCalendarEvent(event)} className="flex w-full flex-wrap items-center justify-between gap-2 border-t border-slate-200 py-2 text-left hover:bg-slate-50">
            <span className="min-w-0"><strong className="block truncate text-sm text-blue-900">{event.title} · {event.customer.name}</strong><span className="text-xs text-slate-500">{event.work_type}{event.project ? ` · ${event.project.name}` : ''} · {event.employee}</span></span>
            <span className="text-right text-xs text-slate-600">{new Date(event.start).toLocaleString(undefined, {weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'})}</span>
          </button>)}
        {!calendarError && !calendarEvents.some(event => new Date(event.start) >= new Date() && event.status !== 'Cancelled' && event.status !== 'Completed' && event.status !== 'Approved') && <p className="border-t border-slate-200 py-4 text-sm text-slate-500">No upcoming schedules. Create a visit, project task or follow-up from the calendar.</p>}
      </section>
      <div className="grid lg:grid-cols-2 gap-3"><section className="bg-white border rounded p-4 space-y-3"><h2 className="text-sm font-semibold">Recent sales in this period</h2>{data.recent_sales.length ? data.recent_sales.map(row => <div key={row.id} className="border-t pt-2 text-sm"><button type="button" className="text-blue-900 hover:underline font-medium" onClick={() => openCustomer(row.customer_id, 'sales')}>{row.customer_name}</button><div>{row.reference} · NPR {row.amount}</div><div className="text-xs text-slate-500">{row.date} · {row.branch_name}</div></div>) : <p className="text-sm text-slate-500">No recorded sales in this period.</p>}</section><section className="bg-white border rounded p-4 space-y-3"><h2 className="text-sm font-semibold">Recent customer activity in this period</h2>{data.recent_activities.length ? data.recent_activities.map(row => <div key={row.id} className="border-t pt-2 text-sm"><button type="button" className="text-blue-900 hover:underline font-medium" onClick={() => openCustomer(row.customer_id, 'activities')}>{row.customer_name}</button><div>{row.type}</div><div className="text-xs text-slate-500">{new Date(row.occurred_at).toLocaleString()} · {row.branch_name}</div></div>) : <p className="text-sm text-slate-500">No recorded customer activity in this period.</p>}</section></div>
    </>}
  </div>;
}
