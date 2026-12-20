import {ClientFollowUpImport,ClientContact} from '../components/ClientFollowUpRecords';
import {MapLink} from '../components/MapLink';
import {isLocationLabel} from '../utils/mapLocations';
import {LinkedCustomForms} from './CustomFormEntry';
import {useRoute,visitUrl} from '../navigation';
import React, {useEffect, useState} from 'react';
import {useWorkspace} from '../context/WorkspaceContext';
import {useApp} from '../context/AppContext';
import {get, mutate} from '../api/workspace';
import {PageHeader} from '../components/ui/PageHeader';
import {Button} from '../components/ui/Button';
import {Drawer} from '../components/ui/Drawer';
import {StatusBadge} from '../components/ui/StatusBadge';
import {RecordSale, SalesHistory} from '../components/SalesWorkspace';
import {FollowUps} from '../components/FollowUps';
import {InquiryRegistration} from '../components/InquiryRegistration';
import {InquiryList, ActivityHistory} from '../components/CustomerHistory';
import {CustomerTypeInput} from '../components/ui/CustomerTypeInput';
import {inputBaseClass, textareaBaseClass} from '../components/ui/FormControls';
import {useDirectory, Notice, message, LiveTable, ServerPagination, TextField, SelectField, FilterCard, filterControlClass} from '../components/WorkspaceUI';

