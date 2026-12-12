import {API_BASE, ApiError, csrfToken} from './auth';
export interface Option {id: number; name: string; status?: string; can_manage_users?: boolean}
export interface Workspace {
  permissions: {manage_branches: boolean; manage_employees: boolean; view_all_branches: boolean};
  branches: Option[]; roles: Option[]; designations: Option[];
  customer_branches?: Option[];
  employees: {id: number; name: string; user_id: number; branch_id: number; status: string}[];
}
export interface Directory<T> {results: T[]; count: number; page: number; page_size: number; total_pages: number}
export interface BranchRecord {
  id: number; name: string; code: string; email: string; phone: string; address: string;
  manager_name: string; status: 'Active' | 'Inactive'; employee_count: number;
  admin: {id: number; name: string; username: string; email: string} | null;
}
export interface EmployeeRecord {
  id: number; employee_code: string; first_name: string; last_name: string; full_name: string;
  email: string; username: string; user_id: number; branch: Option; role: Option | null; designation: Option;
  phone: string; department: string; joined_on: string | null; date_of_birth: string | null;
  daily_report_required: boolean; address: string; status: 'Active' | 'Inactive';
}
export interface ReportRecord {
  id: number; employee_id?: number; employee_name: string; branch_id?: number; branch_name: string; date: string;
  work_completed?: string; work_pending?: string; remarks?: string; customer_or_org?: string;
  location?: string; purpose?: string; work_details?: string; outcome?: string; next_follow_up?: string;
  source_mode?: 'manual'|'auto'|'selected';revision?:number;linked_sources?:ReportSource[];
  history?:{id:number;actor:string;reason:string;created_at:string;data:ReportRecord}[];
}
export interface ReportSource {key:string;id:number;kind:'work'|'activity';title:string;type:string;customer:string;customer_id:number;mobile:string;project:string;status:string;date:string;date_basis:string;location:string;people:string;discussed:string;notes:string;outcome:string;next_action:string;next_date:string;url:string;files:{id:number;name:string;url:string}[]}
export type Params = Record<string, string | number>;
export function url(path: string, query: Params = {}) {
  const search = new URLSearchParams(Object.entries(query).filter(([,v]) => v !== '').map(([k,v]) => [k, String(v)]));
  return `${API_BASE}/workspace/${path}/?${search}`;
}
async function checked(response: Response) {
  if (!response.headers.get('content-type')?.includes('application/json')) throw new ApiError('The workspace API is unavailable. Deploy the updated Django backend.', response.status);
  const data = await response.json();
  if (!response.ok) {
    if (response.status === 401) window.dispatchEvent(new Event('session-expired'));
    const fields = data.fields ? Object.entries(data.fields).map(([key, values]) => `${key.replaceAll('_', ' ')}: ${Array.isArray(values) ? values.join(' ') : String(values)}`).join(' ') : '';
    throw new ApiError(fields || data.error || 'Request failed.', response.status);
  }
  return data;
}
export async function get<T>(path: string, query: Params = {}, signal?: AbortSignal): Promise<T> {
  return checked(await fetch(url(path, query), {credentials: 'include', cache: 'no-store', signal, headers: {Accept: 'application/json'}}));
}
export async function mutate<T>(path: string, data: unknown, method = 'POST'): Promise<T> {
  const token = await csrfToken();
  return checked(await fetch(url(path), {method, credentials: 'include', headers: {'Content-Type': 'application/json', 'X-CSRFToken': token, Accept: 'application/json'}, body: JSON.stringify(data)}));
}
export async function exportRecords(path: string, query: Params, format: 'csv' | 'xlsx' | 'print') {
  const response = await fetch(url(path, {...query, format}), {credentials: 'include', cache: 'no-store'});
  if (!response.ok || response.headers.get('content-type')?.includes('application/json')) { await checked(response); throw new Error('Unexpected export response.'); }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  if (format === 'print') {
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;left:-10000px;width:1000px;height:800px';
    frame.title = 'Filtered records for printing';
    frame.onload = () => {
      frame.contentWindow?.addEventListener('afterprint', () => {frame.remove(); URL.revokeObjectURL(objectUrl);}, {once: true});
      frame.contentWindow?.focus(); frame.contentWindow?.print();
    };
    frame.src = objectUrl; document.body.appendChild(frame);
    window.setTimeout(() => {frame.remove(); URL.revokeObjectURL(objectUrl);}, 60000);
  } else {
    const link = document.createElement('a'); link.href = objectUrl;
    link.download = `${path.replaceAll('/', '-')}.${format}`; link.click();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
}
