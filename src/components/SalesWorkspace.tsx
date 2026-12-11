import {MultiSelect} from './ui/MultiSelect';
import {ProductCategorySelect} from './ProductCategorySelect';
import React, {useEffect, useRef, useState} from 'react';
import {Directory, get, mutate, Option} from '../api/workspace';
import {useWorkspace} from '../context/WorkspaceContext';
import {useApp} from '../context/AppContext';
import {Button} from './ui/Button';
import {Drawer} from './ui/Drawer';
import {inputBaseClass, textareaBaseClass} from './ui/FormControls';
import {Notice, message, TextField, SelectField, useDirectory, LiveTable, ServerPagination, FilterCard, filterControlClass} from './WorkspaceUI';

export interface SalesCustomer {id: number; name: string; mobile: string}
export interface SalesInquiry {id: number; customer_id: number; customer_name: string; customer_mobile: string; status: string; requirements: string}
interface SaleRow {id: number; customer: SalesCustomer; inquiry: {id: number; status: string; requirements: string} | null; branch: Option; employee: Option | null; employees?: Option[]; categories?: Option[]; date: string; reference: string; amount: string; notes: string; recorded_by: string; created_at: string}
function today() {const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;}

export function RecordSale({customer: initialCustomer = null, inquiry: initialInquiry = null, onClose, onSaved}: {
  customer?: SalesCustomer | null; inquiry?: SalesInquiry | null; onClose: () => void; onSaved: (linked: boolean) => void;
}) {
  const workspace = useWorkspace(); const {effectiveBranchId} = useApp();
  const branches = (workspace.data?.branches || []).filter(branch => branch.status !== 'Inactive');
  const [customer, setCustomer] = useState<SalesCustomer | null>(() => initialInquiry ? {id: initialInquiry.customer_id, name: initialInquiry.customer_name, mobile: initialInquiry.customer_mobile} : initialCustomer);
  const [inquiry, setInquiry] = useState(initialInquiry ? String(initialInquiry.id) : '');
  const [query, setQuery] = useState(''); const [matches, setMatches] = useState<SalesCustomer[]>([]);
  const [inquiries, setInquiries] = useState<SalesInquiry[]>(initialInquiry ? [initialInquiry] : []);
  const [draft, setDraft] = useState({branch: branches.length === 1 ? String(branches[0].id) : effectiveBranchId !== 'all' ? effectiveBranchId : '', employees: [] as number[], categories: [] as number[], date: today(), reference: '', amount: '', notes: ''});
  const [categoryBusy,setCategoryBusy]=useState(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const [lookupError, setLookupError] = useState(''); const [loading, setLoading] = useState(false); const [retry, setRetry] = useState(0);
  const [inquiryLoading, setInquiryLoading] = useState(false); const [inquiryError, setInquiryError] = useState('');
  const request = useRef({id: crypto.randomUUID(), payload: ''});
  useEffect(() => {
    if (customer) return;
    const controller = new AbortController(); setLoading(true); setLookupError('');
    get<Directory<SalesCustomer>>('customers', {status: 'Active', search: query, page_size: 15}, controller.signal)
      .then(data => {if (!controller.signal.aborted) {setMatches(data.results); setLoading(false);}})
      .catch(error => {if (!controller.signal.aborted) {setLookupError(message(error)); setMatches([]); setLoading(false);}});
    return () => controller.abort();
  }, [customer, query, retry]);
  useEffect(() => {
    if (!customer || initialInquiry) return;
    const controller = new AbortController(); setInquiryLoading(true); setInquiryError('');
    async function load() {
      try {
        const all: SalesInquiry[] = []; let page = 1; let pages = 1;
        do {const data = await get<Directory<SalesInquiry>>('inquiries', {customer: customer!.id, page, page_size: 100}, controller.signal); all.push(...data.results); pages = data.total_pages; page += 1;} while (page <= pages && !controller.signal.aborted);
        if (!controller.signal.aborted) {setInquiries(all); setInquiryLoading(false);}
      } catch (error) {if (!controller.signal.aborted) {setInquiryError(message(error)); setInquiryLoading(false);}}
    }
    void load(); return () => controller.abort();
  }, [customer, initialInquiry, retry]);
  const employees = (workspace.data?.employees || []).filter(employee => String(employee.branch_id) === draft.branch && employee.status === 'Active');
  function set(key: keyof typeof draft, value: string) {setDraft(previous => ({...previous, [key]: value, ...(key === 'branch' ? {employees: []} : {})}));}
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (busy || categoryBusy) return; setError('');
    if (!customer) {setError('Select a customer before recording the sale.'); return;}
    if (!inquiry) {setError('Choose the related inquiry or select Direct purchase.'); return;}
    if (inquiryError) {setError('Load the customer inquiries before saving. Use Retry inquiries.'); return;}
    const payload = {...draft, customer: customer.id, inquiry: inquiry === 'direct' ? null : inquiry}; const key = JSON.stringify(payload);
    if (request.current.payload && request.current.payload !== key) request.current.id = crypto.randomUUID();
    request.current.payload = key; setBusy(true);
    try {await mutate('sales', {...payload, request_id: request.current.id}); window.dispatchEvent(new Event('sales-updated')); onSaved(inquiry !== 'direct');}
    catch (error) {setError(message(error));} finally {setBusy(false);}
  }
  return <Drawer open onClose={() => !busy && !categoryBusy && onClose()} title="Record Sale" widthClass="max-w-2xl"><form onSubmit={save} className="space-y-5"><Notice error={error} />
    <fieldset disabled={busy || categoryBusy} className="space-y-4">
      {customer ? <div className="text-sm p-3 border rounded space-y-2"><div><strong>{customer.name}</strong><div>{customer.mobile}</div></div>{!initialCustomer && !initialInquiry && <Button size="sm" onClick={() => {setCustomer(null); setInquiry(''); setInquiries([]);}}>Change customer</Button>}</div> : <div className="space-y-2"><TextField label="Find sale customer" value={query} onChange={setQuery} /><Notice error={lookupError} />{lookupError && <Button onClick={() => setRetry(value => value + 1)}>Retry customer search</Button>}{loading ? <p role="status">Searching customers...</p> : <div className="max-h-40 overflow-auto border rounded">{matches.map(item => <button type="button" key={item.id} className="block w-full p-2 text-left text-sm hover:bg-slate-50" onClick={() => setCustomer(item)}>{item.name} · {item.mobile}</button>)}{!matches.length && !lookupError && <p className="p-3 text-sm">No matching active customers. Register the customer in Customers first.</p>}</div>}</div>}
      {initialInquiry ? <p className="text-sm">Linked inquiry #{initialInquiry.id}: {initialInquiry.requirements}</p> : customer && <div><label className="block text-xs">Related inquiry<select aria-label="Related inquiry" required className={inputBaseClass} value={inquiry} onChange={event => setInquiry(event.target.value)} disabled={inquiryLoading}><option value="">Choose inquiry or direct purchase...</option><option value="direct">Direct purchase — no inquiry</option>{inquiries.map(item => <option key={item.id} value={item.id}>#{item.id} · {item.status} · {item.requirements}</option>)}</select></label>{inquiryLoading && <p role="status" className="text-xs">Loading customer inquiries...</p>}<Notice error={inquiryError} />{inquiryError && <Button size="sm" onClick={() => setRetry(value => value + 1)}>Retry inquiries</Button>}</div>}
      <div className="grid sm:grid-cols-2 gap-4"><SelectField label="Selling branch" value={draft.branch} options={branches} all={false} onChange={value => set('branch', value)} />
        <TextField label="Sale date" required type="date" value={draft.date} onChange={value => set('date', value)} />
        <TextField label="External invoice / reference" required value={draft.reference} onChange={value => set('reference', value)} />
        <TextField label="Sale amount NPR" required value={draft.amount} onChange={value => set('amount', value)} />
        <MultiSelect label="Responsible employees" value={draft.employees} options={employees} onChange={employees=>setDraft(previous=>({...previous,employees}))}/>
        <ProductCategorySelect value={draft.categories} onChange={categories=>setDraft(previous=>({...previous,categories}))} onBusyChange={setCategoryBusy}/>
      </div>
      <label className="block text-xs">Sale notes (optional)<textarea aria-label="Sale notes (optional)" rows={2} maxLength={2000} className={textareaBaseClass} value={draft.notes} onChange={event => set('notes', event.target.value)} /></label>
    </fieldset>
    <p className="text-xs text-slate-500">{inquiry && inquiry !== 'direct' ? 'Saving links this purchase to the selected inquiry and marks it Won. Existing follow-ups remain active for review.' : 'A direct purchase does not convert any inquiry.'} This records a sales summary; it does not create an invoice or change stock. SMS follows the configured event rules.</p>
    <div className="flex gap-2 pt-3 border-t border-slate-200"><Button type="submit" variant="primary" disabled={busy || categoryBusy || inquiryLoading || !!inquiryError}>{busy ? 'Saving...' : 'Save Sale'}</Button><Button disabled={busy || categoryBusy} onClick={onClose}>Cancel</Button></div>
  </form></Drawer>;
}

export function SalesHistory({customerId, inquiryId, onCustomer}: {customerId?: number; inquiryId?: number; onCustomer?: (id: number, showInquiry?: boolean) => void}) {
  const workspace = useWorkspace();
  const [filters, setFilters] = useState({search: '', branch: 'all', from: '', to: '',employee:'',category:''}); const [page, setPage] = useState(1); const [size, setSize] = useState(15);
  const [revision, setRevision] = useState(0);
  useEffect(() => {const refresh = () => setRevision(value => value + 1); window.addEventListener('sales-updated', refresh); return () => window.removeEventListener('sales-updated', refresh);}, []);
  const directory = useDirectory<SaleRow>('sales', {...filters, page, page_size: size, revision, ...(customerId ? {customer: customerId} : {}), ...(inquiryId ? {inquiry: inquiryId} : {})});
  const [viewing, setViewing] = useState<SaleRow | null>(null);
  const [categoryOptions,setCategoryOptions]=useState<Option[]>([]);
  useEffect(()=>{let active=true;get<{results:Option[]}>('product-categories').then(data=>{if(active)setCategoryOptions(data.results)}).catch(()=>{});return()=>{active=false}},[]);
  const branches = workspace.data?.customer_branches || workspace.data?.branches || [];
  function filter(key: keyof typeof filters, value: string) {setFilters(previous => ({...previous, [key]: value})); setPage(1);}
  return <div className="space-y-3"><FilterCard><label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700"><span className="whitespace-nowrap font-medium text-slate-600">Search sales:</span><input aria-label="Search sales" className={filterControlClass} value={filters.search} onChange={event => filter('search', event.target.value)} /></label>{branches.length > 1 && <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700"><span className="whitespace-nowrap font-medium text-slate-600">Selling branch filter:</span><select aria-label="Selling branch filter" className={filterControlClass} value={filters.branch} onChange={event => filter('branch', event.target.value)}><option value="all">All selling branch filter</option>{branches.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}</select></label>}<label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700"><span className="whitespace-nowrap font-medium text-slate-600">Sales from:</span><input aria-label="Sales from" type="date" className={filterControlClass} value={filters.from} onChange={event => filter('from', event.target.value)} /></label><label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700"><span className="whitespace-nowrap font-medium text-slate-600">Sales to:</span><input aria-label="Sales to" type="date" className={filterControlClass} value={filters.to} onChange={event => filter('to', event.target.value)} /></label><div className="inline-flex items-center gap-2 ml-auto"><Button size="sm" variant="secondary" onClick={() => {setFilters({search: '', branch: 'all', from: '', to: '',employee:'',category:''}); setPage(1);}} className="!bg-slate-600 !text-white !border-slate-600 hover:!bg-slate-700">Clear sales filters</Button><Button size="sm" variant="secondary" onClick={directory.reload}>Refresh sales</Button></div></FilterCard>
    <FilterCard><label className="text-xs">Sale employee<select aria-label="Sale employee" className={filterControlClass} value={filters.employee} onChange={e=>filter('employee',e.target.value)}><option value="">All employees</option>{workspace.data?.employees.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select></label><label className="text-xs">Sale product/category<select aria-label="Sale product/category" className={filterControlClass} value={filters.category} onChange={e=>filter('category',e.target.value)}><option value="">All categories</option>{categoryOptions.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label></FilterCard>
    <LiveTable rows={directory.data.results} loading={directory.loading} error={directory.error} columns={[
      {label: 'Sale', cell: row => <><strong>{row.reference}</strong><div className="text-xs text-slate-500">{row.date} · #{row.id}</div></>},
      {label: 'Customer', cell: row => <>{onCustomer ? <button type="button" className="text-blue-900 hover:underline" onClick={() => onCustomer(row.customer.id)}>{row.customer.name}</button> : row.customer.name}<div className="text-xs text-slate-500">{row.customer.mobile}</div></>},
      {label: 'Amount', cell: row => `NPR ${row.amount}`},
      {label: 'Inquiry', cell: row => row.inquiry ? onCustomer ? <button type="button" className="text-blue-900 hover:underline" onClick={() => onCustomer(row.customer.id, true)}>#{row.inquiry.id} · {row.inquiry.status}</button> : `#${row.inquiry.id} · ${row.inquiry.status}` : 'Direct purchase'},
      {label: 'Branch / responsibility', cell: row => <>{row.branch.name}<div className="text-xs text-slate-500">{row.employees?.length ? row.employees.map(e=>e.name).join(', ') : row.employee?.name || 'Unassigned'} · Recorded by {row.recorded_by}</div></>},
      {label: 'Products / categories', cell: row => row.categories?.map(c=>c.name).join(', ') || '-'},
      {label: 'Actions', cell: row => <Button size="sm" onClick={() => setViewing(row)}>View Sale</Button>},
    ]} /><ServerPagination data={directory.data} setPage={setPage} setSize={value => {setSize(value); setPage(1);}} />
    {viewing && <Drawer open onClose={() => setViewing(null)} title={`Sale ${viewing.reference}`} widthClass="max-w-xl"><dl className="record-facts grid grid-cols-1 sm:grid-cols-2 gap-4">{Object.entries({Customer: viewing.customer.name, Mobile: viewing.customer.mobile, Amount: `NPR ${viewing.amount}`, Date: viewing.date, Branch: viewing.branch.name, Inquiry: viewing.inquiry ? `#${viewing.inquiry.id} · ${viewing.inquiry.requirements}` : 'Direct purchase', Employees: viewing.employees?.length ? viewing.employees.map(e=>e.name).join(', ') : viewing.employee?.name || 'Unassigned', 'Products / categories': viewing.categories?.map(c=>c.name).join(', ') || '-', 'Recorded by': viewing.recorded_by, Notes: viewing.notes || '-'}).map(([label, value]) => <div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="text-sm whitespace-pre-wrap break-words">{value}</dd></div>)}</dl></Drawer>}
  </div>;
}
