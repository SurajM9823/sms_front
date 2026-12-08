import React, {useEffect, useState} from 'react';
import {Directory, get, Params, exportRecords, mutate, Option} from '../api/workspace';
import {useWorkspace} from '../context/WorkspaceContext';
import {PaginationBar} from './ui/Pagination';
import {Button} from './ui/Button';
import {inputBaseClass} from './ui/FormControls';

export const message = (error: unknown) => error instanceof Error ? error.message : 'Request failed. Please retry.';
export function useDirectory<T>(path: string, query: Params) {
  const [data, setData] = useState<Directory<T>>({results: [], count: 0, page: 1, page_size: 15, total_pages: 1});
  const [error, setError] = useState(''); const [loading, setLoading] = useState(true); const [revision, setRevision] = useState(0);
  const key = JSON.stringify(query);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError('');
    get<Directory<T>>(path, JSON.parse(key), controller.signal).then(result => {if (!controller.signal.aborted) {setData(result); setLoading(false);}}).catch(error => {
      if (!controller.signal.aborted) {setError(message(error)); setData(prev => ({...prev, results: [], count: 0})); setLoading(false);}
    });
    return () => controller.abort();
  }, [path, key, revision]);
  return {data, error, loading, reload: () => setRevision(value => value + 1)};
}
export function Notice({error}: {error: string}) {return error ? <p role="alert" className="p-3 rounded bg-red-50 text-red-700">{error}</p> : null;}
export function ExportActions({path, query, disabled = false}: {path: string; query: Params; disabled?: boolean}) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function run(format: 'csv' | 'xlsx' | 'print') {
    setBusy(true); setError('');
    try {await exportRecords(path, query, format);} catch (e) {setError(message(e));} finally {setBusy(false);}
  }
  return <div className="flex flex-wrap gap-2 no-print"><Button variant="secondary" size="sm" disabled={busy || disabled} onClick={() => void run('xlsx')}>Export Excel</Button><Button variant="secondary" size="sm" disabled={busy || disabled} onClick={() => void run('csv')}>CSV</Button><Button variant="secondary" size="sm" disabled={busy || disabled} onClick={() => void run('print')}>Print / PDF</Button><Notice error={error} /></div>;
}
export function LiveTable<T extends {id: number}>({rows, columns, loading, error}: {rows: T[]; columns: {label: string; cell: (row: T) => React.ReactNode}[]; loading: boolean; error: string}) {
  return <div className="bg-white rounded border border-slate-200 overflow-x-auto"><Notice error={error} /><table className="w-full text-left"><thead className="bg-slate-50 text-xs text-slate-600"><tr>{columns.map(column => <th key={column.label} className="p-3 font-medium">{column.label}</th>)}</tr></thead><tbody>{loading ? <tr><td className="p-5" colSpan={columns.length} role="status">Loading records...</td></tr> : rows.length ? rows.map(row => <tr key={row.id} className="border-t border-slate-100">{columns.map(column => <td key={column.label} className="p-3 text-sm align-top whitespace-pre-wrap">{column.cell(row)}</td>)}</tr>) : <tr><td colSpan={columns.length} className="p-8 text-center text-slate-500">No records match your filters.</td></tr>}</tbody></table></div>;
}
export function ServerPagination<T>({data, setPage, setSize}: {data: Directory<T>; setPage: (page: number) => void; setSize: (size: number) => void}) {
  return <div className="flex flex-wrap items-center justify-between"><label className="text-xs">Rows per page <select aria-label="Rows per page" value={data.page_size} onChange={event => setSize(Number(event.target.value))} className="border rounded p-1">{[15, 30, 50, 100].map(size => <option key={size}>{size}</option>)}</select></label><PaginationBar page={data.page} totalPages={data.total_pages} totalItems={data.count} pageSize={data.page_size} offset={(data.page - 1) * data.page_size} onPageChange={setPage} /></div>;
}
export function SelectField({label, value, onChange, options, all = true}: {label: string; value: string; onChange: (value: string) => void; options: Option[]; all?: boolean}) {
  return <label className="text-xs">{label}<select className={inputBaseClass} value={value} onChange={event => onChange(event.target.value)} aria-label={label} required={!all}><option value={all ? 'all' : ''}>{all ? `All ${label.toLowerCase()}` : 'Choose...'}</option>{options.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}</select></label>;
}
export function TextField({label, value, onChange, type = 'text', required = false, disabled = false}: {label: string; value: string; onChange: (value: string) => void; type?: string; required?: boolean; disabled?: boolean}) {
  return <label className="block text-xs">{label}<input aria-label={label} className={inputBaseClass} type={type} value={value} onChange={event => onChange(event.target.value)} required={required} disabled={disabled} autoComplete={type === 'password' ? 'new-password' : undefined} /></label>;
}
export function LookupField({kind, label, value, onChange}: {kind: 'roles' | 'designations'; label: string; value: string; onChange: (value: string) => void}) {
  const {data, refresh} = useWorkspace(); const [search, setSearch] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [manage, setManage] = useState(false);
  const [createdOptions, setCreatedOptions] = useState<Option[]>([]);
  const saved = data?.[kind] || [];
  const options = [...saved, ...createdOptions.filter(option => !saved.some(item => item.id === option.id))]; const typed = search.trim();
  const exact = options.find(option => option.name.toLowerCase() === typed.toLowerCase());
  const filtered = options.filter(option => String(option.id) === value || option.name.toLowerCase().includes(typed.toLowerCase()));
  async function add() {
    if (!typed || busy) return; setBusy(true); setError('');
    try {const created = await mutate<Option>(`lookups/${kind}`, {name: typed, can_manage_users: kind === 'roles' && manage}); setCreatedOptions(previous => [...previous, created]); onChange(String(created.id)); await refresh(); setSearch('');}
    catch (error) {setError(message(error));} finally {setBusy(false);}
  }
  return <div><SelectField label={label} value={value} onChange={onChange} options={filtered} all={false} /><input className={inputBaseClass} type="search" aria-label={`Search ${label}`} placeholder={`Search or add ${label.toLowerCase()}`} value={search} onChange={event => {setSearch(event.target.value); const found = options.find(option => option.name.toLowerCase() === event.target.value.trim().toLowerCase()); if (found) onChange(String(found.id));}} />{typed && !exact && <><Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => void add()}>Add custom: {typed}</Button>{kind === 'roles' && data?.permissions.manage_branches && <label className="block text-xs mt-1"><input type="checkbox" checked={manage} onChange={event => setManage(event.target.checked)} /> Allow branch user management</label>}</>}<Notice error={error} /></div>;
}
export interface AccountDraft {username: string; password1: string; password2: string; first_name: string; last_name: string; email: string}
export const emptyAccount: AccountDraft = {username: '', password1: '', password2: '', first_name: '', last_name: '', email: ''};
export function AccountFields({value, onChange}: {value: AccountDraft; onChange: (value: AccountDraft) => void}) {
  return <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{(Object.keys(emptyAccount) as (keyof AccountDraft)[]).map(key => <TextField key={key} label={({username: 'Username', password1: 'Password', password2: 'Confirm password', first_name: 'First name', last_name: 'Last name', email: 'Email'})[key]} type={key.startsWith('password') ? 'password' : key === 'email' ? 'email' : 'text'} required={['username', 'password1', 'password2', 'first_name'].includes(key)} value={value[key]} onChange={text => onChange({...value, [key]: text})} />)}</div>;
}
