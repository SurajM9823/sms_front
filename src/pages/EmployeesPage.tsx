import {MapLink} from '../components/MapLink';
import {isLocationLabel} from '../utils/mapLocations';
import React, {useEffect, useState} from 'react';
import {useApp} from '../context/AppContext';
import {useAuth} from '../context/AuthContext';
import {useWorkspace} from '../context/WorkspaceContext';
import {EmployeeRecord, get, mutate} from '../api/workspace';
import {PageHeader} from '../components/ui/PageHeader';
import {Button} from '../components/ui/Button';
import {Modal} from '../components/ui/Modal';
import {StatusBadge} from '../components/ui/StatusBadge';
import {EmployeeReports} from './EmployeeReports';
import {useDirectory, Notice, message, ExportActions, LiveTable, ServerPagination, TextField, SelectField, LookupField, AccountFields, emptyAccount, AccountDraft, FilterCard, filterControlClass} from '../components/WorkspaceUI';

const emptyProfile = {employee_code: '', phone: '', department: '', joined_on: '', date_of_birth: '', address: '', branch: '', role: '', designation: '', status: 'Active', daily_report_required: true};
type Available = {id: number; username: string; first_name: string; last_name: string; email: string; branch_id: number};
export function EmployeesPage() {
  const {user} = useAuth(); const workspace = useWorkspace();
  const manage = workspace.data?.permissions.manage_employees === true;
  const owner = workspace.data?.permissions.view_all_branches === true;
  const [tab, setTab] = useState('list');
  const {activeSubTab, navigate} = useApp();
  useEffect(() => {setTab(activeSubTab && ['list', 'birthdays', 'daily', 'field'].includes(activeSubTab) ? activeSubTab : 'list'); setPage(1);}, [activeSubTab]);
  const [filters, setFilters] = useState({search: '', branch: user?.branch ? String(user.branch.id) : 'all', status: 'all', required: 'all', designation: 'all', department: '', from: '', to: ''});
  const [month, setMonth] = useState(String(new Date().getMonth() + 1));
  const [page, setPage] = useState(1); const [size, setSize] = useState(15);
  const query = {...filters, ...(tab === 'birthdays' ? {month, birthday: 'true'} : {}), page, page_size: size};
  const directory = useDirectory<EmployeeRecord>('employees', query);
  const [draft, setDraft] = useState(emptyProfile); const [account, setAccount] = useState<AccountDraft>(emptyAccount);
  const [mode, setMode] = useState('create'); const [existing, setExisting] = useState(''); const [available, setAvailable] = useState<Available[]>([]);
  const [open, setOpen] = useState(false); const [editing, setEditing] = useState<EmployeeRecord | null>(null); const [viewing, setViewing] = useState<EmployeeRecord | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  function filter(key: string, value: string) {setFilters(previous => ({...previous, [key]: value})); setPage(1);}
  function add() {
    setDraft({...emptyProfile, branch: user?.branch ? String(user.branch.id) : '', joined_on: new Date().toLocaleDateString('en-CA')});
    setEditing(null); setAccount(emptyAccount); setMode('create'); setExisting(''); setError(''); setOpen(true);
  }
  function edit(employee: EmployeeRecord) {
    setDraft({employee_code: employee.employee_code, phone: employee.phone, department: employee.department,
      joined_on: employee.joined_on || '', date_of_birth: employee.date_of_birth || '', address: employee.address,
      branch: String(employee.branch.id), role: employee.role ? String(employee.role.id) : '', designation: String(employee.designation.id),
      status: employee.status, daily_report_required: employee.daily_report_required});
    setAccount({...emptyAccount, username: employee.username, first_name: employee.first_name, last_name: employee.last_name, email: employee.email});
    setEditing(employee); setError(''); setOpen(true);
  }
  async function loadAvailable() {
    setMode('existing'); setError('');
    try {setAvailable((await get<{results: Available[]}>('available-users')).results);} catch (e) {setError(message(e));}
  }
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (!manage || busy) return; setBusy(true); setError('');
    try {
      const data = {...draft, ...account, ...(mode === 'existing' && !editing ? {existing_user: existing} : {})};
      await mutate(editing ? `employees/${editing.id}` : 'employees', data, editing ? 'PATCH' : 'POST');
      setOpen(false); directory.reload(); await workspace.refresh();
    } catch (error) {setError(message(error));} finally {setBusy(false);}
  }
  async function toggle(employee: EmployeeRecord) {
    if (!manage || busy) return; setBusy(true); setError('');
    try {await mutate(`employees/${employee.id}`, {status: employee.status === 'Active' ? 'Inactive' : 'Active'}, 'PATCH'); directory.reload(); await workspace.refresh();}
    catch (error) {setError(message(error));} finally {setBusy(false);}
  }
  const branches = workspace.data?.branches || [];
  return <div className="space-y-4">
    <PageHeader title="Employees" description="Employee profiles and login accounts are linked to one branch. Your access determines which branches you can manage." actions={<Button onClick={()=>navigate('reports','performance')}>Performance reports</Button>} />
    <div className="flex flex-wrap gap-2 no-print">{[['list', 'Employee directory'], ['birthdays', 'Birthdays'], ['daily', 'Daily reports'], ['field', 'Field reports']].map(([key, label]) => <Button key={key} size="sm" variant={tab === key ? 'primary' : 'secondary'} onClick={() => {navigate('employees', key); setPage(1);}}>{label}</Button>)}</div>
    <Notice error={workspace.error} />{workspace.error && <Button onClick={() => void workspace.refresh()}>Retry workspace</Button>}
    {(tab === 'daily' || tab === 'field') ? <EmployeeReports key={tab} kind={tab} /> : <>
      <div className="flex flex-wrap gap-2 justify-between"><ExportActions path="employees" query={{...filters, ...(tab === 'birthdays' ? {month, birthday: 'true'} : {})}} disabled={directory.loading} />{manage && <Button size="sm" onClick={add}>Add employee</Button>}</div>
      {tab === 'birthdays' && <p className="text-sm text-slate-500">View and export employee birthdays by month. This directory does not send SMS messages.</p>}
      <FilterCard summary={<span><strong className="font-semibold text-[#0F172A]">Total Employees:</strong> {directory.data.count}</span>}>
        <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
          <span className="whitespace-nowrap font-medium text-slate-600">Search employees:</span>
          <input aria-label="Search employees" className={filterControlClass} value={filters.search} onChange={event => filter('search', event.target.value)} />
        </label>
        {owner ? (
          <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
            <span className="whitespace-nowrap font-medium text-slate-600">Branches:</span>
            <select aria-label="Branches" className={filterControlClass} value={filters.branch} onChange={event => filter('branch', event.target.value)}>
              <option value="all">All branches</option>
              {branches.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
            </select>
          </label>
        ) : <div className="inline-flex items-center gap-1.5 text-[12.5px] text-slate-600"><span className="font-medium">Branch:</span><span>{user?.branch?.name}</span></div>}
        <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
          <span className="whitespace-nowrap font-medium text-slate-600">Status:</span>
          <select aria-label="Employee status filter" className={filterControlClass} value={filters.status} onChange={event => filter('status', event.target.value)}>
            <option value="all">All statuses</option>
            <option>Active</option>
            <option>Inactive</option>
          </select>
        </label>
        <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
          <span className="whitespace-nowrap font-medium text-slate-600">Designations:</span>
          <select aria-label="Designations" className={filterControlClass} value={filters.designation} onChange={event => filter('designation', event.target.value)}>
            <option value="all">All designations</option>
            {(workspace.data?.designations || []).map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
          </select>
        </label>
        <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
          <span className="whitespace-nowrap font-medium text-slate-600">Department filter:</span>
          <input aria-label="Department filter" className={filterControlClass} value={filters.department} onChange={event => filter('department', event.target.value)} />
        </label>
        <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
          <span className="whitespace-nowrap font-medium text-slate-600">Daily report requirement:</span>
          <select aria-label="Daily report requirement" value={filters.required} onChange={event => filter('required', event.target.value)} className={filterControlClass}>
            <option value="all">All</option>
            <option value="true">Required</option>
            <option value="false">Optional</option>
          </select>
        </label>
        <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
          <span className="whitespace-nowrap font-medium text-slate-600">Joined from:</span>
          <input aria-label="Joined from" type="date" className={filterControlClass} value={filters.from} onChange={event => filter('from', event.target.value)} />
        </label>
        <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
          <span className="whitespace-nowrap font-medium text-slate-600">Joined to:</span>
          <input aria-label="Joined to" type="date" className={filterControlClass} value={filters.to} onChange={event => filter('to', event.target.value)} />
        </label>
        {tab === 'birthdays' && (
          <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
            <span className="whitespace-nowrap font-medium text-slate-600">Birthday month:</span>
            <select aria-label="Birthday month" value={month} onChange={event => {setMonth(event.target.value); setPage(1);}} className={filterControlClass}>
              <option value="">All months</option>
              {Array.from({length: 12}, (_, index) => <option key={index} value={index + 1}>{new Date(2000, index).toLocaleString('en', {month: 'long'})}</option>)}
            </select>
          </label>
        )}
        <div className="inline-flex items-center gap-2 ml-auto">
          <Button size="sm" variant="secondary" onClick={() => {setFilters({search: '', branch: user?.branch ? String(user.branch.id) : 'all', status: 'all', required: 'all', designation: 'all', department: '', from: '', to: ''}); setPage(1);}} className="!bg-slate-600 !text-white !border-slate-600 hover:!bg-slate-700">Clear filters</Button>
          <Button size="sm" variant="secondary" onClick={directory.reload}>Refresh</Button>
        </div>
      </FilterCard>
      <Notice error={!open ? error : ''} />
      <LiveTable rows={directory.data.results} loading={directory.loading} error={directory.error} columns={[
        {label: 'Employee', cell: employee => <><strong>{employee.full_name}</strong><div className="text-xs text-slate-500">{employee.employee_code || '-'} / {employee.username}</div></>},
        {label: 'Branch', cell: employee => employee.branch.name}, {label: 'Designation', cell: employee => <>{employee.designation.name}<div className="text-xs text-slate-500">{employee.department}</div></>},
        {label: 'Contact', cell: employee => <>{employee.phone || '-'}<div className="text-xs">{employee.email}</div></>},
        {label: tab === 'birthdays' ? 'Birthday' : 'Joined', cell: employee => (tab === 'birthdays' ? employee.date_of_birth : employee.joined_on) || '-'},
        {label: 'Status', cell: employee => <StatusBadge status={employee.status} />},
        {label: 'Actions', cell: employee => <div className="flex flex-wrap gap-1"><Button size="sm" variant="ghost" onClick={() => setViewing(employee)}>View</Button>{manage && <><Button size="sm" variant="ghost" onClick={() => edit(employee)}>Edit</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => void toggle(employee)}>{employee.status === 'Active' ? 'Deactivate' : 'Activate'}</Button></>}</div>},
      ]} />
      <ServerPagination data={directory.data} setPage={setPage} setSize={value => {setSize(value); setPage(1);}} />
    </>}
    <Modal open={open && manage} onClose={() => !busy && setOpen(false)} title={editing ? 'Edit employee and account' : 'Create employee and account'} maxWidthClass="max-w-5xl">
      <form onSubmit={save} className="space-y-5"><Notice error={error} />
        <p className="text-xs text-slate-500">Every employee has a login account. Account and profile are saved together. Deactivating an employee also disables their login.</p>
        {!editing && <label className="text-xs">Login account<select aria-label="Login account mode" value={mode} onChange={event => event.target.value === 'existing' ? void loadAvailable() : setMode('create')} className="block border rounded p-2"><option value="create">Create a new user automatically</option><option value="existing">Link an existing branch user</option></select></label>}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <SelectField label="Employee branch" value={draft.branch} onChange={value => {setDraft({...draft, branch: value}); setExisting('');}} options={branches} all={false} />
          <LookupField kind="roles" label="Role" value={draft.role} onChange={value => setDraft({...draft, role: value})} />
          <LookupField kind="designations" label="Designation" value={draft.designation} onChange={value => setDraft({...draft, designation: value})} />
          <TextField label="Employee code" value={draft.employee_code} onChange={value => setDraft({...draft, employee_code: value})} />
          <TextField label="Phone" type="tel" value={draft.phone} onChange={value => setDraft({...draft, phone: value})} />
          <TextField label="Department" value={draft.department} onChange={value => setDraft({...draft, department: value})} />
          <TextField label="Joining date" type="date" value={draft.joined_on} onChange={value => setDraft({...draft, joined_on: value})} />
          <TextField label="Date of birth" type="date" value={draft.date_of_birth} onChange={value => setDraft({...draft, date_of_birth: value})} />
          <TextField label="Address" value={draft.address} onChange={value => setDraft({...draft, address: value})} />
          <label className="text-xs">Status<select aria-label="Employee status" className="block border rounded p-2" value={draft.status} onChange={event => setDraft({...draft, status: event.target.value})}><option>Active</option><option>Inactive</option></select></label>
          <label className="text-xs self-center"><input type="checkbox" checked={draft.daily_report_required} onChange={event => setDraft({...draft, daily_report_required: event.target.checked})} /> Daily report required</label>
        </div>
        {!editing && mode === 'existing' && <label className="block text-xs">Existing branch account<select aria-label="Existing branch account" required value={existing} className="block border p-2 rounded w-full" onChange={event => {setExisting(event.target.value); const selected = available.find(option => String(option.id) === event.target.value); if (selected) setAccount({...emptyAccount, username: selected.username, first_name: selected.first_name, last_name: selected.last_name, email: selected.email});}}><option value="">Choose an unlinked account</option>{available.filter(option => String(option.branch_id) === draft.branch).map(option => <option key={option.id} value={option.id}>{option.username} - {option.first_name} {option.last_name}</option>)}</select></label>}
        {!editing && mode === 'create' ? <AccountFields value={account} onChange={setAccount} /> : <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"><TextField label="Username" value={account.username} onChange={() => {}} disabled /><TextField label="First name" required value={account.first_name} onChange={value => setAccount({...account, first_name: value})} /><TextField label="Last name" value={account.last_name} onChange={value => setAccount({...account, last_name: value})} /><TextField label="Email" type="email" value={account.email} onChange={value => setAccount({...account, email: value})} /></div>}
        <div className="flex gap-2"><Button type="submit" disabled={busy}>{busy ? 'Saving...' : editing ? 'Save employee' : 'Create employee and user'}</Button><Button type="button" variant="secondary" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button></div>
      </form>
    </Modal>
    <Modal open={!!viewing} onClose={() => setViewing(null)} title={viewing?.full_name || 'Employee details'} maxWidthClass="max-w-3xl">{viewing && <dl className="grid grid-cols-2 gap-4">{Object.entries({Username: viewing.username, 'Employee code': viewing.employee_code, Branch: viewing.branch.name, Role: viewing.role?.name, Designation: viewing.designation.name, Department: viewing.department, Phone: viewing.phone, Email: viewing.email, Address: viewing.address, 'Joining date': viewing.joined_on, Birthday: viewing.date_of_birth, 'Daily report': viewing.daily_report_required ? 'Required' : 'Optional', Status: viewing.status}).map(([label, value]) => <div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd>{isLocationLabel(label)?<MapLink value={String(value||'')}/>:value || '-'}</dd></div>)}</dl>}</Modal>
  </div>;
}
