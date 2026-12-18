import {MapLink} from '../components/MapLink';
import {isLocationLabel} from '../utils/mapLocations';
import React, {useState} from 'react';
import {useWorkspace} from '../context/WorkspaceContext';
import {BranchRecord, mutate} from '../api/workspace';
import {PageHeader} from '../components/ui/PageHeader';
import {Button} from '../components/ui/Button';
import {Modal} from '../components/ui/Modal';
import {StatusBadge} from '../components/ui/StatusBadge';
import {useDirectory, Notice, message, ExportActions, LiveTable, ServerPagination, TextField, AccountFields, emptyAccount, AccountDraft, FilterCard, filterControlClass} from '../components/WorkspaceUI';

const emptyBranch = {name: '', code: '', email: '', phone: '', address: '', manager_name: '', status: 'Active'};
export function BranchesPage() {
  const workspace = useWorkspace();
  const owner = workspace.data?.permissions.manage_branches === true;
  const [filters, setFilters] = useState({search: '', status: 'all'});
  const [page, setPage] = useState(1); const [size, setSize] = useState(15);
  const query = {...filters, page, page_size: size};
  const directory = useDirectory<BranchRecord>('branches', query);
  const [draft, setDraft] = useState(emptyBranch); const [editing, setEditing] = useState<BranchRecord | null>(null);
  const [open, setOpen] = useState(false); const [includeAdmin, setIncludeAdmin] = useState(true);
  const [account, setAccount] = useState<AccountDraft>(emptyAccount);
  const [adminBranch, setAdminBranch] = useState<BranchRecord | null>(null);
  const [viewing, setViewing] = useState<BranchRecord | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  function filter(key: string, value: string) {setFilters(previous => ({...previous, [key]: value})); setPage(1);}
  function add() {setDraft(emptyBranch); setEditing(null); setAccount(emptyAccount); setIncludeAdmin(true); setError(''); setOpen(true);}
  function edit(branch: BranchRecord) {setDraft({...branch}); setEditing(branch); setError(''); setOpen(true);}
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (!owner || busy) return; setBusy(true); setError('');
    try {
      await mutate(editing ? `branches/${editing.id}` : 'branches', {...draft, ...(!editing && includeAdmin ? {admin: account} : {})}, editing ? 'PATCH' : 'POST');
      setOpen(false); directory.reload(); await workspace.refresh();
    } catch (error) {setError(message(error));} finally {setBusy(false);}
  }
  async function toggle(branch: BranchRecord) {
    if (!owner || busy) return; setBusy(true); setError('');
    try {await mutate(`branches/${branch.id}`, {status: branch.status === 'Active' ? 'Inactive' : 'Active'}, 'PATCH'); directory.reload(); await workspace.refresh();}
    catch (error) {setError(message(error));} finally {setBusy(false);}
  }
  async function saveAdmin(event: React.FormEvent) {
    event.preventDefault(); if (!owner || !adminBranch || busy) return; setBusy(true); setError('');
    try {await mutate(`branches/${adminBranch.id}/admins`, account); setAdminBranch(null); directory.reload(); await workspace.refresh();}
    catch (error) {setError(message(error));} finally {setBusy(false);}
  }
  return <div className="space-y-4">
    <PageHeader title="Branches" description={owner ? 'Manage branches and administrator accounts in your organization.' : 'View your assigned branch. Branch creation is available to the organization owner.'} actions={<><ExportActions path="branches" query={filters} disabled={directory.loading} />{owner && <Button size="sm" onClick={add}>Add Branch</Button>}</>} />
    <Notice error={workspace.error || (!open && !adminBranch ? error : '')} />
    {workspace.error && <Button variant="secondary" onClick={() => void workspace.refresh()}>Retry workspace</Button>}
    <FilterCard summary={<span><strong className="font-semibold text-[#0F172A]">Total Branches:</strong> {directory.data.count}</span>}>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">Search branches:</span>
        <input aria-label="Search branches" className={filterControlClass} value={filters.search} onChange={event => filter('search', event.target.value)} />
      </label>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">Status:</span>
        <select aria-label="Branch status filter" className={filterControlClass} value={filters.status} onChange={event => filter('status', event.target.value)}>
          <option value="all">All statuses</option>
          <option>Active</option>
          <option>Inactive</option>
        </select>
      </label>
      <div className="inline-flex items-center gap-2 ml-auto">
        <Button variant="secondary" size="sm" onClick={() => {setFilters({search: '', status: 'all'}); setPage(1);}} className="!bg-slate-600 !text-white !border-slate-600 hover:!bg-slate-700">Clear filters</Button>
        <Button variant="secondary" size="sm" onClick={directory.reload}>Refresh</Button>
      </div>
    </FilterCard>
    <LiveTable rows={directory.data.results} loading={directory.loading} error={directory.error} columns={[
      {label: 'Branch', cell: branch => <><strong>{branch.name}</strong><div className="text-xs text-slate-500">{branch.code}</div></>},
      {label: 'Address', cell: branch => branch.address || '-'}, {label: 'Phone', cell: branch => branch.phone || '-'},
      {label: 'Branch admin', cell: branch => branch.admin ? <>{branch.admin.name}<div className="text-xs text-slate-500">{branch.admin.username}</div></> : branch.manager_name || 'Unassigned'},
      {label: 'Employees', cell: branch => branch.employee_count}, {label: 'Status', cell: branch => <StatusBadge status={branch.status} />},
      {label: 'Actions', cell: branch => <div className="flex flex-wrap gap-1"><Button size="sm" variant="ghost" onClick={() => setViewing(branch)}>View</Button>{owner && <><Button size="sm" variant="ghost" onClick={() => edit(branch)}>Edit</Button><Button size="sm" variant="ghost" onClick={() => {setAdminBranch(branch); setAccount(emptyAccount); setError('');}}>Add admin</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => void toggle(branch)}>{branch.status === 'Active' ? 'Deactivate' : 'Activate'}</Button></>}</div>},
    ]} />
    <ServerPagination data={directory.data} setPage={setPage} setSize={value => {setSize(value); setPage(1);}} />
    <Modal open={open && owner} onClose={() => !busy && setOpen(false)} title={editing ? 'Edit branch' : 'Create branch'} maxWidthClass="max-w-4xl">
      <form onSubmit={save} className="space-y-4"><Notice error={error} /><div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">{(Object.keys(emptyBranch) as (keyof typeof emptyBranch)[]).filter(key => key !== 'status').map(key => <TextField key={key} label={key.replaceAll('_', ' ')} required={['name', 'code'].includes(key)} type={key === 'email' ? 'email' : 'text'} value={draft[key]} onChange={value => setDraft({...draft, [key]: value})} />)}<label className="text-xs">Status<select aria-label="Status" value={draft.status} onChange={event => setDraft({...draft, status: event.target.value})} className="block border rounded p-2 w-full"><option>Active</option><option>Inactive</option></select></label></div>
      {!editing && <><label className="block text-sm"><input type="checkbox" checked={includeAdmin} onChange={event => setIncludeAdmin(event.target.checked)} /> Create branch administrator account</label>{includeAdmin && <AccountFields value={account} onChange={setAccount} />}</>}
      <p className="text-xs text-slate-500">Deactivating a branch prevents its users from signing in. Existing records are retained.</p>
      <div className="flex gap-2"><Button type="submit" disabled={busy}>{busy ? 'Saving...' : 'Save branch'}</Button><Button type="button" variant="secondary" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button></div></form>
    </Modal>
    <Modal open={!!adminBranch && owner} onClose={() => !busy && setAdminBranch(null)} title={`Add administrator - ${adminBranch?.name || ''}`}><form className="space-y-4" onSubmit={saveAdmin}><Notice error={error} /><AccountFields value={account} onChange={setAccount} /><p className="text-xs text-slate-500">This account manages employees in this branch. It cannot create branches or view other branches.</p><Button type="submit" disabled={busy}>{busy ? 'Saving...' : 'Create administrator'}</Button></form></Modal>
    <Modal open={!!viewing} onClose={() => setViewing(null)} title={viewing?.name || 'Branch details'}>{viewing && <dl className="grid grid-cols-2 gap-4">{Object.entries({Code: viewing.code, Address: viewing.address, Phone: viewing.phone, Email: viewing.email, Status: viewing.status, Employees: viewing.employee_count, Administrator: viewing.admin?.name, Username: viewing.admin?.username}).map(([label, value]) => <div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd>{isLocationLabel(label)?<MapLink value={String(value||'')}/>:value ?? '-'}</dd></div>)}</dl>}</Modal>
  </div>;
}
