import React, {useEffect, useMemo, useRef, useState} from 'react';
import {ChevronLeft, ChevronRight, Clock3, MapPin, Plus, Search, X} from 'lucide-react';
import {Directory, get, mutate, Option} from '../api/workspace';
import {useApp} from '../context/AppContext';
import {useAuth} from '../context/AuthContext';
import {useWorkspace} from '../context/WorkspaceContext';
import {Button} from '../components/ui/Button';
import {Drawer} from '../components/ui/Drawer';
import {PageHeader} from '../components/ui/PageHeader';
import {inputBaseClass, textareaBaseClass} from '../components/ui/FormControls';
import {Notice, message, TextField} from '../components/WorkspaceUI';
import {SiteLocationPicker} from '../components/SiteLocationPicker';
import {visitUrl} from '../navigation';

type CalendarView = 'month' | 'week' | 'day' | 'agenda';
type EventType = 'work' | 'follow-up';
interface CalendarEvent {
  id: string; record_type: EventType; record_id: number; title: string; work_type: string;
  start: string; status: string; priority: string; version: number;
  customer: {id: number; name: string; mobile: string};
  branch: {id: number; name: string}; project: {id: number; name: string} | null;
  inquiry_id: number | null; employee: string; location: string; notes: string;
  can_reschedule: boolean; can_cancel: boolean;
}
interface CustomerOption {id: number; name: string; mobile: string; branch: Option; address: string; delivery_address: string}
interface EmployeeOption {id: number; name: string; branch_id: number; user_id: number; status: string}
interface ProjectOption {
  id: number; name: string; customer: {id: number; name: string; mobile: string};
  branch: Option; assigned_employee: {id: number; name: string} | null;
  inquiry_id: number | null; inquiry: {id: number; status: string} | null; site_address: string; status: string;
}
interface InquiryOption {
  id: number; requirements: string; status: string; branch: Option;
  customer_id: number; customer_name: string; customer_mobile: string;
  customer_site_address: string; assigned_employee: {id: number; name: string} | null;
  projects: {id: number; name: string; status: string}[];
}
interface ScheduleDraft {
  type: EventType; title: string; work_type: string; action: string; priority: string;
  customer: CustomerOption | null; branch: string; inquiry: InquiryOption | null;
  project: ProjectOption | null; employee: EmployeeOption | null;
  due_at: string; location: string; latitude: string; longitude: string; notes: string;
}

const workTypes = ['Site visit', 'Measurement', 'Meeting', 'Quotation', 'Project issue', 'Other'];
const followUpActions = ['Call', 'Showroom meeting', 'Site visit', 'Send quotation', 'Measurement', 'Other'];
const priorities = ['High', 'Medium', 'Low'];
const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function startOfWeek(date: Date) {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  result.setDate(result.getDate() - result.getDay());
  return result;
}
function addDays(date: Date, count: number) {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  result.setDate(result.getDate() + count);
  return result;
}
function localInput(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}
function eventDate(event: CalendarEvent) {
  return dateKey(new Date(event.start));
}
function monthLabel(date: Date) {
  return new Intl.DateTimeFormat(undefined, {month: 'long', year: 'numeric'}).format(date);
}
function eventTime(event: CalendarEvent) {
  return new Intl.DateTimeFormat(undefined, {hour: 'numeric', minute: '2-digit'}).format(new Date(event.start));
}
function eventColor(event: CalendarEvent) {
  if (event.status === 'Cancelled') return 'border-slate-300 bg-slate-100 text-slate-500 line-through';
  if (event.status === 'Completed' || event.status === 'Approved') return 'border-emerald-300 bg-emerald-50 text-emerald-800';
  return event.record_type === 'follow-up'
    ? 'border-amber-300 bg-amber-50 text-amber-900'
    : 'border-blue-300 bg-blue-50 text-blue-900';
}

