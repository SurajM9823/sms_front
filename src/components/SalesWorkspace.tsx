import {readBillFilters,writeSalesFilter,resetSalesFilters} from './salesFilters';
import {ItemSalesReport} from './ItemSalesReport';
import {dayKey} from './calendarDates';
import {useRoute,visitUrl} from '../navigation';
import {LinkedCustomForms} from '../pages/CustomFormEntry';
import {MultiSelect} from './ui/MultiSelect';
import {InventoryBillEditor} from './InventoryBillEditor';
import {InventoryLineInput} from './billing';
import {ProductCategorySelect, SaleItemInput} from './ProductCategorySelect';
import React, {useEffect, useRef, useState} from 'react';
import {Directory, exportRecords, get, mutate, Option} from '../api/workspace';
import {API_BASE, csrfToken} from '../api/auth';
import {useWorkspace} from '../context/WorkspaceContext';
import {useApp} from '../context/AppContext';
import {Button} from './ui/Button';
import {Drawer} from './ui/Drawer';
import {inputBaseClass, textareaBaseClass} from './ui/FormControls';
import {Notice, message, TextField, SelectField, useDirectory, LiveTable, ServerPagination, FilterCard, filterControlClass} from './WorkspaceUI';

export interface SalesCustomer {id: number; name: string; mobile: string}
export interface SalesInquiry {id: number; customer_id: number; customer_name: string; customer_mobile: string; status: string; requirements: string}
interface SaleChangeRow {id:number;action:'corrected'|'voided';reason:string;before:Record<string,unknown>;after:Record<string,unknown>;actor:string;created_at:string}
interface SaleItemRecord {category_id:number;name:string;quantity:string;unit:string;product_id?:number;unit_price?:string;sku?:string;gross_amount?:string;discount_type?:string;discount_value?:string;discount_amount?:string;bill_discount_share?:string;line_total?:string}
interface SaleRow {is_inventory?:boolean;version?:number;subtotal?:string;item_discount_total?:string;discount_type?:string;discount_value?:string;bill_discount_amount?:string;id: number; customer: SalesCustomer; inquiry: {id: number; status: string; requirements: string} | null; branch: Option; employee: Option | null; employees?: Option[]; categories?: Option[]; items?:SaleItemRecord[]; date: string; reference: string; amount: string; notes: string; recorded_by: string; created_at: string;is_voided?:boolean;voided_at?:string|null;voided_by?:string|null;void_reason?:string;can_correct?:boolean;can_void?:boolean;changes?:SaleChangeRow[]}
function today(){return dayKey();}

export function RecordSale({customer: initialCustomer = null, inquiry: initialInquiry = null, onClose, onSaved}: {
  customer?: SalesCustomer | null; inquiry?: SalesInquiry | null; onClose: () => void; onSaved: (linked: boolean) => void;
}) {
  const workspace = useWorkspace(); const {effectiveBranchId} = useApp();
  const branches = (workspace.data?.branches || []).filter(branch => branch.status !== 'Inactive');
  const [customer, setCustomer] = useState<SalesCustomer | null>(() => initialInquiry ? {id: initialInquiry.customer_id, name: initialInquiry.customer_name, mobile: initialInquiry.customer_mobile} : initialCustomer);
  const [inquiry, setInquiry] = useState(initialInquiry ? String(initialInquiry.id) : '');
  const [query, setQuery] = useState(''); const [matches, setMatches] = useState<SalesCustomer[]>([]);
  const [inquiries, setInquiries] = useState<SalesInquiry[]>(initialInquiry ? [initialInquiry] : []);
  const [draft, setDraft] = useState({branch: branches.length === 1 ? String(branches[0].id) : effectiveBranchId !== 'all' ? effectiveBranchId : '', employees: [] as number[], categories: [] as number[], items: [] as InventoryLineInput[], discount_type:'none',discount_value:'0', date: today(), reference: '', amount: '', notes: ''});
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
  function set(key: keyof typeof draft, value: string) {setDraft(previous => ({...previous, [key]: value, ...(key === 'branch' ? {employees: [],items:[]} : {})}));}
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (busy || categoryBusy) return; setError('');
    if (!draft.items.length) {setError('Select at least one inventory product.');return;}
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

        <MultiSelect label="Responsible employees" value={draft.employees} options={employees} onChange={employees=>setDraft(previous=>({...previous,employees}))}/>
        <InventoryBillEditor branch={draft.branch} items={draft.items} onChange={items=>setDraft(previous=>({...previous,items}))} discountType={draft.discount_type} discountValue={draft.discount_value} onDiscount={(discount_type,discount_value)=>setDraft(previous=>({...previous,discount_type,discount_value}))} onTotal={amount=>setDraft(previous=>({...previous,amount}))} onBusy={setCategoryBusy}/>
      </div>
      <label className="block text-xs">Sale notes (optional)<textarea aria-label="Sale notes (optional)" rows={2} maxLength={2000} className={textareaBaseClass} value={draft.notes} onChange={event => set('notes', event.target.value)} /></label>
    </fieldset>
    <p className="text-xs text-slate-500">{inquiry && inquiry !== 'direct' ? 'Saving links this purchase to the selected inquiry and marks it Won. Existing follow-ups remain active for review.' : 'A direct purchase does not convert any inquiry.'} Product quantities reduce stock in the selling branch. Totals are recalculated when the bill is saved. SMS follows the configured event rules.</p>
    <div className="flex gap-2 pt-3 border-t border-slate-200"><Button type="submit" variant="primary" disabled={busy || categoryBusy || inquiryLoading || !!inquiryError}>{busy ? 'Saving...' : 'Save Sale'}</Button><Button disabled={busy || categoryBusy} onClick={onClose}>Cancel</Button></div>
  </form></Drawer>;
}

