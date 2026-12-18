import {MapLink} from '../components/MapLink';
import {RecordedReportWork,ReportSourceTable} from '../components/RecordedReportWork';
import React, {useEffect,useState} from 'react';
import {useAuth} from '../context/AuthContext';
import {useWorkspace} from '../context/WorkspaceContext';
import {ReportRecord, get, mutate} from '../api/workspace';
import {Button} from '../components/ui/Button';
import {Modal} from '../components/ui/Modal';
import {useDirectory, Notice, message, ExportActions, LiveTable, ServerPagination, TextField, SelectField, FilterCard, filterControlClass} from '../components/WorkspaceUI';

export function EmployeeReports({kind}: {kind: 'daily' | 'field'}) {
  const {user} = useAuth(); const {data} = useWorkspace();
  const manager = data?.permissions.manage_employees === true;
  const today = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kathmandu'}).format(new Date());
  const requested=new URLSearchParams(window.location.search);
  const [filters, setFilters] = useState({search: '', branch: user?.branch ? String(user.branch.id) : 'all', employee: 'all', source_mode:'', from: requested.get('date')||today, to: requested.get('date')||today});
  const [missing, setMissing] = useState(false); const [missingDate, setMissingDate] = useState(today);
  const [page, setPage] = useState(1); const [size, setSize] = useState(15);
  const path = missing ? 'reports/missing' : `reports/${kind}`;
  const query = missing ? {date: missingDate, branch: filters.branch, employee: filters.employee} : filters;
  const directory = useDirectory<ReportRecord>(path, {...query, page, page_size: size});
  const employeeOptions = (data?.employees || []).filter(employee => (manager||employee.user_id===user?.id)&&(filters.branch === 'all' || String(employee.branch_id) === filters.branch));
  const writableOptions = (data?.employees || []).filter(employee => (manager || employee.user_id === user?.id) && employee.status === 'Active');
  const fields = kind === 'daily' ? ['work_completed', 'work_pending', 'remarks'] : ['customer_or_org', 'location', 'purpose', 'work_details', 'outcome', 'next_follow_up'];
  const [draft, setDraft] = useState<Record<string, string>>({}); const [open, setOpen] = useState(false); const [editing, setEditing] = useState<ReportRecord | null>(null); const [viewing, setViewing] = useState<ReportRecord | null>(null);
  const [sourceMode,setSourceMode]=useState('auto'),[sourceKeys,setSourceKeys]=useState<string[]>([]),[sourceBusy,setSourceBusy]=useState(false),[reason,setReason]=useState('');
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  useEffect(()=>{const id=new URLSearchParams(window.location.search).get('report');if(!id)return;const controller=new AbortController();get<ReportRecord>(`reports/${kind}/${id}`,{},controller.signal).then(setViewing).catch(e=>{if(!controller.signal.aborted)setError(message(e))});return()=>controller.abort()},[kind]);
  function filter(key: string, value: string) {setFilters(previous => ({...previous, [key]: value, ...(key === 'branch' ? {employee: 'all'} : {})})); setPage(1);}
  function add() {setSourceMode('auto');setSourceKeys([]);setReason('');setDraft({employee: '', date: today, ...Object.fromEntries(fields.map(key => [key, '']))}); setEditing(null); setError(''); setOpen(true);}
  function edit(row: ReportRecord) {setSourceMode(row.source_mode&&row.source_mode!=='manual'?'selected':'manual');setSourceKeys((row.linked_sources||[]).map(source=>source.key));setReason('');setDraft({employee: String(row.employee_id), date: row.date, ...Object.fromEntries(fields.map(key => [key, String(row[key as keyof ReportRecord] || '')]))}); setEditing(row); setError(''); setOpen(true);}
  function canEdit(row: ReportRecord) {return manager || data?.employees.some(employee => employee.id === row.employee_id && employee.user_id === user?.id);}
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (busy||sourceBusy) return; setBusy(true); setError('');
    try {await mutate(`reports/${kind}${editing ? `/${editing.id}` : ''}`, {...draft,source_mode:sourceMode,source_keys:sourceKeys,...(editing?{revision:editing.revision||0,reason}:{})}, editing ? 'PATCH' : 'POST'); setOpen(false); directory.reload();}
    catch (e) {setError(message(e));} finally {setBusy(false);}
  }
  async function remove(row: ReportRecord) {
    if (!window.confirm('Delete this submitted report?') || busy) return; setBusy(true); setError('');
    try {await mutate(`reports/${kind}/${row.id}`, {}, 'DELETE'); directory.reload();}
    catch (e) {setError(message(e));} finally {setBusy(false);}
  }
  return <section className="space-y-4">
    <div className="flex flex-wrap gap-2 justify-between"><ExportActions path={path} query={query} disabled={directory.loading} />{writableOptions.length > 0 && <Button size="sm" onClick={add}>Add {kind} report</Button>}</div>
    <FilterCard summary={<span><strong className="font-semibold text-[#0F172A]">Total Reports:</strong> {directory.data.count}</span>}>
      {data?.permissions.view_all_branches ? (
        <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
          <span className="whitespace-nowrap font-medium text-slate-600">Report branches:</span>
          <select aria-label="Report branches" className={filterControlClass} value={filters.branch} onChange={value => filter('branch', value.target.value)}>
            <option value="all">All report branches</option>
            {data.branches.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
          </select>
        </label>
      ) : <div className="inline-flex items-center gap-1.5 text-[12.5px] text-slate-600"><span className="font-medium">Branch:</span><span>{user?.branch?.name}</span></div>}
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">Report employees:</span>
        <select aria-label="Report employees" className={filterControlClass} value={filters.employee} onChange={event => filter('employee', event.target.value)}>
          <option value="all">All report employees</option>
          {employeeOptions.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
        </select>
      </label>
      {kind === 'daily' && (
        <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
          <span className="whitespace-nowrap font-medium text-slate-600">Report status:</span>
          <select aria-label="Report status" value={missing ? 'missing' : 'submitted'} onChange={event => {setMissing(event.target.value === 'missing'); setPage(1);}} className={filterControlClass}>
            <option value="submitted">Submitted</option>
            <option value="missing">Missing required report</option>
          </select>
        </label>
      )}
      {missing ? (
        <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
          <span className="whitespace-nowrap font-medium text-slate-600">Missing report date:</span>
          <input aria-label="Missing report date" type="date" className={filterControlClass} value={missingDate} onChange={event => {setMissingDate(event.target.value); setPage(1);}} />
        </label>
      ) : (
        <>
          <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
            <span className="whitespace-nowrap font-medium text-slate-600">Search reports:</span>
            <input aria-label="Search reports" className={filterControlClass} value={filters.search} onChange={event => filter('search', event.target.value)} />
          </label>
          <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
            <span className="whitespace-nowrap font-medium text-slate-600">Report from:</span>
            <input aria-label="Report from" type="date" className={filterControlClass} value={filters.from} onChange={event => filter('from', event.target.value)} />
          </label>
          <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
            <span className="whitespace-nowrap font-medium text-slate-600">Report to:</span>
            <input aria-label="Report to" type="date" className={filterControlClass} value={filters.to} onChange={event => filter('to', event.target.value)} />
          </label>
        </>
      )}
      <div className="inline-flex items-center gap-2 ml-auto">
        <Button variant="secondary" size="sm" onClick={() => {setFilters({search: '', branch: user?.branch ? String(user.branch.id) : 'all', employee: 'all', source_mode:'', from: today, to: today}); setMissingDate(today); setPage(1);}} className="!bg-slate-600 !text-white !border-slate-600 hover:!bg-slate-700">Clear filters</Button>
        <Button size="sm" variant="secondary" onClick={directory.reload}>Refresh</Button>
      </div>
    </FilterCard>
    {!missing&&<label className="inline-flex items-center gap-2 text-xs">Report source<select aria-label="Report source" className={filterControlClass} value={filters.source_mode} onChange={e=>filter('source_mode',e.target.value)}><option value="">All sources</option><option value="auto">Automatic</option><option value="selected">Selected records</option><option value="manual">Manual</option></select></label>}
    {missing && <p className="text-xs text-slate-500">Active employees marked as requiring a daily report, joined by the selected date, without a submission. Configured weekly offs and active holidays are excluded.</p>}
    <Notice error={!open ? error : ''} />
    <LiveTable rows={directory.data.results} loading={directory.loading} error={directory.error} columns={[
      {label: 'Employee', cell: row => row.employee_name}, {label: 'Branch', cell: row => row.branch_name}, {label: 'Date', cell: row => row.date},
      ...(!missing ? [{label: kind === 'daily' ? 'Completed work' : 'Customer / organization', cell: (row: ReportRecord) => kind === 'daily' ? row.work_completed : row.customer_or_org}, {label:'Entry mode',cell:(row:ReportRecord)=>row.source_mode==='auto'?'Automatic':row.source_mode==='selected'?'Selected records':'Manual'}, {label:'Linked records',cell:(row:ReportRecord)=>(row.linked_sources||[]).length}, {label: 'Actions', cell: (row: ReportRecord) => <div className="flex gap-1"><Button variant="ghost" size="sm" onClick={() => {setViewing(row);void get<ReportRecord>(`reports/${kind}/${row.id}`).then(result=>setViewing(current=>current?.id===row.id?result:current)).catch(e=>setError(message(e)))}}>View</Button>{canEdit(row) && <><Button variant="ghost" size="sm" onClick={() => edit(row)}>Edit</Button><Button variant="ghost" size="sm" disabled={busy} onClick={() => void remove(row)}>Delete</Button></>}</div>}] : []),
    ]} />
    <ServerPagination data={directory.data} setPage={setPage} setSize={value => {setSize(value); setPage(1);}} />
    <Modal open={open} onClose={() => !busy && setOpen(false)} title={`${editing ? 'Edit' : 'Add'} ${kind} report`} maxWidthClass="max-w-3xl"><form className="space-y-4" onSubmit={save}><Notice error={error} /><div className="grid grid-cols-1 sm:grid-cols-2 gap-4"><SelectField label="Employee" value={draft.employee || ''} onChange={value => {setDraft({...draft, employee: value});setSourceKeys([]);setSourceMode(current=>current==='manual'?'manual':'auto')}} options={editing?[{id:editing.employee_id!,name:editing.employee_name}]:writableOptions} all={false} /><TextField label="Date" type="date" required value={draft.date || ''} onChange={value => {setDraft({...draft, date: value});setSourceKeys([]);setSourceMode(current=>current==='manual'?'manual':'auto')}} />{fields.map(key => key === 'location' ? <TextField key={key} label="location" value={draft[key]||''} required={sourceMode==='manual'} onChange={location=>setDraft({...draft,location})}/> : key === 'next_follow_up' ? <TextField key={key} label="Next follow up" type="date" value={draft[key] || ''} onChange={value => setDraft({...draft, [key]: value})} /> : <label key={key} className="text-xs">{key.replaceAll('_', ' ')}<textarea aria-label={key.replaceAll('_', ' ')} className="block border rounded p-2 w-full" required={sourceMode==='manual'&&['work_completed', 'customer_or_org', 'location', 'purpose', 'work_details'].includes(key)} value={draft[key] || ''} onChange={event => setDraft({...draft, [key]: event.target.value})} /></label>)}</div><RecordedReportWork kind={kind} employee={draft.employee||''} date={draft.date||''} mode={sourceMode} keys={sourceKeys} reportId={editing?.id} onMode={setSourceMode} onKeys={setSourceKeys} onSummary={summary=>setDraft(previous=>({...previous,...summary}))} onBusy={setSourceBusy}/>{editing&&(sourceMode!=='manual'||editing.source_mode&&editing.source_mode!=='manual')&&<TextField label="Change reason" value={reason} onChange={setReason} required/>}<Button type="submit" disabled={busy||sourceBusy}>{busy ? 'Saving...' : 'Save report'}</Button></form></Modal>
    <Modal open={!!viewing} onClose={() => setViewing(null)} title={`${kind} report`} maxWidthClass="max-w-6xl">{viewing && <div className="space-y-4"><dl className="record-facts grid sm:grid-cols-2 gap-4">{['employee_name','branch_name','date',...fields].map(key => <div key={key}><dt>{key.replaceAll('_',' ')}</dt><dd className="whitespace-pre-wrap">{key==='location'?<MapLink value={String(viewing[key as keyof ReportRecord]||'')}/>:String(viewing[key as keyof ReportRecord]||'?')}</dd></div>)}</dl>{!!viewing.linked_sources?.length&&<ReportSourceTable sources={viewing.linked_sources}/>} {!!viewing.history?.length&&<details><summary className="text-sm font-medium">Report history</summary>{viewing.history.map(entry=><details key={entry.id} className="mt-3 border-t pt-2"><summary className="text-xs">{new Date(entry.created_at).toLocaleString()} ? {entry.actor}{entry.reason&&` ? ${entry.reason}`}</summary><div className="text-xs whitespace-pre-wrap py-2">{fields.map(key=><p key={key}>{key.replaceAll('_',' ')}: {key==='location'?<MapLink value={String(entry.data[key as keyof ReportRecord]||'')}/>:String(entry.data[key as keyof ReportRecord]||'?')}</p>)}</div>{!!entry.data.linked_sources?.length&&<ReportSourceTable sources={entry.data.linked_sources}/>}</details>)}</details>}</div>}</Modal>
  </section>;
}