function SearchSelect<T extends {id: number}>({label, value, onChange, load, display, detail, placeholder, disabled = false}: {
  label: string; value: T | null; onChange: (value: T | null) => void;
  load: (query: string, signal: AbortSignal) => Promise<T[]>;
  display: (value: T) => string; detail?: (value: T) => string;
  placeholder: string; disabled?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState(value ? display(value) : '');
  const [options, setOptions] = useState<T[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const loadRef = useRef(load);
  const listboxId = `calendar-${label.toLocaleLowerCase().replace(/[^a-z0-9]+/g, '-')}-options`;
  loadRef.current = load;

  useEffect(() => {
    if (value) setQuery(display(value));
    else if (!open) setQuery('');
  }, [value, open, display]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError('');
      loadRef.current(query.trim(), controller.signal).then(result => {
        if (!controller.signal.aborted) setOptions(result);
      }).catch(cause => {
        if (!controller.signal.aborted) {
          setOptions([]);
          setError(message(cause));
        }
      }).finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  return <div ref={root} className="relative">
    <label className="block text-xs font-medium text-slate-700">{label}
      <div className="relative mt-1">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <input role="combobox" aria-label={label} aria-expanded={open} aria-controls={listboxId}
          autoComplete="off" disabled={disabled} value={query} placeholder={placeholder}
          className={`${inputBaseClass} !mt-0 !pl-8 ${value ? '!pr-8' : ''}`}
          onFocus={() => setOpen(true)}
          onChange={event => {
            const text = event.target.value;
            setQuery(text);
            setOpen(true);
            setError('');
            if (value && text !== display(value)) onChange(null);
          }}
          onKeyDown={event => {
            if (event.key === 'Escape') setOpen(false);
          }} />
        {value && <button type="button" aria-label={`Clear ${label}`} disabled={disabled}
          onClick={() => {setQuery('');onChange(null);setOpen(false);}}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"><X className="h-3.5 w-3.5" /></button>}
      </div>
    </label>
    {open && <div id={listboxId} role="listbox" aria-label={`${label} results`}
      className="absolute z-40 mt-1 max-h-60 w-full overflow-y-auto rounded-md border border-slate-200 bg-white py-1 shadow-lg">
      {loading && <p role="status" className="px-3 py-2 text-xs text-slate-500">Searching...</p>}
      {error && <p role="alert" className="px-3 py-2 text-xs text-red-700">{error}</p>}
      {!loading && !error && options.map(option => <button key={option.id} type="button" role="option"
        aria-selected={value?.id === option.id} onClick={() => {onChange(option);setQuery(display(option));setOpen(false);}}
        className="block w-full px-3 py-2 text-left hover:bg-slate-50">
        <span className="block truncate text-sm font-medium text-slate-800">{display(option)}</span>
        {detail?.(option) && <span className="block truncate text-xs text-slate-500">{detail(option)}</span>}
      </button>)}
      {!loading && !error && !options.length && <p className="px-3 py-2 text-xs text-slate-500">No matching records.</p>}
    </div>}
  </div>;
}

function ScheduleForm({initial, branches, employees, onClose, onSaved}: {
  initial: ScheduleDraft; branches: Option[]; employees: EmployeeOption[];
  onClose: () => void; onSaved: () => void;
}) {
  const {user} = useAuth();
  const workspace = useWorkspace();
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const requestId = useRef(crypto.randomUUID());
  const eligibleEmployees = employees.filter(employee =>
    String(employee.branch_id) === draft.branch && employee.status === 'Active' &&
    (workspace.data?.permissions.manage_employees || employee.user_id === user?.id));

  async function searchCustomers(query: string, signal: AbortSignal) {
    const result = await get<Directory<CustomerOption>>('customers', {
      status: 'Active', search: query, page_size: 12,
    }, signal);
    return result.results;
  }
  async function searchProjects(query: string, signal: AbortSignal) {
    const result = await get<Directory<ProjectOption>>('projects', {
      search: query, page_size: 12,
    }, signal);
    return result.results;
  }
  async function searchInquiries(query: string, signal: AbortSignal) {
    const result = await get<Directory<InquiryOption>>('inquiries', {
      search: query, status: 'all', page_size: 12,
      ...(draft.customer ? {customer: draft.customer.id} : {}),
    }, signal);
    return draft.type === 'follow-up'
      ? result.results.filter(inquiry => inquiry.status !== 'Lost')
      : result.results;
  }
  async function searchEmployees(query: string) {
    const search = query.trim().toLocaleLowerCase();
    return eligibleEmployees.filter(employee =>
      !search || employee.name.toLocaleLowerCase().includes(search));
  }

  function linkedInquiry(project: ProjectOption): InquiryOption | null {
    if (!project.inquiry_id) return null;
    return {
      id: project.inquiry_id, requirements: `Linked inquiry for ${project.name}`,
      status: project.inquiry?.status || '', branch: project.branch,
      customer_id: project.customer.id, customer_name: project.customer.name,
      customer_mobile: project.customer.mobile, customer_site_address: project.site_address,
      assigned_employee: project.assigned_employee,
      projects: [{id: project.id, name: project.name, status: project.status}],
    };
  }

  function selectCustomer(customer: CustomerOption | null) {
    const branchId = customer ? String(customer.branch.id) : '';
    const employee = customer
      ? employees.find(item => String(item.branch_id) === branchId && item.status === 'Active' &&
        item.user_id === user?.id) || null
      : null;
    setDraft(current => ({
      ...current, customer, branch: branchId, employee, project: null, inquiry: null,
      location: customer ? customer.delivery_address || customer.address : '',
      latitude: '', longitude: '',
    }));
  }

  function selectProject(project: ProjectOption | null) {
    if (!project) {
      setDraft(current => ({...current, project: null, inquiry: null}));
      return;
    }
    const customer: CustomerOption = {
      ...project.customer, branch: project.branch, address: '', delivery_address: '',
    };
    const employee = project.assigned_employee
      ? employees.find(item => item.id === project.assigned_employee?.id && item.status === 'Active' &&
        (workspace.data?.permissions.manage_employees || item.user_id === user?.id)) || null
      : null;
    setDraft(current => ({
      ...current, project, customer, branch: String(project.branch.id), employee,
      inquiry: linkedInquiry(project),
      location: project.site_address || customer.delivery_address || customer.address,
      latitude: '', longitude: '',
    }));
  }

  function selectInquiry(inquiry: InquiryOption | null) {
    if (!inquiry) {
      setDraft(current => ({...current, inquiry: null}));
      return;
    }
    const customer: CustomerOption = {
      id: inquiry.customer_id, name: inquiry.customer_name, mobile: inquiry.customer_mobile,
      branch: inquiry.branch, address: inquiry.customer_site_address,
      delivery_address: inquiry.customer_site_address,
    };
    const firstProject = inquiry.projects.length === 1 ? inquiry.projects[0] : null;
    const project: ProjectOption | null = firstProject ? {
      id: firstProject.id, name: firstProject.name, customer, branch: inquiry.branch,
      assigned_employee: inquiry.assigned_employee, inquiry_id: inquiry.id,
      inquiry: {id: inquiry.id, status: inquiry.status},
      site_address: inquiry.customer_site_address, status: firstProject.status,
    } : null;
    const employee = inquiry.assigned_employee
      ? employees.find(item => item.id === inquiry.assigned_employee?.id && item.status === 'Active' &&
        (workspace.data?.permissions.manage_employees || item.user_id === user?.id)) || null
      : null;
    setDraft(current => ({
      ...current, inquiry, customer, branch: String(inquiry.branch.id), project, employee,
      location: inquiry.customer_site_address || current.location,
      latitude: '', longitude: '',
    }));
  }

  function update(key: keyof ScheduleDraft, value: string) {
    setDraft(current => ({
      ...current, [key]: value,
      ...(key === 'branch' ? {employee: null, project: null, inquiry: null} : {}),
      ...(key === 'type' ? {title: '', work_type: 'Site visit', action: 'Call'} : {}),
    }));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError('');
    if (!draft.due_at) {
      setError('Choose a date and time.');
      return;
    }
    setBusy(true);
    try {
      const dueAt = new Date(draft.due_at).toISOString();
      if (draft.type === 'follow-up') {
        if (!draft.inquiry) throw new Error('Choose an inquiry for this follow-up.');
        if (draft.inquiry.status === 'Lost') throw new Error('Reopen the inquiry before scheduling a follow-up.');
        await mutate('follow-ups', {
          inquiry: draft.inquiry.id, action: draft.action, due_at: dueAt,
          priority: draft.priority, assigned_employee: draft.employee?.id || null,
          notes: draft.notes, request_id: requestId.current,
        });
      } else {
        if (!draft.customer || !draft.branch || !draft.employee) {
          throw new Error('Choose a customer, branch and responsible employee.');
        }
        if (!draft.title.trim()) throw new Error('Enter a title for this visit or project task.');
        if (draft.work_type === 'Project issue' && !draft.project) {
          throw new Error('Choose the project that needs attention.');
        }
        await mutate('work', {
          title: draft.title, work_type: draft.work_type, priority: draft.priority,
          customer: draft.customer.id, branch: Number(draft.branch),
          inquiry: draft.inquiry?.id || null, project: draft.project?.id || null,
          assigned_employee: draft.employee.id, assigned_employees: [draft.employee.id],
          categories: [], due_at: dueAt, location: draft.location,
          latitude: draft.latitude || null, longitude: draft.longitude || null,
          instructions: draft.notes, request_id: requestId.current,
        });
      }
      onSaved();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  return <Drawer open onClose={() => !busy && onClose()} title="Schedule" widthClass="max-w-2xl">
    <form onSubmit={save} className="space-y-4">
      <Notice error={error} />
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        <label className="block text-xs font-medium text-slate-700">Schedule type
          <select aria-label="Schedule type" className={inputBaseClass} value={draft.type} onChange={event => update('type', event.target.value)}>
            <option value="work">Visit or project work</option>
            <option value="follow-up">Customer follow-up</option>
          </select>
        </label>
        <SearchSelect label="Project (optional)" value={draft.project} onChange={selectProject}
          load={searchProjects} display={project => project.name}
          detail={project => `${project.customer.name} · ${project.branch.name} · ${project.status}`}
          placeholder="Search project name or customer" disabled={busy} />
        <SearchSelect label={draft.type === 'follow-up' ? 'Inquiry' : 'Related inquiry (optional)'}
          value={draft.inquiry} onChange={selectInquiry} load={searchInquiries}
          display={inquiry => `#${inquiry.id} · ${inquiry.requirements}`}
          detail={inquiry => `${inquiry.customer_name} · ${inquiry.branch.name} · ${inquiry.status}`}
          placeholder="Search customer or inquiry requirements" disabled={busy} />
        <SearchSelect label="Customer" value={draft.customer} onChange={selectCustomer}
          load={searchCustomers} display={customer => customer.name}
          detail={customer => `${customer.mobile} · ${customer.branch.name}`}
          placeholder="Search name or mobile number" disabled={busy} />
        {draft.type === 'work' ? <>
          <TextField label="Title" required value={draft.title} onChange={value => update('title', value)} />
          <label className="block text-xs font-medium text-slate-700">Work type
            <select aria-label="Work type" required className={inputBaseClass} value={draft.work_type} onChange={event => update('work_type', event.target.value)}>
              {workTypes.map(type => <option key={type}>{type}</option>)}
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-700">Branch
            <select aria-label="Branch" required className={inputBaseClass} value={draft.branch} onChange={event => update('branch', event.target.value)}>
              <option value="">Choose branch</option>
              {branches.filter(branch => branch.status !== 'Inactive').map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
            </select>
          </label>
        </> : <>
          <label className="block text-xs font-medium text-slate-700">Follow-up action
            <select aria-label="Follow-up action" required className={inputBaseClass} value={draft.action} onChange={event => update('action', event.target.value)}>
              {followUpActions.map(action => <option key={action}>{action}</option>)}
            </select>
          </label>
        </>}
        <SearchSelect label={draft.type === 'work' ? 'Responsible employee' : 'Responsible employee (optional)'}
          value={draft.employee} onChange={employee => setDraft(current => ({...current, employee}))}
          load={searchEmployees} display={employee => employee.name}
          detail={employee => branches.find(branch => branch.id === employee.branch_id)?.name || ''}
          placeholder="Search employees" disabled={busy} />
        {draft.type === 'work' && <SiteLocationPicker value={{location: draft.location, latitude: draft.latitude, longitude: draft.longitude}}
          onChange={selection => setDraft(current => ({...current, ...selection}))} disabled={busy} />}
        <label className="block text-xs font-medium text-slate-700">Priority
          <select aria-label="Priority" className={inputBaseClass} value={draft.priority} onChange={event => update('priority', event.target.value)}>
            {priorities.map(priority => <option key={priority}>{priority}</option>)}
          </select>
        </label>
        <TextField label="Date and time" required type="datetime-local" value={draft.due_at} onChange={value => update('due_at', value)} />
        <label className="block text-xs font-medium text-slate-700 sm:col-span-2">{draft.type === 'work' ? 'Instructions' : 'Notes'}
          <textarea aria-label={draft.type === 'work' ? 'Instructions' : 'Notes'} maxLength={draft.type === 'work' ? 4000 : 2000} rows={3} className={textareaBaseClass} value={draft.notes} onChange={event => update('notes', event.target.value)} />
        </label>
      </fieldset>
      <div className="flex gap-2 border-t border-slate-200 pt-3">
        <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Saving...' : 'Save schedule'}</Button>
        <Button variant="secondary" disabled={busy} onClick={onClose}>Cancel</Button>
      </div>
    </form>
  </Drawer>;
}

function EventDetails({event, onClose, onChanged}: {event: CalendarEvent; onClose: () => void; onChanged: () => void}) {
  const [editing, setEditing] = useState(false);
  const [due, setDue] = useState(() => localInput(new Date(event.start)));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const requestId = useRef(crypto.randomUUID());

  async function saveChange(eventObject: React.FormEvent) {
    eventObject.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const payload = {version: event.version, reason, due_at: new Date(due).toISOString()};
      if (event.record_type === 'work') {
        await mutate(`work/${event.record_id}`, {...payload, action: 'reschedule', notes: reason});
      } else {
        await mutate(`follow-ups/${event.record_id}/reschedule`, {...payload, request_id: requestId.current});
      }
      onChanged();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  async function cancelEvent(eventObject: React.FormEvent) {
    eventObject.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const payload = {version: event.version, reason};
      if (event.record_type === 'work') {
        await mutate(`work/${event.record_id}`, {...payload, action: 'cancel', notes: reason});
      } else {
        await mutate(`follow-ups/${event.record_id}/cancel`, {...payload, request_id: requestId.current});
      }
      onChanged();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  function openRecord() {
    if (event.record_type === 'work') visitUrl(`/work/${event.record_id}`);
    else {
      visitUrl(`/customers/${event.customer.id}/followups`);
    }
  }

  return <Drawer open onClose={onClose} title={event.title} widthClass="max-w-xl">
    <div className="space-y-4">
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
        <p className="font-medium">{event.work_type} · {event.status}</p>
        <p className="mt-1 flex items-center gap-2 text-sm text-slate-700"><Clock3 className="h-4 w-4" />{new Date(event.start).toLocaleString()}</p>
        {event.location && <p className="mt-1 flex items-center gap-2 text-sm text-slate-700"><MapPin className="h-4 w-4" />{event.location}</p>}
        <p className="mt-2 text-sm">{event.customer.name} · {event.customer.mobile}</p>
        <p className="text-xs text-slate-500">{event.branch.name} · {event.employee}</p>
        {event.project && <button type="button" className="mt-2 text-sm text-blue-800 underline" onClick={() => visitUrl(`/projects/${event.project!.id}`)}>Project: {event.project.name}</button>}
        {event.notes && <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{event.notes}</p>}
      </div>
      <Notice error={error} />
      {editing && event.can_reschedule && <form onSubmit={saveChange} className="space-y-3 rounded-lg border border-blue-200 bg-blue-50/50 p-4">
        <TextField label="New date and time" type="datetime-local" required value={due} onChange={setDue} />
        <label className="block text-xs font-medium text-slate-700">Reason for rescheduling
          <textarea aria-label="Reason for rescheduling" required maxLength={2000} rows={2} className={textareaBaseClass} value={reason} onChange={event => setReason(event.target.value)} />
        </label>
        <div className="flex gap-2"><Button type="submit" disabled={busy}>{busy ? 'Saving...' : 'Save new time'}</Button><Button variant="secondary" disabled={busy} onClick={() => setEditing(false)}>Keep current time</Button></div>
      </form>}
      {event.can_cancel && !editing && <form onSubmit={cancelEvent} className="space-y-3 rounded-lg border border-red-200 bg-red-50/50 p-4">
        <label className="block text-xs font-medium text-slate-700">Cancellation reason
          <textarea aria-label="Cancellation reason" required maxLength={2000} rows={2} className={textareaBaseClass} value={reason} onChange={event => setReason(event.target.value)} />
        </label>
        <Button type="submit" variant="danger" disabled={busy}>{busy ? 'Cancelling...' : 'Cancel schedule'}</Button>
      </form>}
      <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-3">
        <Button variant="primary" onClick={openRecord}>{event.record_type === 'work' ? 'Open work record' : 'Open customer follow-ups'}</Button>
        {event.can_reschedule && !editing && <Button variant="secondary" onClick={() => {setError('');setReason('');setEditing(true);}}>Edit schedule</Button>}
        <Button variant="secondary" onClick={onClose}>Close</Button>
      </div>
    </div>
  </Drawer>;
}

function TimeGrid({dates, events, onSelect, onSelectDate, onCreate}: {
  dates: Date[]; events: CalendarEvent[]; onSelect: (event: CalendarEvent) => void;
  onSelectDate: (date: Date) => void; onCreate: (date: Date, minutes: number) => void;
}) {
  const hours = Array.from({length: 24}, (_, index) => index);
  const columns = dates.length === 1
    ? 'grid-cols-[56px_minmax(300px,1fr)]'
    : 'grid-cols-[56px_repeat(7,minmax(100px,1fr))]';
  return <div className="overflow-auto rounded-lg border border-slate-200 bg-white">
    <div className="min-w-[760px]">
      <div className={`sticky top-0 z-10 grid ${columns} border-b border-slate-200 bg-white`}>
        <div className="border-r border-slate-200" />
        {dates.map(date => <button key={dateKey(date)} type="button" onClick={() => onSelectDate(date)} className="border-r border-slate-200 px-2 py-2 text-center text-xs">
          <span className="text-slate-500">{dayLabels[date.getDay()]}</span><strong className="ml-1">{date.getDate()}</strong>
        </button>)}
      </div>
      <div className={`grid ${columns}`}>
        <div className="relative h-[1152px] border-r border-slate-200">
          {hours.map(hour => <div key={hour} className="absolute right-1 -translate-y-1/2 text-[10px] text-slate-400" style={{top: `${hour * 48}px`}}>
            {hour === 0 ? '' : `${String(hour).padStart(2, '0')}:00`}
          </div>)}
        </div>
        {dates.map(date => {
          const dayEvents = events.filter(event => eventDate(event) === dateKey(date));
          return <div key={dateKey(date)} onClick={event => {
            const bounds = event.currentTarget.getBoundingClientRect();
            const minutes = Math.max(0, Math.min(1410, Math.round(((event.clientY - bounds.top) / 48) * 2) * 30));
            onCreate(date, minutes);
          }} className="relative h-[1152px] cursor-crosshair border-r border-slate-200" style={{backgroundImage: 'repeating-linear-gradient(to bottom, transparent 0, transparent 47px, #e2e8f0 47px, #e2e8f0 48px)'}}>
            {dayEvents.map(event => {
              const start = new Date(event.start);
              const top = (start.getHours() * 60 + start.getMinutes()) * 0.8;
              const collisions = dayEvents.filter(item => new Date(item.start).getTime() === start.getTime());
              const lane = collisions.indexOf(event);
              const width = 100 / collisions.length;
              return <button key={event.id} type="button" onClick={click => {click.stopPropagation();onSelect(event);}} title={`${eventTime(event)} · ${event.title}`}
                className={`absolute z-[1] overflow-hidden rounded border-l-2 px-1 text-left text-[10px] leading-4 shadow-sm ${eventColor(event)}`}
                style={{top: `${top}px`, height: '28px', left: `${lane * width}%`, width: `${width}%`}}>
                <span className="font-semibold">{eventTime(event)}</span> {event.title}
              </button>;
            })}
          </div>;
        })}
      </div>
    </div>
  </div>;
}

export function CalendarPage() {
  const workspace = useWorkspace();
  const {effectiveBranchId, navigate} = useApp();
  const {user} = useAuth();
  const [focusDate, setFocusDate] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [view, setView] = useState<CalendarView>('month');
  const [branch, setBranch] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | EventType>('all');
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [schedulerDraft, setSchedulerDraft] = useState<ScheduleDraft | null>(null);

  useEffect(() => {
    if (!workspace.loading && workspace.data) setBranch(effectiveBranchId);
  }, [effectiveBranchId, workspace.loading, workspace.data]);

  const visibleRange = useMemo(() => {
    if (view === 'month') {
      const first = startOfWeek(new Date(focusDate.getFullYear(), focusDate.getMonth(), 1));
      return {from: first, to: addDays(first, 41)};
    }
    if (view === 'week') {
      const first = startOfWeek(focusDate);
      return {from: first, to: addDays(first, 6)};
    }
    if (view === 'agenda') return {from: selectedDate, to: addDays(selectedDate, 29)};
    return {from: focusDate, to: focusDate};
  }, [focusDate, selectedDate, view]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    get<{events: CalendarEvent[]}>('calendar', {
      from: dateKey(visibleRange.from), to: dateKey(visibleRange.to),
      ...(branch !== 'all' ? {branch} : {}),
    }, controller.signal).then(result => {
      if (!controller.signal.aborted) {
        setEvents(result.events);
        setLoading(false);
      }
    }).catch(cause => {
      if (!controller.signal.aborted) {
        setError(message(cause));
        setLoading(false);
      }
    });
    return () => controller.abort();
  }, [visibleRange, branch, revision]);

  const filteredEvents = events.filter(event => typeFilter === 'all' || event.record_type === typeFilter);
  const monthDays = useMemo(() => Array.from({length: 42}, (_, index) => {
    const first = startOfWeek(new Date(focusDate.getFullYear(), focusDate.getMonth(), 1));
    return addDays(first, index);
  }), [focusDate]);
  const weekDays = useMemo(() => {
    const first = startOfWeek(focusDate);
    return Array.from({length: 7}, (_, index) => addDays(first, index));
  }, [focusDate]);
  const selectedEvents = filteredEvents.filter(event => eventDate(event) === dateKey(selectedDate));
  const branches = (workspace.data?.branches || []).filter(item => item.status !== 'Inactive');
  const employees = workspace.data?.employees || [];

  function openScheduler(date = selectedDate, type: EventType = 'work', selectedMinutes?: number) {
    const firstBranch = branch !== 'all' ? branch : String(branches[0]?.id || '');
    const defaultEmployee = employees.find(employee =>
      employee.user_id === user?.id && String(employee.branch_id) === firstBranch);
    let targetDate = date;
    let minutes = selectedMinutes ?? 9 * 60;
    const now = new Date();
    if (selectedMinutes === undefined && dateKey(date) === dateKey(now) && minutes <= now.getHours() * 60 + now.getMinutes()) {
      minutes = Math.ceil((now.getHours() * 60 + now.getMinutes() + 1) / 30) * 30;
      if (minutes > 23 * 60 + 30) {
        targetDate = addDays(date, 1);
        minutes = 9 * 60;
      }
    }
    const time = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), Math.floor(minutes / 60), minutes % 60);
    setSchedulerDraft({
      type, title: '', work_type: 'Site visit', action: 'Call', priority: 'Medium',
      customer: null, branch: firstBranch, inquiry: null, project: null,
      employee: defaultEmployee || null,
      due_at: localInput(time),
      location: '', latitude: '', longitude: '', notes: '',
    });
    setCreateOpen(true);
  }

  function movePeriod(delta: number) {
    const amount = view === 'month' ? 0 : view === 'week' ? delta * 7 : view === 'agenda' ? delta * 30 : delta;
    const next = view === 'month'
      ? new Date(focusDate.getFullYear(), focusDate.getMonth() + delta, 1)
      : addDays(focusDate, amount);
    setFocusDate(next);
    setSelectedDate(next);
  }

  function selectEventRecord(event: CalendarEvent) {
    if (event.record_type === 'work') visitUrl(`/work/${event.record_id}`);
    else navigate('customers', 'followups', String(event.customer.id));
  }

  const periodTitle = view === 'month' ? monthLabel(focusDate)
    : view === 'day' ? new Intl.DateTimeFormat(undefined, {weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'}).format(focusDate)
      : view === 'agenda' ? `Next 30 days · ${new Intl.DateTimeFormat(undefined, {month: 'short', day: 'numeric'}).format(selectedDate)}`
        : `${new Intl.DateTimeFormat(undefined, {month: 'short', day: 'numeric'}).format(weekDays[0])} – ${new Intl.DateTimeFormat(undefined, {month: 'short', day: 'numeric', year: 'numeric'}).format(weekDays[6])}`;

  return <div className="space-y-4">
    <PageHeader title="Calendar" description="Plan visits, customer follow-ups and project work in one place."
      actions={<Button variant="primary" onClick={() => openScheduler()}><Plus className="mr-1 h-4 w-4" />Schedule</Button>} />
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-3">
      <Button variant="secondary" size="sm" onClick={() => {const today = new Date();setFocusDate(today);setSelectedDate(today);}}>Today</Button>
      <Button variant="ghost" size="sm" aria-label="Previous period" onClick={() => movePeriod(-1)}><ChevronLeft className="h-4 w-4" /></Button>
      <Button variant="ghost" size="sm" aria-label="Next period" onClick={() => movePeriod(1)}><ChevronRight className="h-4 w-4" /></Button>
      <h2 className="min-w-[190px] text-lg font-semibold text-slate-900">{periodTitle}</h2>
      <div className="ml-auto flex flex-wrap items-center gap-2">
        {branches.length > 1 && <select aria-label="Calendar branch" className={inputBaseClass + ' !mt-0 !w-auto'} value={branch} onChange={event => setBranch(event.target.value)}>
          <option value="all">All branches</option>{branches.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>}
        <select aria-label="Calendar event type" className={inputBaseClass + ' !mt-0 !w-auto'} value={typeFilter} onChange={event => setTypeFilter(event.target.value as 'all' | EventType)}>
          <option value="all">All schedules</option><option value="work">Visits &amp; project work</option><option value="follow-up">Follow-ups</option>
        </select>
        <div role="group" aria-label="Calendar view" className="flex rounded-md border border-slate-300 p-0.5">
          {(['month', 'week', 'day', 'agenda'] as CalendarView[]).map(option => <button key={option} type="button" aria-pressed={view === option}
            className={`rounded px-2 py-1 text-xs capitalize ${view === option ? 'bg-blue-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
            onClick={() => setView(option)}>{option}</button>)}
        </div>
      </div>
    </div>
    <Notice error={error} />
    {error && <Button size="sm" onClick={() => setRevision(value => value + 1)}>Retry calendar</Button>}
    {loading && <p role="status" className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500">Loading calendar...</p>}
    {!loading && !error && <>
      {view === 'month' && <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <div className="min-w-[700px]">
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">{dayLabels.map(day => <div key={day} className="px-2 py-2 text-center text-xs font-medium text-slate-500">{day}</div>)}</div>
          <div className="grid grid-cols-7">
            {monthDays.map(date => {
              const dayEvents = filteredEvents.filter(event => eventDate(event) === dateKey(date));
              const inMonth = date.getMonth() === focusDate.getMonth();
              const selected = dateKey(date) === dateKey(selectedDate);
              return <div key={dateKey(date)} className={`min-h-[118px] border-b border-r border-slate-200 p-1.5 ${inMonth ? 'bg-white' : 'bg-slate-50/70'} ${selected ? 'ring-2 ring-inset ring-blue-600' : ''}`}>
                <div className="mb-1 flex items-center justify-between"><button type="button" aria-label={`Select ${date.toLocaleDateString()}`} onClick={() => {setSelectedDate(date);setFocusDate(date);}} className={`flex h-6 w-6 items-center justify-center rounded-full text-xs ${dateKey(date) === dateKey(new Date()) ? 'bg-blue-900 font-semibold text-white' : inMonth ? 'text-slate-700' : 'text-slate-400'}`}>{date.getDate()}</button>
                  <button type="button" aria-label={`Schedule on ${date.toLocaleDateString()}`} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-900" onClick={event => {event.stopPropagation();openScheduler(date);}}><Plus className="h-3 w-3" /></button>
                </div>
                <div className="space-y-1">{dayEvents.slice(0, 3).map(item => <button key={item.id} type="button" onClick={event => {event.stopPropagation();setSelectedEvent(item);}}
                  className={`block w-full truncate rounded border-l-2 px-1 py-0.5 text-left text-[10px] ${eventColor(item)}`}><span className="font-semibold">{eventTime(item)}</span> {item.title}</button>)}
                  {dayEvents.length > 3 && <button type="button" className="px-1 text-[10px] font-medium text-blue-800" onClick={event => {event.stopPropagation();setSelectedDate(date);setFocusDate(date);setView('day');}}>+{dayEvents.length - 3} more</button>}
                </div>
              </div>;
            })}
          </div>
        </div>
      </div>}
      {(view === 'week' || view === 'day') && <TimeGrid dates={view === 'week' ? weekDays : [focusDate]} events={filteredEvents} onSelect={setSelectedEvent}
        onSelectDate={date => {setFocusDate(date);setSelectedDate(date);setView('day');}}
        onCreate={(date, minutes) => openScheduler(date, 'work', minutes)} />}
      {view === 'agenda' && <section className="space-y-2 rounded-lg border border-slate-200 bg-white p-4">
        {filteredEvents.length ? filteredEvents.map(item => <button key={item.id} type="button" onClick={() => setSelectedEvent(item)} className="grid w-full grid-cols-[90px_1fr] gap-3 rounded-md border border-slate-200 p-3 text-left hover:border-blue-300">
          <span className="text-xs text-slate-500">{new Date(item.start).toLocaleDateString(undefined, {weekday: 'short', month: 'short', day: 'numeric'})}<span className="block font-medium text-slate-700">{eventTime(item)}</span></span>
          <span className={`rounded border-l-2 px-2 py-1 text-sm ${eventColor(item)}`}><strong>{item.title}</strong><span className="block text-xs">{item.work_type} · {item.customer.name} · {item.status}{item.project ? ` · ${item.project.name}` : ''}</span></span>
        </button>) : <p className="py-8 text-center text-sm text-slate-500">No schedules in this period.</p>}
      </section>}
      {(view === 'month' || view === 'day') && <section className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="mb-3 flex items-center justify-between gap-2"><h3 className="font-semibold">{selectedDate.toLocaleDateString(undefined, {weekday: 'long', month: 'long', day: 'numeric'})}</h3>
          <Button size="sm" variant="secondary" onClick={() => openScheduler(selectedDate)}>Add schedule</Button>
        </div>
        {selectedEvents.length ? <div className="space-y-2">{selectedEvents.map(item => <button key={item.id} type="button" onClick={() => setSelectedEvent(item)} className={`flex w-full items-start gap-3 rounded-md border-l-4 p-3 text-left ${eventColor(item)}`}>
          <span className="min-w-[72px] text-xs font-semibold">{eventTime(item)}</span><span className="min-w-0 flex-1"><strong className="block truncate">{item.title}</strong><span className="block text-xs">{item.work_type} · {item.customer.name} · {item.employee}{item.project ? ` · ${item.project.name}` : ''}</span></span><span className="text-xs">{item.status}</span>
        </button>)}</div> : <p className="py-5 text-sm text-slate-500">Nothing scheduled for this day.</p>}
      </section>}
    </>}
    {selectedEvent && <EventDetails event={selectedEvent} onClose={() => setSelectedEvent(null)} onChanged={() => {setSelectedEvent(null);setRevision(value => value + 1);}} />}
    {createOpen && schedulerDraft && <ScheduleForm initial={schedulerDraft} branches={branches} employees={employees}
      onClose={() => setCreateOpen(false)} onSaved={() => {setCreateOpen(false);setRevision(value => value + 1);}} />}
  </div>;
}