function CorrectSaleForm({sale,onCancel,onSaved}:{sale:SaleRow;onCancel:()=>void;onSaved:(sale:SaleRow)=>void}) {
  const workspace=useWorkspace();
  const [date,setDate]=useState(sale.date),[reference,setReference]=useState(sale.reference),[amount,setAmount]=useState(sale.amount),[notes,setNotes]=useState(sale.notes),[reason,setReason]=useState('');
  const [billItems,setBillItems]=useState<InventoryLineInput[]>((sale.items||[]).filter(item=>item.product_id).map(item=>({product:item.product_id!,quantity:item.quantity,unit_price:item.unit_price||'0',discount_type:item.discount_type||'none',discount_value:item.discount_value||'0',name:item.name,sku:item.sku,unit:item.unit})));
  const [billDiscount,setBillDiscount]=useState({type:sale.discount_type||'none',value:sale.discount_value||'0'});
  const [categories,setCategories]=useState((sale.categories||[]).map(item=>item.id));
  const [employees,setEmployees]=useState((sale.employees||[]).map(employee=>employee.id).length
    ?(sale.employees||[]).map(employee=>employee.id)
    :(sale.employee?[sale.employee.id]:[]));
  const employeeOptions=(workspace.data?.employees||[]).filter(employee=>employee.branch_id===sale.branch.id&&employee.status==='Active');
  const [items,setItems]=useState<SaleItemInput[]>(sale.items?.length
    ?sale.items.map(item=>({category:item.category_id,quantity:item.quantity,unit:item.unit}))
    :(sale.categories||[]).map(item=>({category:item.id,quantity:'1',unit:''})));
  const [busy,setBusy]=useState(false),[categoryBusy,setCategoryBusy]=useState(false),[error,setError]=useState('');
  async function submit(event:React.FormEvent){
    event.preventDefault();if(busy||categoryBusy)return;setBusy(true);setError('');
    try{
      const updated=await mutate<SaleRow>(`sales/${sale.id}/correction`,{
        date,reference,amount,notes,reason,categories,items:sale.is_inventory?billItems:items,
        employees,version:sale.version,discount_type:billDiscount.type,discount_value:billDiscount.value,
      });
      onSaved(updated);
    }catch(cause){setError(message(cause));}finally{setBusy(false);}
  }
  return <form onSubmit={submit} className="space-y-4 rounded-lg border border-amber-200 bg-amber-50/50 p-4">
    <h3 className="font-semibold text-slate-800">Correct sale</h3>
    {!sale.items?.length&&!!sale.categories?.length&&<p className="text-xs text-slate-600">This older sale has no saved quantities. Confirm or update the default quantities before saving.</p>}
    <div className="grid gap-3 sm:grid-cols-2">
      <TextField label="Sale date" required type="date" value={date} onChange={setDate}/>
      <TextField label="Invoice / reference" required value={reference} onChange={setReference}/>
      {!sale.is_inventory&&<TextField label="Sale amount NPR" required value={amount} onChange={setAmount}/>}
    </div>
    <MultiSelect label="Responsible employees" value={employees} options={employeeOptions} onChange={setEmployees}/>
    {sale.is_inventory?<InventoryBillEditor branch={String(sale.branch.id)} items={billItems} onChange={setBillItems} discountType={billDiscount.type} discountValue={billDiscount.value} onDiscount={(type,value)=>setBillDiscount({type,value})} onTotal={setAmount} onBusy={setCategoryBusy}/>:<ProductCategorySelect value={categories} onChange={setCategories} items={items} onItemsChange={setItems} onBusyChange={setCategoryBusy}/>}
    <p className="text-xs text-slate-500">The customer, branch and linked inquiry remain unchanged.</p>
    <label className="block text-xs">Sale notes<textarea rows={2} maxLength={2000} className={textareaBaseClass} value={notes} onChange={event=>setNotes(event.target.value)}/></label>
    <label className="block text-xs">Correction reason<input aria-label="Correction reason" required maxLength={1000} value={reason} onChange={event=>setReason(event.target.value)} className={inputBaseClass}/></label>
    {error&&<Notice error={error}/>}
    <div className="flex gap-2"><Button type="submit" disabled={busy||categoryBusy}>{busy?'Saving...':'Save correction'}</Button><Button variant="secondary" disabled={busy||categoryBusy} onClick={onCancel}>Cancel</Button></div>
  </form>;
}

