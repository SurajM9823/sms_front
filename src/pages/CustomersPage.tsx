import React, {useEffect, useState} from 'react';
import {useWorkspace} from '../context/WorkspaceContext';
import {useApp} from '../context/AppContext';
import {get, mutate} from '../api/workspace';
import {PageHeader} from '../components/ui/PageHeader';
import {Button} from '../components/ui/Button';
import {Modal} from '../components/ui/Modal';
import {StatusBadge} from '../components/ui/StatusBadge';
import {inputBaseClass, textareaBaseClass} from '../components/ui/FormControls';
import {useDirectory, Notice, message, LiveTable, ServerPagination, TextField, SelectField} from '../components/WorkspaceUI';

const customerTypes = ['Homeowner', 'Contractor', 'Architect', 'Business'];
const empty = {name: '', mobile: '', branch: '', customer_type: 'Homeowner', company: '', email: '', address: '', delivery_address: '', notes: '', status: 'Active'};
interface CustomerRecord extends Omit<typeof empty, 'branch'> {
  id: number; branch: {id: number; name: string}; created_at: string; updated_at: string;
}
export function CustomersPage() {
  const workspace = useWorkspace();
  const {effectiveBranchId, selectedCustomerId, setSelectedCustomerId} = useApp();
  const [filters, setFilters] = useState({search: '', branch: 'all', status: 'all', customer_type: 'all'});
  const [page, setPage] = useState(1); const [size, setSize] = useState(15);
  const directory = useDirectory<CustomerRecord>('customers', {...filters, branch: effectiveBranchId !== 'all' ? effectiveBranchId : filters.branch, page, page_size: size});
  const [draft, setDraft] = useState(empty);
  const [editing, setEditing] = useState<CustomerRecord | null>(null);
  const [viewing, setViewing] = useState<CustomerRecord | null>(null);
  const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false);
  const [error, setError] = useState(''); const [success, setSuccess] = useState('');
  const branches = workspace.data?.branches || [];
  useEffect(() => {setPage(1);}, [effectiveBranchId]);
  useEffect(() => {
    if (!selectedCustomerId) return;
    const controller = new AbortController();
    get<CustomerRecord>(`customers/${selectedCustomerId}`, {}, controller.signal)
      .then(customer => {if (!controller.signal.aborted) {setViewing(customer); setSelectedCustomerId(null);}})
      .catch(error => {if (!controller.signal.aborted) {setError(message(error)); setSelectedCustomerId(null);}});
    return () => controller.abort();
  }, [selectedCustomerId, setSelectedCustomerId]);
  function filter(key: keyof typeof filters, value: string) {setFilters(previous => ({...previous, [key]: value})); setPage(1);}
  function add() {
    setDraft({...empty, branch: branches.length === 1 ? String(branches[0].id) : filters.branch !== 'all' ? filters.branch : ''});
    setEditing(null); setError(''); setSuccess(''); setOpen(true);
  }
  function edit(customer: CustomerRecord) {
    setDraft({...customer, branch: String(customer.branch.id)}); setEditing(customer); setViewing(null); setError(''); setSuccess(''); setOpen(true);
  }
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (busy) return;
    setBusy(true); setError(''); setSuccess('');
    try {
      await mutate<CustomerRecord>(editing ? `customers/${editing.id}` : 'customers', draft, editing ? 'PATCH' : 'POST');
      window.dispatchEvent(new Event('customers-updated'));
      setOpen(false); setSuccess(editing ? 'Customer updated successfully.' : 'Customer added successfully.'); directory.reload();
    } catch (error) {setError(message(error));} finally {setBusy(false);}
  }
  const set = (key: keyof typeof empty, value: string) => setDraft(previous => ({...previous, [key]: value}));
  function choice(label: string, value: string, onChange: (value: string) => void, choices: string[], all = false) {
    return <label className="block text-xs">{label}<select aria-label={label} className={inputBaseClass} value={value} onChange={event => onChange(event.target.value)}>{all && <option value="all">All</option>}{choices.map(value => <option key={value}>{value}</option>)}</select></label>;
  }
  return <div className="space-y-4">
    <PageHeader title="Customers" description="Customer contacts and delivery details, shared across your organization." actions={<Button size="sm" disabled={!branches.length || workspace.loading} onClick={add}>Add Customer</Button>} />
    <Notice error={workspace.error} />
    {!open && <Notice error={error} />}
    {success && <p role="status" className="p-3 rounded bg-green-50 text-green-800">{success}</p>}
    {!workspace.loading && !branches.length && !workspace.error && <p className="text-sm text-slate-600">Create a branch before adding customers.</p>}
    <div className="flex flex-wrap gap-3 items-end">
      <TextField label="Search customers" value={filters.search} onChange={value => filter('search', value)} />
      {branches.length > 1 && effectiveBranchId === 'all' && <SelectField label="Branch" value={filters.branch} onChange={value => filter('branch', value)} options={branches} />}
      {choice('Customer type', filters.customer_type, value => filter('customer_type', value), customerTypes, true)}
      {choice('Status', filters.status, value => filter('status', value), ['Active', 'Inactive'], true)}
      <Button size="sm" variant="secondary" onClick={() => {setFilters({search: '', branch: 'all', status: 'all', customer_type: 'all'}); setPage(1);}}>Clear filters</Button>
      <Button size="sm" variant="secondary" onClick={directory.reload}>Refresh</Button>
    </div>
    <LiveTable rows={directory.data.results} loading={directory.loading} error={directory.error} columns={[
      {label: 'Customer', cell: customer => <><button type="button" className="font-medium text-blue-900 hover:underline text-left" onClick={() => setViewing(customer)}>{customer.name}</button>{customer.company && <div className="text-xs text-slate-500">{customer.company}</div>}</>},
      {label: 'Mobile', cell: customer => <a href={`tel:+977${customer.mobile}`} className="tabular-nums">{customer.mobile}</a>},
      {label: 'Type', cell: customer => customer.customer_type},
      {label: 'Address', cell: customer => customer.address || '-'},
      {label: 'Branch', cell: customer => customer.branch.name},
      {label: 'Status', cell: customer => <StatusBadge status={customer.status} />},
      {label: 'Actions', cell: customer => <div className="flex gap-1"><Button size="sm" variant="ghost" onClick={() => setViewing(customer)}>View</Button><Button size="sm" variant="ghost" onClick={() => edit(customer)}>Edit</Button></div>},
    ]} />
    <ServerPagination data={directory.data} setPage={setPage} setSize={value => {setSize(value); setPage(1);}} />
    <Modal open={open} onClose={() => !busy && setOpen(false)} title={editing ? 'Edit Customer' : 'Add Customer'} maxWidthClass="max-w-2xl">
      <form onSubmit={save} className="space-y-4">
        <Notice error={error} />
        <p className="text-xs text-slate-500">Name, mobile and branch are required. One mobile number identifies one customer across all branches.</p>
        <fieldset disabled={busy} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <TextField label="Customer name" required value={draft.name} onChange={value => set('name', value)} />
          <TextField label="Mobile number" type="tel" required value={draft.mobile} onChange={value => set('mobile', value)} />
          <SelectField label="Branch" value={draft.branch} onChange={value => set('branch', value)} options={branches} all={false} />
          {choice('Customer type', draft.customer_type, value => set('customer_type', value), customerTypes)}
          <TextField label="Company / business (optional)" value={draft.company} onChange={value => set('company', value)} />
          <TextField label="Email (optional)" type="email" value={draft.email} onChange={value => set('email', value)} />
          <div className="sm:col-span-2"><TextField label="Contact / billing address (optional)" value={draft.address} onChange={value => set('address', value)} /></div>
          <div className="sm:col-span-2"><TextField label="Delivery / site address (optional)" value={draft.delivery_address} onChange={value => set('delivery_address', value)} /></div>
          <label className="block text-xs sm:col-span-2">Notes (optional)<textarea aria-label="Notes (optional)" className={textareaBaseClass} rows={3} maxLength={2000} value={draft.notes} onChange={event => set('notes', event.target.value)} placeholder="Useful customer or delivery instructions" /></label>
          {choice('Customer status', draft.status, value => set('status', value), ['Active', 'Inactive'])}
        </fieldset>
        <p className="text-xs text-slate-500">Mobile: 97 or 98 followed by 8 digits; +977 is accepted. Mark a customer inactive to retain their record.</p>
        <div className="flex gap-2"><Button type="submit" disabled={busy}>{busy ? 'Saving...' : editing ? 'Save Changes' : 'Add Customer'}</Button><Button type="button" variant="secondary" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button></div>
      </form>
    </Modal>
    <Modal open={!!viewing} onClose={() => setViewing(null)} title={viewing?.name || 'Customer details'}>
      {viewing && <div className="space-y-4"><dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">{Object.entries({'Mobile': viewing.mobile, 'Customer type': viewing.customer_type, Company: viewing.company, Email: viewing.email, Branch: viewing.branch.name, Status: viewing.status, 'Contact / billing address': viewing.address, 'Delivery / site address': viewing.delivery_address, Notes: viewing.notes, 'Created': new Date(viewing.created_at).toLocaleDateString()}).map(([label, value]) => <div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="text-sm whitespace-pre-wrap break-words">{value || '-'}</dd></div>)}</dl><Button size="sm" onClick={() => edit(viewing)}>Edit Customer</Button></div>}
    </Modal>
  </div>;
}