const empty = {name: '', mobile: '', branch: '', customer_type: 'Homeowner', company: '', email: '', address: '', delivery_address: '', notes: '', status: 'Active'};
interface CustomerRecord extends Omit<typeof empty, 'branch'> {
  id: number; branch: {id: number; name: string}; created_at: string; updated_at: string;
  contact_people?:ClientContact[]; can_edit: boolean; projects?: {id:number;name:string;status:string;stage:string|null;estimated_value:string|null}[];
}
export function CustomersPage() {
  const workspace = useWorkspace();
  const [tab, setTab] = useState<'customers' | 'inquiries' | 'followups'>('customers');
  const [profileTab, setProfileTab] = useState<'overview' | 'inquiries' | 'activities' | 'followups' | 'sales'>('overview');
  const [saleCustomer, setSaleCustomer] = useState<CustomerRecord | null>(null);
  const [inquiryOpen, setInquiryOpen] = useState(false);
  const [inquiryCustomer, setInquiryCustomer] = useState<CustomerRecord | null>(null);
  const [inquiryRevision, setInquiryRevision] = useState(0);
  const [customerTypes, setCustomerTypes] = useState<string[]>([]);
  const [typeError, setTypeError] = useState('');
  const [typeRevision, setTypeRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    get<{results: string[]}>('customer-types', {}, controller.signal)
      .then(data => {if (!controller.signal.aborted) {setCustomerTypes(data.results); setTypeError('');}})
      .catch(error => {if (!controller.signal.aborted) setTypeError(message(error));});
    return () => controller.abort();
  }, [typeRevision]);
  async function createType(name: string) {
    const created = await mutate<{name: string}>('customer-types', {name});
    setCustomerTypes(previous => [...new Set([...previous, created.name])].sort((a, b) => a.localeCompare(b)));
    return created.name;
  }
  const {effectiveBranchId, selectedCustomerId, setSelectedCustomerId, activeSubTab, navigate} = useApp();
  useEffect(() => {
    if (selectedCustomerId) return;
    if (activeSubTab === 'inquiries') setTab('inquiries');
    else if (activeSubTab === 'followups' || activeSubTab === 'overdue') setTab('followups');
    else setTab('customers');
  }, [activeSubTab, selectedCustomerId]);
  const [filters, setFilters] = useState({search: '', branch: 'all', status: 'all', customer_type: 'all', from:'',to:''});
  const [page, setPage] = useState(1); const [size, setSize] = useState(15);
  const directory = useDirectory<CustomerRecord>('customers', {...filters, page, page_size: size});
  const [draft, setDraft] = useState(empty);
  const [editing, setEditing] = useState<CustomerRecord | null>(null);
  const [viewing, setViewing] = useState<CustomerRecord | null>(null);
  const route = useRoute();
  useEffect(() => {if (!route.selectedCustomerId) setViewing(null);}, [route.selectedCustomerId]);
  const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false);
  const [error, setError] = useState(''); const [success, setSuccess] = useState('');
  const branches = workspace.data?.branches || [];
  const customerBranches = workspace.data?.customer_branches || branches;
  useEffect(() => {
    if (!selectedCustomerId) return;
    if (viewing && String(viewing.id) === selectedCustomerId) {
      setProfileTab(['inquiries', 'activities', 'followups', 'sales'].includes(activeSubTab || '') ? activeSubTab as 'inquiries' | 'activities' | 'followups' | 'sales' : 'overview');
      setSelectedCustomerId(null);
      return;
    }
    const controller = new AbortController();
    get<CustomerRecord>(`customers/${selectedCustomerId}`, {}, controller.signal)
      .then(customer => {if (!controller.signal.aborted) {setProfileTab(['inquiries', 'activities', 'followups', 'sales'].includes(activeSubTab || '') ? activeSubTab as 'inquiries' | 'activities' | 'followups' | 'sales' : 'overview'); setViewing(customer); setSelectedCustomerId(null);}})
      .catch(error => {if (!controller.signal.aborted) {setError(message(error)); setSelectedCustomerId(null);}});
    return () => controller.abort();
  }, [selectedCustomerId, setSelectedCustomerId, activeSubTab]);
  function filter(key: keyof typeof filters, value: string) {setFilters(previous => ({...previous, [key]: value})); setPage(1);}
  function add() {
    setDraft({...empty, branch: branches.length === 1 ? String(branches[0].id) : effectiveBranchId !== 'all' ? effectiveBranchId : branches.some(branch => String(branch.id) === filters.branch) ? filters.branch : ''});
    setEditing(null); setError(''); setSuccess(''); setOpen(true);
  }
  function edit(customer: CustomerRecord) {
    setDraft({...customer, branch: String(customer.branch.id)}); setEditing(customer); setViewing(null); setError(''); setSuccess(''); setOpen(true);
  }
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (busy) return;
    if (!draft.customer_type) {setError('Select a customer type or use Add custom type before saving.'); return;}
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
    <PageHeader title="Customers" description="Customer contacts and delivery details, shared across your organization." actions={<>{tab==='customers'&&workspace.data?.permissions?.manage_employees&&<ClientFollowUpImport onSaved={directory.reload}/>}<Button size="sm" variant="primary" disabled={!branches.length || workspace.loading} onClick={() => {setInquiryCustomer(null); setInquiryOpen(true);}}>Record Inquiry</Button><Button size="sm" disabled={!branches.length || workspace.loading} onClick={add}>Add Customer</Button></>} />
    <Notice error={workspace.error} />
    {typeError && <div><Notice error={`Unable to load customer types: ${typeError}`} /><Button size="sm" variant="secondary" onClick={() => setTypeRevision(value => value + 1)}>Retry customer types</Button></div>}
    {!open && <Notice error={error} />}
    {success && <p role="status" className="p-3 rounded bg-green-50 text-green-800">{success}</p>}
    {!workspace.loading && !branches.length && !workspace.error && <p className="text-sm text-slate-600">Create a branch before adding customers.</p>}
    <div className="flex gap-2"><Button variant={tab === 'customers' ? 'primary' : 'secondary'} onClick={() => navigate('customers')}>Customer directory</Button><Button variant={tab === 'inquiries' ? 'primary' : 'secondary'} onClick={() => navigate('customers', 'inquiries')}>Inquiries</Button><Button variant={tab === 'followups' ? 'primary' : 'secondary'} onClick={() => navigate('customers', 'followups')}>Follow-ups</Button></div>
    {tab === 'followups' && <FollowUps key={activeSubTab} initialStatus={activeSubTab === 'overdue' ? 'Overdue' : 'Pending'} />}
    {tab === 'inquiries' && <InquiryList revision={inquiryRevision} />}
    {tab === 'customers' && <>
    <FilterCard summary={<span><strong className="font-semibold text-[#0F172A]">Total Customers:</strong> {directory.data.count}</span>}>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">Search customers:</span>
        <input aria-label="Search customers" className={filterControlClass} value={filters.search} onChange={event => filter('search', event.target.value)} />
      </label>
      {customerBranches.length > 1 && (
        <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
          <span className="whitespace-nowrap font-medium text-slate-600">Customer branch:</span>
          <select aria-label="Customer branch" className={filterControlClass} value={filters.branch} onChange={event => filter('branch', event.target.value)}>
            <option value="all">All customer branch</option>
            {customerBranches.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
          </select>
        </label>
      )}
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">Customer type:</span>
        <select aria-label="Customer type" className={filterControlClass} value={filters.customer_type} onChange={event => filter('customer_type', event.target.value)}>
          <option value="all">All</option>
          {customerTypes.map(value => <option key={value}>{value}</option>)}
        </select>
      </label>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="whitespace-nowrap font-medium text-slate-600">Status:</span>
        <select aria-label="Status" className={filterControlClass} value={filters.status} onChange={event => filter('status', event.target.value)}>
          <option value="all">All</option>
          {['Active', 'Inactive'].map(value => <option key={value}>{value}</option>)}
        </select>
      </label>
      <div className="inline-flex items-center gap-2 ml-auto">
        <Button size="sm" variant="secondary" onClick={() => {setFilters({search: '', branch: 'all', status: 'all', customer_type: 'all', from:'',to:''}); setPage(1);}} className="!bg-slate-600 !text-white !border-slate-600 hover:!bg-slate-700">Clear filters</Button>
        <Button size="sm" variant="secondary" onClick={directory.reload}>Refresh</Button>
      </div>
    </FilterCard>
    <FilterCard><label className="text-xs">Registered from<input aria-label="Customer registered from" type="date" className={filterControlClass} value={filters.from} onChange={e=>filter('from',e.target.value)}/></label><label className="text-xs">Registered to<input aria-label="Customer registered to" type="date" className={filterControlClass} value={filters.to} onChange={e=>filter('to',e.target.value)}/></label></FilterCard>
    <LiveTable rows={directory.data.results} loading={directory.loading} error={directory.error} columns={[
      {label: 'Customer', cell: customer => <><button type="button" className="font-medium text-blue-900 hover:underline text-left" onClick={() => {setProfileTab('overview'); setViewing(customer); navigate('customers', undefined, String(customer.id));}}>{customer.name}</button>{customer.company && <div className="text-xs text-slate-500">{customer.company}</div>}</>},
      {label: 'Mobile', cell: customer => <a href={`tel:+977${customer.mobile}`} className="tabular-nums">{customer.mobile}</a>},
      {label: 'Type', cell: customer => customer.customer_type},
      {label: 'Address', cell: customer => <MapLink value={customer.address}/>},
      {label: 'Email', cell: customer => customer.email || '-'},
      {label: 'Site / delivery address', cell: customer => <MapLink value={customer.delivery_address}/>},
      {label: 'Notes', cell: customer => customer.notes || '-'},
      {label: 'Registered', cell: customer => new Date(customer.created_at).toLocaleDateString()},
      {label: 'Branch', cell: customer => customer.branch.name},
      {label: 'Status', cell: customer => <StatusBadge status={customer.status} />},
      {label: 'Actions', cell: customer => <div className="flex gap-1"><Button size="sm" variant="ghost" onClick={() => {setProfileTab('overview'); setViewing(customer); navigate('customers', undefined, String(customer.id));}}>View</Button>{customer.can_edit && <Button size="sm" variant="ghost" onClick={() => edit(customer)}>Edit</Button>}</div>},
    ]} />
    <ServerPagination data={directory.data} setPage={setPage} setSize={value => {setSize(value); setPage(1);}} />
    </>}
    {saleCustomer && <RecordSale customer={saleCustomer} onClose={() => setSaleCustomer(null)} onSaved={linked => {setSaleCustomer(null); setSuccess(linked ? 'Sale saved. Linked inquiry is Won.' : 'Direct sale saved.'); directory.reload();}} />}
    <InquiryRegistration open={inquiryOpen} customer={inquiryCustomer} defaultBranch={branches.length === 1 ? String(branches[0].id) : effectiveBranchId !== 'all' ? effectiveBranchId : ''} types={customerTypes} createType={createType} onClose={() => setInquiryOpen(false)} onSaved={() => {setInquiryOpen(false); setSuccess('Inquiry and initial interaction saved successfully.'); setInquiryRevision(value => value + 1); directory.reload(); window.dispatchEvent(new Event('customers-updated'));}} />
    <Drawer open={open} onClose={() => !busy && setOpen(false)} title={editing ? 'Edit Customer' : 'Add Customer'} widthClass="max-w-2xl">
      <form onSubmit={save} className="space-y-5">
        <Notice error={error} />
        <p className="text-xs text-slate-500">Name, mobile and branch are required. One mobile number identifies one customer across all branches.</p>
        <fieldset disabled={busy} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <TextField label="Customer name" required value={draft.name} onChange={value => set('name', value)} />
          <TextField label="Mobile number" type="tel" required value={draft.mobile} onChange={value => set('mobile', value)} />
          <SelectField label="Branch" value={draft.branch} onChange={value => set('branch', value)} options={branches} all={false} />
          <CustomerTypeInput value={draft.customer_type} options={customerTypes} onChange={value => set('customer_type', value)} onCreate={createType} />
          <TextField label="Company / business (optional)" value={draft.company} onChange={value => set('company', value)} />
          <TextField label="Email (optional)" type="email" value={draft.email} onChange={value => set('email', value)} />
          <div className="sm:col-span-2"><TextField label="Contact / billing address (optional)" value={draft.address} onChange={value => set('address', value)} /></div>
          <div className="sm:col-span-2"><TextField label="Delivery / site address (optional)" value={draft.delivery_address} onChange={value => set('delivery_address', value)} /></div>
          <label className="block text-xs sm:col-span-2">Notes (optional)<textarea aria-label="Notes (optional)" className={textareaBaseClass} rows={3} maxLength={2000} value={draft.notes} onChange={event => set('notes', event.target.value)} placeholder="Useful customer or delivery instructions" /></label>
          {choice('Customer status', draft.status, value => set('status', value), ['Active', 'Inactive'])}
        </fieldset>
        <p className="text-xs text-slate-500">Mobile: 97 or 98 followed by 8 digits; +977 is accepted. Mark a customer inactive to retain their record.</p>
        <div className="flex gap-2 pt-3 border-t border-slate-200"><Button type="submit" variant="primary" disabled={busy}>{busy ? 'Saving...' : editing ? 'Save Changes' : 'Add Customer'}</Button><Button type="button" variant="secondary" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button></div>
      </form>
    </Drawer>
    <Drawer open={!!viewing} onClose={() => {setViewing(null); navigate('customers');}} title={viewing?.name || 'Customer details'} widthClass="max-w-4xl">
      {viewing && <div className="space-y-4"><LinkedCustomForms target="customer" record={viewing.id} branch={viewing.branch.id}/><Button onClick={()=>visitUrl(`/work?customer=${viewing.id}`)}>Plan site visit / work</Button><div className="flex gap-2 flex-wrap">{(['overview', 'inquiries', 'activities', 'followups', 'sales'] as const).map(value => <Button key={value} size="sm" variant={profileTab === value ? 'primary' : 'secondary'} onClick={() => navigate('customers', value, String(viewing.id))}>{value === 'overview' ? 'Overview' : value === 'inquiries' ? 'Inquiries' : value === 'followups' ? 'Follow-ups' : value === 'sales' ? 'Sales History' : 'Activity History'}</Button>)}{viewing.status === 'Active' && <Button size="sm" onClick={() => {setSaleCustomer(viewing); setViewing(null);}}>Record Sale</Button>}<Button size="sm" onClick={() => {setInquiryCustomer(viewing); setViewing(null); setInquiryOpen(true);}}>Record Inquiry</Button></div>{profileTab === 'inquiries' && <InquiryList customerId={viewing.id} />}{profileTab === 'sales' && <SalesHistory customerId={viewing.id} />}{profileTab === 'followups' && <FollowUps customerId={viewing.id} />}{profileTab === 'activities' && <ActivityHistory customerId={viewing.id} canRecord={viewing.status === 'Active' && branches.some(branch => branch.status !== 'Inactive')} />}{profileTab === 'overview' && <>{Boolean(viewing.contact_people?.length)&&<section className="space-y-2"><h3 className="text-sm font-semibold">Contact people</h3>{viewing.contact_people?.map((person,index)=><article key={index} className="rounded border p-3 text-sm"><strong>{person.name}</strong><p>{person.role}</p><p className="whitespace-pre-wrap">{person.company}</p><p>{person.phone_numbers.join(', ')||'No individual phone supplied'}</p><p>{person.address}</p></article>)}</section>}<dl className="record-facts grid grid-cols-1 sm:grid-cols-2 gap-4">{Object.entries({'Mobile': viewing.mobile, 'Customer type': viewing.customer_type, Company: viewing.company, Email: viewing.email, Branch: viewing.branch.name, Status: viewing.status, 'Contact / billing address': viewing.address, 'Delivery / site address': viewing.delivery_address, Notes: viewing.notes, 'Created': new Date(viewing.created_at).toLocaleDateString()}).map(([label, value]) => <div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="text-sm whitespace-pre-wrap break-words">{isLocationLabel(label)?<MapLink value={String(value||'')}/>:value || '-'}</dd></div>)}</dl>{viewing.can_edit ? <Button size="sm" onClick={() => edit(viewing)}>Edit Customer</Button> : <p className="text-xs text-slate-500">Shared customer. Contact the registering branch or organization owner to update these details.</p>}</>}</div>}
    </Drawer>
  </div>;
}
