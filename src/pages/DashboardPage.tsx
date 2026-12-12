import React, {useEffect, useMemo, useState} from 'react';
import {CalendarDays, ChevronLeft, ChevronRight} from 'lucide-react';
import {get} from '../api/workspace';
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
interface ReportSummary {
  customer_registrations: number; inquiries: number; sales_count: number; sales_value: string;
  projects: number; work: number; site_visits: number; activities: number; followups: number;
  overdue_work: number; overdue_followups: number; daily_reports: number; field_reports: number;
  sms?: number; distributions: Record<string, {label: string; count: number}[]>;
}
interface DashboardCalendarEvent {
  id: string; record_type: 'work' | 'follow-up'; record_id: number; title: string;
  work_type: string; start: string; status: string; customer: {id: number; name: string};
  project: {id: number; name: string} | null; employee: string;
}
function dateKey(date: Date) {return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;}
function addDays(date: Date, count: number) {const result = new Date(date.getFullYear(), date.getMonth(), date.getDate()); result.setDate(result.getDate() + count); return result;}
function startOfWeek(date: Date) {const result = new Date(date.getFullYear(), date.getMonth(), date.getDate()); result.setDate(result.getDate() - result.getDay()); return result;}
function monthLabel(date: Date) {return new Intl.DateTimeFormat(undefined, {month: 'long', year: 'numeric'}).format(date);}