export function SalesHistory({customerId, inquiryId, onCustomer}: {customerId?: number; inquiryId?: number; onCustomer?: (id: number, showInquiry?: boolean) => void}) {
  useRoute();const salesAddress=window.location.search;const itemLevel=new URLSearchParams(window.location.search).get('sales_view')==='items';
  function setItemLevel(value:boolean){const params=new URLSearchParams(window.location.search);if(value)params.set('sales_view','items');else params.delete('sales_view');visitUrl(window.location.pathname+(params.size?'?'+params.toString():''))}
  const workspace = useWorkspace();
  const {effectiveBranchId}=useApp();
  const [filters, setFilters] = useState(readBillFilters);
  useEffect(()=>{setFilters(readBillFilters());setPage(1)},[salesAddress]);
  const [page, setPage] = useState(1),[size, setSize] = useState(15),[revision, setRevision] = useState(0);
  const [viewing,setViewing]=useState<SaleRow|null>(null),[detailLoading,setDetailLoading]=useState(false),[detailError,setDetailError]=useState('');
  const [correcting,setCorrecting]=useState(false),[voidForm,setVoidForm]=useState(false),[voidReason,setVoidReason]=useState(''),[voidBusy,setVoidBusy]=useState(false),[voidError,setVoidError]=useState('');
  const [categoryOptions,setCategoryOptions]=useState<Option[]>([]),[categoryError,setCategoryError]=useState(''),[importOpen,setImportOpen]=useState(false),[importFile,setImportFile]=useState<File|null>(null);
  const [importBranch,setImportBranch]=useState(''),[importBusy,setImportBusy]=useState(false),[importMessage,setImportMessage]=useState(''),[importErrors,setImportErrors]=useState<string[]>([]);
  const [exportError,setExportError]=useState('');
  const fileRef=useRef<HTMLInputElement>(null),detailController=useRef<AbortController|null>(null);
  useEffect(() => {const refresh = () => setRevision(value => value + 1); window.addEventListener('sales-updated', refresh); return () => {window.removeEventListener('sales-updated', refresh);detailController.current?.abort();};}, []);
  const directory = useDirectory<SaleRow>('sales', {...filters, page, page_size: size, revision, ...(customerId ? {customer: customerId} : {}), ...(inquiryId ? {inquiry: inquiryId} : {})});
  useEffect(()=>{let active=true;get<{results:Option[]}>('product-categories').then(data=>{if(active)setCategoryOptions(data.results)}).catch(error=>{if(active)setCategoryError(message(error))});return()=>{active=false}},[]);
  const branches = workspace.data?.customer_branches || workspace.data?.branches || [];
  const activeBranches=(workspace.data?.branches||[]).filter(branch=>branch.status!=='Inactive');
  const selectedImportBranch=importBranch||String(effectiveBranchId!=='all'?effectiveBranchId:activeBranches[0]?.id||'');
  const canManage=!!workspace.data?.permissions?.manage_employees;
  const exportFilters={search:filters.search,branch:filters.branch,from:filters.from,to:filters.to,employee:filters.employee,category:filters.category,...(customerId?{customer:customerId}:{}),...(inquiryId?{inquiry:inquiryId}:{})};
  function filter(key: keyof typeof filters, value: string) {setFilters(previous => ({...previous, [key]: value}));writeSalesFilter(key,value,'bill'); setPage(1);}
  async function openSale(row:SaleRow){
    detailController.current?.abort();
    const controller=new AbortController();detailController.current=controller;
    setViewing(row);setCorrecting(false);setVoidForm(false);setDetailError('');setDetailLoading(true);
    try{const detail=await get<SaleRow>(`sales/${row.id}`,{},controller.signal);if(!controller.signal.aborted)setViewing(detail);}
    catch(error){if(!controller.signal.aborted)setDetailError(message(error));}
    finally{if(!controller.signal.aborted)setDetailLoading(false);}
  }
  function closeSale(){detailController.current?.abort();setViewing(null);setCorrecting(false);setVoidForm(false);}
  async function voidSale(event:React.FormEvent){
    event.preventDefault();if(!viewing)return;setVoidBusy(true);setVoidError('');
    try{const updated=await mutate<SaleRow>(`sales/${viewing.id}/void`,{reason:voidReason,version:viewing.version});setViewing(updated);setVoidForm(false);setVoidReason('');window.dispatchEvent(new Event('sales-updated'));}
    catch(error){setVoidError(message(error));}finally{setVoidBusy(false);}
  }
  async function download(format:'csv'|'xlsx'){
    setExportError('');
    try{await exportRecords('sales',exportFilters,format);}
    catch(error){setExportError(message(error));}
  }
  async function uploadSales(){
    if(!importFile||!selectedImportBranch){setImportMessage('Choose a branch and import file.');return;}
    setImportBusy(true);setImportMessage('');setImportErrors([]);
    try{
      const form=new FormData();form.append('file',importFile);form.append('branch',selectedImportBranch);form.append('inventory','true');
      const response=await fetch(`${API_BASE}/workspace/sales/import/`,{method:'POST',credentials:'include',headers:{'X-CSRFToken':await csrfToken(),Accept:'application/json'},body:form});
      const result=await response.json();
      if(!response.ok){setImportMessage(result.error||'Import failed.');setImportErrors(result.row_errors||[]);return;}
      setImportMessage(`Imported ${result.created} sale${result.created===1?'':'s'}.`);setImportErrors([]);setImportFile(null);if(fileRef.current)fileRef.current.value='';window.dispatchEvent(new Event('sales-updated'));
    }catch(error){setImportMessage(message(error));}
    finally{setImportBusy(false);}
  }
  const levelTabs=<div className="flex gap-2"><Button size="sm" variant={!itemLevel?'primary':'secondary'} onClick={()=>setItemLevel(false)}>Bill level</Button><Button size="sm" variant={itemLevel?'primary':'secondary'} onClick={()=>setItemLevel(true)}>Item level</Button></div>;
  if(itemLevel)return <div className="space-y-3">{levelTabs}<Notice error={detailError}/><ItemSalesReport customerId={customerId} inquiryId={inquiryId} onBill={id=>{get<SaleRow>(`sales/${id}`).then(row=>{setItemLevel(false);void openSale(row)}).catch(error=>setDetailError(message(error)))}}/></div>;
  return <div className="space-y-3">{levelTabs}
    {exportError&&<Notice error={exportError}/>}
    {categoryError&&<Notice error={`Could not load product/material filters: ${categoryError}`}/>}
    <div className="flex flex-wrap justify-end gap-2">
      <Button size="sm" variant="secondary" onClick={()=>void download('csv')}>Export CSV</Button>
      <Button size="sm" variant="secondary" onClick={()=>void download('xlsx')}>Export Excel</Button>
      {canManage&&<Button size="sm" variant="secondary" onClick={()=>{setImportMessage('');setImportErrors([]);setImportOpen(true);}}>Import Sales</Button>}
    </div>
    <FilterCard summary={<><span><strong>Matching bills:</strong> {directory.loading||directory.error?'?':directory.data.count}</span><span><strong>Active net NPR:</strong> {directory.loading||directory.error?'?':(directory.data as any).summary?.active_net??'?'}</span></>}><label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700"><span className="whitespace-nowrap font-medium text-slate-600">Search sales:</span><input aria-label="Search sales" className={filterControlClass} value={filters.search} onChange={event => filter('search', event.target.value)} /></label>{branches.length > 1 && <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700"><span className="whitespace-nowrap font-medium text-slate-600">Selling branch filter:</span><select aria-label="Selling branch filter" className={filterControlClass} value={filters.branch} onChange={event => filter('branch', event.target.value)}><option value="all">All branches</option>{branches.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}</select></label>}<label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700"><span className="whitespace-nowrap font-medium text-slate-600">Sales from:</span><input aria-label="Sales from" type="date" className={filterControlClass} value={filters.from} onChange={event => filter('from', event.target.value)} /></label><label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700"><span className="whitespace-nowrap font-medium text-slate-600">Sales to:</span><input aria-label="Sales to" type="date" className={filterControlClass} value={filters.to} onChange={event => filter('to', event.target.value)} /></label><div className="inline-flex items-center gap-2 ml-auto"><Button size="sm" variant="secondary" onClick={() => {resetSalesFilters();setFilters(readBillFilters());setPage(1);}}>Clear filters</Button><Button size="sm" variant="secondary" onClick={directory.reload}>Refresh sales</Button></div></FilterCard>
    <FilterCard><label className="text-xs">Sort bills<select aria-label="Sort bills" className={filterControlClass} value={filters.sort} onChange={event=>filter('sort',event.target.value)}>{[['-date','Newest first'],['date','Oldest first'],['-amount','Highest amount'],['amount','Lowest amount']].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><label className="text-xs">Bill status<select aria-label="Bill status" className={filterControlClass} value={filters.status} onChange={event=>filter('status',event.target.value)}><option value="">All</option><option>Active</option><option>Voided</option></select></label><label className="text-xs">Sale employee<select aria-label="Sale employee" className={filterControlClass} value={filters.employee} onChange={event=>filter('employee',event.target.value)}><option value="">All employees</option>{workspace.data?.employees.map(employee=><option key={employee.id} value={employee.id}>{employee.name}</option>)}</select></label><label className="text-xs">Sale product/material<select aria-label="Sale product/material" className={filterControlClass} value={filters.category} onChange={event=>filter('category',event.target.value)}><option value="">All items</option><option value="uncategorized">Uncategorized</option>{categoryOptions.map(category=><option key={category.id} value={category.id}>{category.name}</option>)}</select></label></FilterCard>
    <LiveTable rows={directory.data.results} loading={directory.loading} error={directory.error} columns={[
      {label:'Sale',cell:row=><><strong>{row.reference}</strong><div className="text-xs text-slate-500">{row.date} · #{row.id}</div></>},
      {label:'Customer',cell:row=><>{onCustomer?<button type="button" className="text-blue-900 hover:underline" onClick={()=>onCustomer(row.customer.id)}>{row.customer.name}</button>:row.customer.name}<div className="text-xs text-slate-500">{row.customer.mobile}</div></>},
      {label:'Amount',cell:row=><span className={row.is_voided?'line-through text-slate-400':''}>NPR {row.amount}</span>},
      {label:'Discount NPR',cell:row=>row.is_inventory?<span className="text-xs">Items: {row.item_discount_total}<br/>Bill: {row.bill_discount_amount}</span>:'?'},
      {label:'Status',cell:row=>row.is_voided?<span className="rounded bg-red-50 px-2 py-1 text-xs font-medium text-red-700">Voided</span>:<span className="text-xs text-green-700">Active</span>},
      {label:'Inquiry',cell:row=>row.inquiry?onCustomer?<button type="button" className="text-blue-900 hover:underline" onClick={()=>onCustomer(row.customer.id,true)}>#{row.inquiry.id} · {row.inquiry.status}</button>:`#${row.inquiry.id} · ${row.inquiry.status}`:'Direct purchase'},
      {label:'Branch / responsibility',cell:row=><>{row.branch.name}<div className="text-xs text-slate-500">{row.employees?.length?row.employees.map(employee=>employee.name).join(', '):row.employee?.name||'Unassigned'} · Recorded by {row.recorded_by}</div></>},
      {label:'Items / materials',cell:row=>row.items?.length?row.items.map(item=>`${item.name}: ${item.quantity}${item.unit?` ${item.unit}`:''}`).join(', '):row.categories?.map(category=>category.name).join(', ')||'-'},
      {label:'Actions',cell:row=><Button size="sm" onClick={()=>void openSale(row)}>View Sale</Button>},
    ]} /><ServerPagination data={directory.data} setPage={setPage} setSize={value=>{setSize(value);setPage(1);}} />

    {viewing&&<Drawer open onClose={closeSale} title={`Sale ${viewing.reference}`} widthClass="max-w-2xl">
      {detailLoading&&<p role="status" className="mb-3 text-sm text-slate-500">Loading sale details...</p>}
      {detailError&&<Notice error={detailError}/>}
      {viewing.is_voided&&<p className="mb-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">Voided by {viewing.voided_by||'Former user'}{viewing.voided_at?` · ${new Date(viewing.voided_at).toLocaleString()}`:''}<br/>Reason: {viewing.void_reason}</p>}
      {correcting?<CorrectSaleForm sale={viewing} onCancel={()=>setCorrecting(false)} onSaved={updated=>{setViewing(updated);setCorrecting(false);window.dispatchEvent(new Event('sales-updated'));}}/>:<dl className="record-facts grid grid-cols-1 gap-4 sm:grid-cols-2">{Object.entries({Customer:viewing.customer.name,Mobile:viewing.customer.mobile,Amount:`NPR ${viewing.amount}`,Date:viewing.date,Reference:viewing.reference,Branch:viewing.branch.name,Inquiry:viewing.inquiry?`#${viewing.inquiry.id} · ${viewing.inquiry.requirements}`:'Direct purchase',Employees:viewing.employees?.length?viewing.employees.map(employee=>employee.name).join(', '):viewing.employee?.name||'Unassigned','Items / materials':viewing.items?.length?viewing.items.map(item=>`${item.name}: ${item.quantity}${item.unit?` ${item.unit}`:''}`).join(', '):viewing.categories?.map(category=>category.name).join(', ')||'-','Recorded by':viewing.recorded_by,Notes:viewing.notes||'-'}).map(([label,value])=><div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="text-sm whitespace-pre-wrap break-words">{value}</dd></div>)}</dl>}
      {!correcting&&<div className="space-y-3 mt-4"><Button size="sm" onClick={()=>void exportRecords(`sales/${viewing.id}/bill`,{},'print').catch(error=>setDetailError(message(error)))}>Print bill</Button>{viewing.is_inventory?<><LiveTable rows={(viewing.items||[]).map((item,index)=>({...item,id:index}))} loading={false} error="" columns={[{label:'Product',cell:item=>item.name},{label:'Qty / unit',cell:item=>`${item.quantity} ${item.unit}`},{label:'Unit price NPR',cell:item=>item.unit_price},{label:'Item discount NPR',cell:item=>item.discount_amount},{label:'Bill discount share NPR',cell:item=>item.bill_discount_share},{label:'Net NPR',cell:item=>item.line_total}]}/><dl className="record-facts grid grid-cols-2 gap-3">{Object.entries({Subtotal:viewing.subtotal,'Item discounts':viewing.item_discount_total,'Bill discount':viewing.bill_discount_amount,'Total NPR':viewing.amount}).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></>:<p className="text-xs text-slate-500">Historical summary: item prices and stock movements were not recorded.</p>}</div>}
      {!correcting&&viewing.can_correct&&<div className="mt-5 flex flex-wrap gap-2"><Button size="sm" variant="secondary" onClick={()=>setCorrecting(true)}>Correct Sale</Button>{viewing.can_void&&!viewing.is_voided&&<Button size="sm" variant="secondary" className="!border-red-300 !text-red-700 hover:!bg-red-50" onClick={()=>{setVoidForm(value=>!value);setVoidError('');}}>Void Sale</Button>}</div>}
      {voidForm&&!viewing.is_voided&&<form onSubmit={voidSale} className="mt-4 space-y-3 rounded-lg border border-red-200 bg-red-50/50 p-4"><p className="text-sm text-slate-700">The sale stays in history and is removed from sales totals. The linked inquiry will not be changed.</p><label className="block text-xs">Reason for voiding<textarea aria-label="Reason for voiding" required maxLength={1000} rows={2} className={textareaBaseClass} value={voidReason} onChange={event=>setVoidReason(event.target.value)}/></label>{voidError&&<Notice error={voidError}/>}<div className="flex gap-2"><Button type="submit" disabled={voidBusy} className="!bg-red-700 hover:!bg-red-800">{voidBusy?'Voiding...':'Confirm void'}</Button><Button variant="secondary" disabled={voidBusy} onClick={()=>setVoidForm(false)}>Cancel</Button></div></form>}
      {!!viewing.changes?.length&&<section className="mt-6 border-t border-slate-200 pt-4"><h3 className="mb-3 font-semibold">Correction / void history</h3><div className="space-y-3">{viewing.changes.map(change=><article key={change.id} className="rounded border border-slate-200 p-3"><div className="flex flex-wrap justify-between gap-2 text-sm font-medium"><span>{change.action==='voided'?'Sale voided':'Sale corrected'}</span><span className="text-xs font-normal text-slate-500">{change.actor} · {new Date(change.created_at).toLocaleString()}</span></div><p className="mt-1 text-sm text-slate-700">Reason: {change.reason}</p>{change.action==='corrected'&&<p className="mt-1 text-xs text-slate-600">{String(change.before.reference||'')} · NPR {String(change.before.amount||'')} → {String(change.after.reference||'')} · NPR {String(change.after.amount||'')}</p>}</article>)}</div></section>}
      <div className="mt-5 border-t border-slate-200 pt-4"><LinkedCustomForms target="sale" record={viewing.id} branch={viewing.branch.id}/></div>
    </Drawer>}

    {canManage&&<Drawer open={importOpen} onClose={()=>!importBusy&&setImportOpen(false)} title="Import Sales" widthClass="max-w-xl">
      <div className="space-y-4">
        <p className="text-sm text-slate-600">CSV or Excel (.xlsx). Use product SKUs and one row per item; repeat the sale details for additional items with the same reference. The whole file is checked before any sales are added.</p>
        <div className="flex flex-wrap gap-4 text-sm font-medium text-blue-800"><a className="underline" href={`${API_BASE}/workspace/sales/import-template/?format=csv&inventory=true`}>CSV template</a><a className="underline" href={`${API_BASE}/workspace/sales/import-template/?format=xlsx&inventory=true`}>Excel template</a></div>
        <label className="block text-xs font-medium text-slate-700">Selling branch
          <select aria-label="Import selling branch" required value={selectedImportBranch} onChange={event=>setImportBranch(event.target.value)} className={inputBaseClass}>
            {activeBranches.map(branch=><option key={branch.id} value={branch.id}>{branch.name}</option>)}
          </select>
        </label>
        <label className="block text-xs font-medium text-slate-700">Sales import file
          <input ref={fileRef} aria-label="Sales import file" type="file" accept=".csv,.xlsx,.xlsm" onChange={event=>setImportFile(event.target.files?.[0]||null)} className="mt-1 block w-full rounded-md border border-slate-300 bg-white text-sm text-slate-700 file:mr-3 file:border-0 file:border-r file:border-slate-300 file:bg-slate-50 file:px-3 file:py-2 file:text-sm file:font-medium file:text-slate-700"/>
        </label>
        {importMessage&&<p role="status" className="rounded border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">{importMessage}</p>}
        {!!importErrors.length&&<ul role="alert" className="max-h-56 list-disc space-y-1 overflow-auto rounded border border-red-200 bg-red-50 p-3 pl-7 text-xs text-red-700">{importErrors.map((error,index)=><li key={index}>{error}</li>)}</ul>}
        <div className="flex gap-2 border-t border-slate-200 pt-3"><Button disabled={importBusy||!importFile||!activeBranches.length} onClick={()=>void uploadSales()}>{importBusy?'Importing...':'Import Sales'}</Button><Button variant="secondary" disabled={importBusy} onClick={()=>setImportOpen(false)}>Close</Button></div>
      </div>
    </Drawer>}
  </div>;
}