function MiniCalendar({month, selectedDate, events, loading, error, onMonthChange, onSelectDate, onSelectEvent, onOpenCalendar}: {
  month: Date; selectedDate: Date; events: DashboardCalendarEvent[]; loading: boolean; error: string;
  onMonthChange: (delta: number) => void; onSelectDate: (date: Date) => void;
  onSelectEvent: (event: DashboardCalendarEvent) => void; onOpenCalendar: () => void;
}) {
  const days = useMemo(() => {
    const first = startOfWeek(new Date(month.getFullYear(), month.getMonth(), 1));
    return Array.from({length: 42}, (_, index) => addDays(first, index));
  }, [month]);
  const selectedKey = dateKey(selectedDate);
  const selectedEvents = events.filter(event => dateKey(new Date(event.start)) === selectedKey);
  return <section aria-label="Dashboard calendar" className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
    <div className="mb-3 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-900"><CalendarDays className="h-4 w-4" /></span>
        <div><h2 className="text-sm font-semibold text-slate-900">Calendar</h2><p className="text-xs text-slate-500">{monthLabel(month)}</p></div>
      </div>
      <div className="flex items-center">
        <button type="button" aria-label="Previous calendar month" onClick={() => onMonthChange(-1)} className="rounded p-2 text-slate-600 hover:bg-slate-100"><ChevronLeft className="h-4 w-4" /></button>
        <button type="button" aria-label="Next calendar month" onClick={() => onMonthChange(1)} className="rounded p-2 text-slate-600 hover:bg-slate-100"><ChevronRight className="h-4 w-4" /></button>
      </div>
    </div>
    <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-medium uppercase tracking-wide text-slate-400">
      {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => <span key={day} className="py-1">{day}</span>)}
    </div>
    <div className="grid grid-cols-7 gap-y-1">
      {days.map(date => {
        const key = dateKey(date);
        const dayEvents = events.filter(event => dateKey(new Date(event.start)) === key);
        const today = key === dateKey(new Date());
        return <button key={key} type="button" aria-label={`Select ${date.toLocaleDateString()}${dayEvents.length ? `, ${dayEvents.length} schedule${dayEvents.length === 1 ? '' : 's'}` : ''}`}
          aria-pressed={key === selectedKey} onClick={() => onSelectDate(date)}
          className={`relative mx-auto flex h-9 w-9 flex-col items-center justify-center rounded-full text-xs transition-colors ${date.getMonth() === month.getMonth() ? 'text-slate-700' : 'text-slate-300'} ${key === selectedKey ? 'bg-blue-900 font-semibold text-white' : today ? 'ring-1 ring-blue-700 font-semibold' : 'hover:bg-slate-100'}`}>
          <span>{date.getDate()}</span>
          {!!dayEvents.length && <span aria-hidden="true" className="absolute bottom-1 flex gap-0.5">
          {dayEvents.slice(0, 3).map(event => <span key={event.id} className={`block h-1 w-1 rounded-full ${event.record_type === 'follow-up' ? 'bg-amber-500' : 'bg-blue-500'} ${key === selectedKey ? '!bg-white' : ''}`} />)}
          </span>}
        </button>;
      })}
    </div>
    <div className="mt-3 border-t border-slate-100 pt-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-slate-700">{selectedDate.toLocaleDateString(undefined, {weekday: 'short', month: 'short', day: 'numeric'})}</h3>
        <button type="button" onClick={onOpenCalendar} className="text-xs font-medium text-blue-800 hover:underline">Open calendar</button>
      </div>
      {error ? <p role="alert" className="text-xs text-red-700">Calendar unavailable: {error}</p>
        : loading ? <p role="status" className="py-2 text-xs text-slate-500">Loading schedules...</p>
          : selectedEvents.length ? <div className="max-h-40 space-y-1 overflow-y-auto">
            {selectedEvents.slice(0, 4).map(event => <button key={event.id} type="button" onClick={() => onSelectEvent(event)}
              className="flex w-full items-start gap-2 rounded-md p-2 text-left hover:bg-slate-50">
              <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${event.record_type === 'follow-up' ? 'bg-amber-500' : 'bg-blue-600'}`} />
              <span className="min-w-0 flex-1">
                <strong className="block truncate text-xs text-slate-800">{event.title}</strong>
                <span className="block truncate text-[11px] text-slate-500">{new Date(event.start).toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'})} · {event.customer.name}{event.project ? ` · ${event.project.name}` : ''}</span>
              </span>
              <span className="shrink-0 text-[10px] text-slate-500">{event.status}</span>
            </button>)}
            {selectedEvents.length > 4 && <p className="px-2 text-[11px] text-slate-500">+{selectedEvents.length - 4} more schedules</p>}
          </div>
          : <p className="py-2 text-xs text-slate-500">Nothing scheduled for this day.</p>}
    </div>
  </section>;
}

export function DashboardPage() {
  const {effectiveBranchId, navigate} = useApp(); const workspace = useWorkspace();
  const [from, setFrom] = useState(() => dateKey(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  const [to, setTo] = useState(() => dateKey(new Date()));
  const [branch, setBranch] = useState('all');
  const [data, setData] = useState<Overview | null>(null); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [revision, setRevision] = useState(0);
  const [reportSummary, setReportSummary] = useState<ReportSummary | null>(null);
  const [calendarMonth, setCalendarMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [calendarDate, setCalendarDate] = useState(() => new Date());
  const [calendarEvents, setCalendarEvents] = useState<DashboardCalendarEvent[]>([]);
  const [calendarLoading, setCalendarLoading] = useState(true);
  const [calendarError, setCalendarError] = useState('');
  useEffect(() => {if (!workspace.loading && workspace.data) setBranch(effectiveBranchId);}, [effectiveBranchId, workspace.loading, workspace.data]);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError(''); setData(null); setReportSummary(null);
    if (workspace.loading) return () => controller.abort();
    if (workspace.error || !workspace.data) {setError(workspace.error || 'Unable to load workspace. Please retry.'); setLoading(false); return () => controller.abort();}
    if (!from || !to) {setError('Choose both overview dates.'); setLoading(false); return () => controller.abort();}
    Promise.all([
      get<Overview>('crm/overview', {from, to, branch}, controller.signal),
      get<{summary: ReportSummary}>('reports/overview', {section: 'overview', from, to, branch}, controller.signal),
    ]).then(([result, report]) => {
      if (!controller.signal.aborted) {
        if (!result.conversion || !Array.isArray(result.stages) || !result.follow_ups || !Array.isArray(result.recent_sales)) throw new Error('The CRM overview is unavailable. Update the backend and retry.');
        if (!report.summary?.distributions || !Array.isArray(report.summary.distributions['Project status']) ||
            !Array.isArray(report.summary.distributions['Work status'])) {
          throw new Error('Operational report totals are unavailable. Update the backend and retry.');
        }
        setData(result);
        setReportSummary(report.summary);
        setLoading(false);
      }
    }).catch(error => {if (!controller.signal.aborted) {setError(message(error)); setLoading(false);}});
    return () => controller.abort();
  }, [from, to, branch, revision, workspace.loading, workspace.error, workspace.data]);
  useEffect(() => {
    const controller = new AbortController();
    setCalendarLoading(true);
    setCalendarError('');
    if (workspace.loading) {
      setCalendarEvents([]);
      return () => controller.abort();
    }
    if (workspace.error || !workspace.data) {
      setCalendarEvents([]);
      setCalendarError(workspace.error || 'Workspace is unavailable.');
      setCalendarLoading(false);
      return () => controller.abort();
    }
    const first = startOfWeek(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1));
    const last = addDays(first, 41);
    get<{events: DashboardCalendarEvent[]}>('calendar', {
      from: dateKey(first), to: dateKey(last), ...(branch !== 'all' ? {branch} : {}),
    }, controller.signal).then(result => {
      if (!controller.signal.aborted) {
        setCalendarEvents(result.events);
        setCalendarLoading(false);
      }
    }).catch(cause => {
      if (!controller.signal.aborted) {
        setCalendarError(message(cause));
        setCalendarLoading(false);
      }
    });
    return () => controller.abort();
  }, [calendarMonth, branch, revision, workspace.loading, workspace.error, workspace.data]);
  function openCustomer(id: number, tab: string) {navigate('customers', tab, String(id));}
  function openCalendarEvent(event: DashboardCalendarEvent) {
    if (event.record_type === 'work') visitUrl(`/work/${event.record_id}`);
    else navigate('customers', 'followups', String(event.customer.id));
  }
  function changeCalendarMonth(delta: number) {
    const next = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + delta, 1);
    setCalendarMonth(next);
    setCalendarDate(next);
  }
  function selectCalendarDate(date: Date) {
    setCalendarDate(date);
    if (date.getMonth() !== calendarMonth.getMonth() || date.getFullYear() !== calendarMonth.getFullYear()) {
      setCalendarMonth(new Date(date.getFullYear(), date.getMonth(), 1));
    }
  }
  function statusCount(distribution: string, status: string) {
    return reportSummary?.distributions[distribution]?.find(row => row.label === status)?.count || 0;
  }
  function followUps(title: string, rows: FollowUp[]) {
    return <section className="bg-white border rounded p-4 space-y-3"><h2 className="text-sm font-semibold">{title}</h2>{rows.length ? rows.map(row => <div key={row.id} className="border-t pt-2 text-sm"><button type="button" className="text-blue-900 hover:underline font-medium" onClick={() => openCustomer(row.customer_id, 'followups')}>{row.customer_name}</button><div>{row.action} · {new Date(row.due_at).toLocaleString()}</div><div className="text-xs text-slate-500">{row.employee} · {row.priority} · {row.branch_name} · Follow-up #{row.id}</div></div>) : <p className="text-sm text-slate-500">No matching pending work.</p>}</section>;
  }
  return <div className="space-y-4"><PageHeader title="Dashboard" actions={<><Button size="sm" onClick={() => navigate('reports', 'overview')}>All reports</Button><Button size="sm" onClick={() => navigate('customers', 'inquiries')}>Open Inquiries</Button><Button size="sm" onClick={() => navigate('sales')}>Open Sales</Button></>} />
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
    {!loading && data && reportSummary && <>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div><h2 className="text-sm font-semibold text-slate-900">Business snapshot</h2><p className="text-xs text-slate-500">{from} to {to} · {branch === 'all' ? 'All accessible branches' : (workspace.data?.branches.find(item => String(item.id) === branch)?.name || 'Selected branch')}</p></div>
            <button type="button" onClick={() => navigate('reports', 'overview')} className="text-xs font-medium text-blue-800 hover:underline">View all reports</button>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 2xl:grid-cols-4">
            {[
              {label: 'New customers', value: data.customers_registered, note: 'Registrations', run: () => navigate('customers')},
              {label: 'New inquiries', value: data.inquiries_registered, note: 'Received', run: () => navigate('customers', 'inquiries')},
              {label: 'Sales', value: `NPR ${data.sales.total}`, note: `${data.sales.count} recorded`, run: () => navigate('sales')},
              {label: 'Projects created', value: reportSummary.projects, note: `${statusCount('Project status', 'Active')} currently active`, run: () => navigate('projects')},
              {label: 'Overdue work', value: reportSummary.overdue_work, note: 'Tasks due in this period', run: () => navigate('work')},
              {label: 'Pending follow-ups', value: data.follow_ups.pending, note: `${data.follow_ups.overdue} overdue · all dates`, run: () => navigate('customers', 'overdue')},
              {label: 'Site visits', value: reportSummary.site_visits, note: 'Visits and meetings', run: () => navigate('reports', 'site-visits')},
              {label: 'Daily reports', value: reportSummary.daily_reports, note: 'Employee reports', run: () => navigate('reports', 'daily')},
              {label: 'Field reports', value: reportSummary.field_reports, note: 'Employee reports', run: () => navigate('reports', 'field')},
              ...(reportSummary.sms !== undefined ? [{label: 'SMS records', value: reportSummary.sms, note: 'Message activity', run: () => navigate('reports', 'sms')}] : []),
            ].map(item => <button key={item.label} type="button" onClick={item.run}
              className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-left transition hover:border-blue-300 hover:bg-blue-50/50">
              <span className="block truncate text-[11px] font-medium text-slate-500">{item.label}</span>
              <strong className="mt-1 block truncate text-lg font-semibold tabular-nums text-slate-900">{item.value}</strong>
              <span className="mt-0.5 block truncate text-[10px] text-slate-500">{item.note}</span>
            </button>)}
          </div>
        </section>
        <MiniCalendar month={calendarMonth} selectedDate={calendarDate} events={calendarEvents}
          loading={calendarLoading} error={calendarError} onMonthChange={changeCalendarMonth}
          onSelectDate={selectCalendarDate} onSelectEvent={openCalendarEvent}
          onOpenCalendar={() => navigate('calendar')} />
      </div>
      <div className="grid lg:grid-cols-2 gap-3">
        <section className="bg-white border rounded p-4 space-y-3"><h2 className="text-sm font-semibold">Current outcomes for inquiries registered in this period</h2><div className="flex flex-wrap gap-6 text-sm"><span>Won: <strong>{data.conversion.won}</strong></span><span>Lost: <strong>{data.conversion.lost}</strong></span><span>Finalized conversion: <strong>{data.conversion.rate === null ? 'N/A' : `${data.conversion.rate}%`}</strong></span></div><p className="text-xs text-slate-500">Won ÷ (Won + Lost). Open and On Hold inquiries are excluded. This uses current outcomes of the registration cohort, not outcomes as they stood at the end of a past period.</p><div className="overflow-x-auto border border-slate-200 rounded-[4px]"><table className="w-full text-left text-[12.5px] border-collapse"><thead className="bg-[#0e6b6e] text-white"><tr className="divide-x divide-[#0a5457]"><th className="px-3 py-2 font-medium">Inquiry stage</th><th className="px-3 py-2 font-medium text-right">Count</th></tr></thead><tbody className="divide-y divide-slate-200">{data.stages.map(row => <tr key={row.stage} className="divide-x divide-slate-200 hover:bg-slate-50/80"><td className="px-3 py-2">{row.stage}</td><td className="px-3 py-2 text-right tabular-nums">{row.count}</td></tr>)}</tbody></table></div></section>
        <div className="space-y-3">
          <section className="bg-white border rounded p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Project status · created in period</h2>
              <Button size="sm" variant="secondary" onClick={() => navigate('projects')}>Open Projects</Button>
            </div>
            <div className="overflow-x-auto border border-slate-200 rounded-[4px]">
              <table className="w-full text-left text-[12.5px] border-collapse">
                <thead className="bg-[#0e6b6e] text-white"><tr className="divide-x divide-[#0a5457]"><th className="px-3 py-2 font-medium">Project status</th><th className="px-3 py-2 font-medium text-right">Count</th></tr></thead>
                <tbody className="divide-y divide-slate-200">
                  {['Planned', 'Active', 'On Hold', 'Completed', 'Cancelled'].map(status => (
                    <tr key={status} className="divide-x divide-slate-200 hover:bg-slate-50/80">
                      <td className="px-3 py-2">{status}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{statusCount('Project status', status)}</td>
                    </tr>
                  ))}
                  <tr className="divide-x divide-slate-200 bg-slate-50 font-semibold">
                    <td className="px-3 py-2">Total projects</td>
                    <td className="px-3 py-2 text-right tabular-nums">{reportSummary.projects}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
          <section className="bg-white border rounded p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Work status · due in period</h2>
              <Button size="sm" variant="secondary" onClick={() => navigate('work')}>Open Visits &amp; Tasks</Button>
            </div>
            <div className="overflow-x-auto border border-slate-200 rounded-[4px]">
              <table className="w-full text-left text-[12.5px] border-collapse">
                <thead className="bg-[#0e6b6e] text-white"><tr className="divide-x divide-[#0a5457]"><th className="px-3 py-2 font-medium">Visit / task status</th><th className="px-3 py-2 font-medium text-right">Count</th></tr></thead>
                <tbody className="divide-y divide-slate-200">
                  {['Assigned', 'In Progress', 'Submitted', 'Approved', 'Returned', 'Cancelled'].map(status => (
                    <tr key={status} className="divide-x divide-slate-200 hover:bg-slate-50/80">
                      <td className="px-3 py-2">{status}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{statusCount('Work status', status)}</td>
                    </tr>
                  ))}
                  <tr className="divide-x divide-slate-200 hover:bg-slate-50/80 text-red-700 font-medium">
                    <td className="px-3 py-2">Overdue</td>
                    <td className="px-3 py-2 text-right tabular-nums">{reportSummary.overdue_work}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
      <section className="space-y-3"><div className="flex flex-wrap gap-3 items-center"><h2 className="text-sm font-semibold">Outstanding follow-ups now · all dates</h2><Button size="sm" onClick={() => navigate('customers', 'followups')}>Pending work: {data.follow_ups.pending}</Button><Button size="sm" onClick={() => navigate('customers', 'overdue')}>Overdue work: {data.follow_ups.overdue}</Button></div><p className="text-xs text-slate-500">These counts ignore the selected registration/sales period so older overdue work remains visible. Branch selection still applies. Refresh to update due status.</p><div className="grid lg:grid-cols-2 gap-3">{followUps('Oldest overdue follow-ups', data.follow_ups.oldest_overdue)}{followUps('Upcoming follow-ups', data.follow_ups.upcoming)}</div></section>
      <div className="grid lg:grid-cols-2 gap-3"><section className="bg-white border rounded p-4 space-y-3"><h2 className="text-sm font-semibold">Recent sales in this period</h2>{data.recent_sales.length ? data.recent_sales.map(row => <div key={row.id} className="border-t pt-2 text-sm"><button type="button" className="text-blue-900 hover:underline font-medium" onClick={() => openCustomer(row.customer_id, 'sales')}>{row.customer_name}</button><div>{row.reference} · NPR {row.amount}</div><div className="text-xs text-slate-500">{row.date} · {row.branch_name}</div></div>) : <p className="text-sm text-slate-500">No recorded sales in this period.</p>}</section><section className="bg-white border rounded p-4 space-y-3"><h2 className="text-sm font-semibold">Recent customer activity in this period</h2>{data.recent_activities.length ? data.recent_activities.map(row => <div key={row.id} className="border-t pt-2 text-sm"><button type="button" className="text-blue-900 hover:underline font-medium" onClick={() => openCustomer(row.customer_id, 'activities')}>{row.customer_name}</button><div>{row.type}</div><div className="text-xs text-slate-500">{new Date(row.occurred_at).toLocaleString()} · {row.branch_name}</div></div>) : <p className="text-sm text-slate-500">No recorded customer activity in this period.</p>}</section></div>
    </>}
  </div>;
}
