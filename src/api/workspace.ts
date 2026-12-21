import {API_BASE, ApiError, csrfToken, activeOrganizationId} from './auth';
export interface Option {id: number; name: string; status?: string; can_manage_users?: boolean}
export const ORGANIZATION_ACCESS_PERMISSIONS = [
  ['view_organization', 'View organization'],
  ['view_reports', 'View reports'],
  ['manage_organization', 'Manage organization'],
  ['manage_access', 'Manage memberships and access'],
  ['manage_branches', 'Manage branches'],
  ['manage_employees', 'Manage employees'],
  ['manage_work', 'Manage work'],
  ['manage_sales', 'Manage sales'],
  ['manage_projects', 'Manage projects'],
  ['manage_documents', 'Manage documents'],
  ['manage_forms', 'Manage forms'],
  ['manage_inventory', 'Manage inventory'],
  ['manage_leave', 'Manage leave'],
  ['manage_schedule', 'Manage schedule'],
  ['manage_sms', 'Manage SMS'],
  ['manage_chat', 'Manage chat'],
  ['view_sms', 'View SMS'],
] as const;
export type OrganizationAccessPermission = typeof ORGANIZATION_ACCESS_PERMISSIONS[number][0];
export interface OrganizationPermissionGrant {
  id: number;
  user_id: number;
  user__username: string;
  branch_id: number | null;
  permission: OrganizationAccessPermission;
}
export interface OrganizationMembershipRow {id: number; user_id: number; user__username: string}
export interface BranchMembershipRow {
  memberships__id: number;
  memberships__user_id: number;
  memberships__user__username: string;
  id: number;
  name: string;
}
export interface OrganizationAccessResponse {
  organization_members: OrganizationMembershipRow[];
  branch_members: BranchMembershipRow[];
  permissions: OrganizationPermissionGrant[];
}
export interface AccessUserOption {id: number; username: string; name: string; email: string}
export type WeekdayCode = 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';
export interface UserRef {id: number; name: string; username: string}
export interface WorkScheduleRecord {
  id: number | null;
  scope: 'organization' | 'branch';
  branch: Option | null;
  weekly_off_days: WeekdayCode[];
  daily_report_deadline_enabled: boolean;
  daily_report_deadline_time: string;
  auto_birthday_sms_time: string;
  is_active: boolean;
  exists: boolean;
  created_at: string | null;
  updated_at: string | null;
  updated_by: UserRef | null;
}
export interface EffectiveScheduleResponse {
  effective: {
    source: 'branch' | 'organization' | 'default';
    branch: Option | null;
    weekly_off_days: WeekdayCode[];
    is_active: boolean;
    daily_report_deadline_enabled: boolean;
    daily_report_deadline_time: string;
    auto_birthday_sms_time: string;
    updated_at: string | null;
    updated_by: UserRef | null;
  };
  organization_schedule: WorkScheduleRecord;
  branch_schedule: WorkScheduleRecord | null;
  branch_schedules: WorkScheduleRecord[];
  today_status: {
    date: string;
    weekday_code: WeekdayCode;
    weekday_label: string;
    is_working_day: boolean;
    is_holiday: boolean;
    is_weekly_off: boolean;
    holiday: HolidayRecord | null;
    reason: string;
  };
  permissions: {
    can_manage_org: boolean;
    can_manage_branch: boolean;
    manageable_branch_ids: number[];
  };
  weekdays: {code: WeekdayCode; label: string}[];
}
export interface HolidayRecord {
  id: number;
  scope: 'organization' | 'branch';
  scope_label: string;
  branch: Option | null;
  date: string;
  name: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  created_by: UserRef | null;
  updated_by: UserRef | null;
}
export type LeaveAllocationMode = 'opening' | 'monthly_accrual';
export type LeaveDurationType = 'full' | 'half_am' | 'half_pm';
export interface LeaveTypeRecord {
  id: number;
  name: string;
  code: string;
  description: string;
  is_paid: boolean;
  allocation_mode: LeaveAllocationMode;
  annual_quota: string;
  monthly_accrual_rate: string | null;
  prorate_on_join: boolean;
  prorate_on_exit: boolean;
  probation_days: number;
  allow_during_probation: boolean;
  carry_forward_limit: string;
  carry_forward_expiry_months: number | null;
  allow_negative_balance: boolean;
  max_negative_balance: string;
  advance_notice_days: number;
  max_consecutive_days: string | null;
  requires_attachment: boolean;
  attachment_required_after_days: string | null;
  allow_half_day: boolean;
  count_intervening_non_working_days: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  created_by: UserRef | null;
  updated_by: UserRef | null;
}
export interface LeavePolicyAssignmentRecord {
  id: number;
  scope_type: 'branch' | 'employee';
  branch: Option | null;
  employee: {id: number; name: string; user_id: number; branch_id: number; branch_name: string} | null;
  leave_type: {id: number; name: string; code: string} | null;
  effective_from: string | null;
  effective_to: string | null;
  annual_quota_override: string | null;
  allocation_mode_override: '' | LeaveAllocationMode;
  monthly_accrual_rate_override: string | null;
  prorate_on_join_override: boolean | null;
  prorate_on_exit_override: boolean | null;
  probation_days_override: number | null;
  allow_during_probation_override: boolean | null;
  carry_forward_limit_override: string | null;
  carry_forward_expiry_months_override: number | null;
  allow_negative_balance_override: boolean | null;
  max_negative_balance_override: string | null;
  advance_notice_days_override: number | null;
  max_consecutive_days_override: string | null;
  requires_attachment_override: boolean | null;
  attachment_required_after_days_override: string | null;
  allow_half_day_override: boolean | null;
  count_intervening_non_working_days_override: boolean | null;
  weekly_off_days_override: WeekdayCode[] | null;
  primary_approver: UserRef | null;
  alternative_approver: UserRef | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}
export interface LeaveOptionsResponse {
  permissions: {
    can_manage_types: boolean;
    can_manage_assignments: boolean;
    can_manage_org: boolean;
    can_manage_balances: boolean;
    can_review_leaves?: boolean;
    can_apply_leave?: boolean;
    self_employee_id: number | null;
  };
  leave_types: LeaveTypeRecord[];
  approvers: {id: number; name: string; username: string; branch_id: number | null; branch_name: string; role_name: string}[];
  branches: Option[];
  departments?: string[];
  employees: {id: number; employee_code?: string; name: string; user_id: number; branch_id: number; branch_name: string; department?: string; joined_on: string | null; status: string}[];
}
export type LeaveRequestStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'returned'
  | 'cancellation_requested'
  | 'cancelled';
export interface LeaveAttachmentRecord {
  id: number;
  original_name: string;
  content_type: string;
  file_size: number;
  uploaded_by: UserRef | null;
  created_at: string;
  download_url: string;
}
export interface LeaveEventRecord {
  id: number;
  action: string;
  action_label: string;
  from_status: string;
  to_status: string;
  reason: string;
  metadata: Record<string, unknown>;
  actor: UserRef | null;
  created_at: string;
}
export interface LeaveRequestRecord {
  id: number;
  request_id: string;
  leave_year: number;
  employee: {
    id: number;
    employee_code: string;
    name: string;
    user_id: number;
    branch_id: number;
    branch_name: string;
    department: string;
  };
  branch: Option;
  leave_type: {id: number; name: string; code: string; is_paid: boolean};
  start_date: string;
  end_date: string;
  duration_type: 'full_day' | 'half_day';
  half_day_session: '' | 'morning' | 'afternoon';
  calculated_days: string;
  working_days_count: string;
  excluded_holidays_count: number;
  excluded_weekly_offs_count: number;
  reason: string;
  status: LeaveRequestStatus;
  status_label: string;
  assigned_approver: UserRef | null;
  delegated_approver: UserRef | null;
  reviewed_by: UserRef | null;
  reviewed_at: string | null;
  decision_reason: string;
  is_payroll_finalized?: boolean;
  payroll_finalized_at?: string | null;
  payroll_finalized_by?: UserRef | null;
  payroll_lock_note?: string;
  attachments: LeaveAttachmentRecord[];
  available_actions: string[];
  version: number;
  created_at: string;
  updated_at: string;
  policy_snapshot?: LeaveCalculationPreview;
  events?: LeaveEventRecord[];
  balance_summary?: {
    leave_year: number;
    opening_balance: string;
    accrued: string;
    carried_forward: string;
    adjusted: string;
    used: string;
    pending: string;
    expired: string;
    available_balance: string;
  } | null;
  recent_history?: {
    id: number;
    leave_type: string;
    start_date: string;
    end_date: string;
    calculated_days: string;
    status: LeaveRequestStatus;
    status_label: string;
  }[];
}
export interface LeaveSummaryResponse {
  today: string;
  my_total?: number;
  my_pending: number;
  my_approved?: number;
  my_returned_or_rejected?: number;
  my_approved_upcoming: number;
  approvals_pending: number;
  cancellation_requests: number;
  approved_this_month?: number;
  returned_or_rejected?: number;
  total_pending_queue: number;
  on_leave_today: number;
  tracked_balances_count?: number;
  pending_days_held_count?: number;
  historical_entries_count?: number;
  payroll_locked_count?: number;
  self_employee_id: number | null;
}
export type LeaveTransactionType =
  | 'opening'
  | 'accrual'
  | 'adjustment'
  | 'approved_usage'
  | 'cancellation_reversal'
  | 'carry_forward'
  | 'expiry'
  | 'historical_entry';
export interface LeaveBalanceRecord {
  id: number;
  leave_year: number;
  employee: {
    id: number;
    employee_code: string;
    name: string;
    user_id: number;
    branch_id: number;
    branch_name: string;
    department: string;
    status: string;
  };
  leave_type: {
    id: number;
    name: string;
    code: string;
    is_paid: boolean;
    allocation_mode: LeaveAllocationMode;
    allow_negative_balance: boolean;
    max_negative_balance: string;
  };
  opening_balance: string;
  accrued: string;
  carried_forward: string;
  adjusted: string;
  used: string;
  pending: string;
  expired: string;
  available_balance: string;
  version: number;
  updated_at: string;
}
export interface LeaveLedgerEntryRecord {
  id: number;
  leave_year: number;
  employee: {
    id: number;
    employee_code: string;
    name: string;
    branch_id: number;
    branch_name: string;
    department: string;
  };
  leave_type: {
    id: number;
    name: string;
    code: string;
  };
  transaction_type: LeaveTransactionType;
  transaction_type_label: string;
  amount: string;
  balance_after: string;
  reference_code: string;
  is_historical: boolean;
  historical_start_date: string | null;
  historical_end_date: string | null;
  reason: string;
  created_by: UserRef | null;
  created_at: string;
}
export interface LeaveAllocateResult {
  mode: LeaveAllocationMode;
  leave_year: number;
  month: number | null;
  reference_code: string;
  credited_count: number;
  skipped_count: number;
  details: {employee_id: number; employee: string; leave_type_id: number; leave_type: string; status: string; amount: string}[];
}
export interface LeaveCalculationPreview {
  start_date: string;
  end_date: string;
  duration_type: LeaveDurationType;
  calendar_days: number;
  working_days: number;
  holiday_days: number;
  weekly_off_days: number;
  intervening_counted_days: number;
  charged_days: string;
  eligible: boolean;
  warnings: string[];
  attachment_required: boolean;
  effective_policy: {
    leave_type_id: number;
    leave_type_name: string;
    leave_type_code: string;
    is_paid: boolean;
    allocation_mode: LeaveAllocationMode;
    annual_quota: string;
    weekly_off_days: WeekdayCode[];
    weekly_off_source: string;
    count_intervening_non_working_days: boolean;
    allow_half_day: boolean;
    advance_notice_days: number;
    max_consecutive_days: string | null;
    requires_attachment: boolean;
    assignment_sources: {id: number; scope: string; target: string; leave_type: string}[];
  };
  entitlement: {
    year_start: string;
    year_end: string;
    as_of_date: string;
    allocation_mode: LeaveAllocationMode;
    annual_quota: string;
    monthly_accrual_rate: string;
    entitled_days: string;
    prorated: boolean;
    in_probation: boolean;
    probation_ends_on: string | null;
    probation_eligible: boolean;
    carry_forward_limit: string;
    carry_forward_expiry_months: number | null;
    allow_negative_balance: boolean;
    max_negative_balance: string;
  };
  approvers: {
    primary_approver: UserRef | null;
    alternative_approver: UserRef | null;
    fallback_owner: UserRef | null;
    effective_approvers: UserRef[];
    self_approval_blocked: boolean;
  };
  day_breakdown: {
    date: string;
    weekday_code: WeekdayCode;
    weekday_label: string;
    day_type: string;
    counted: boolean;
    counted_by_intervening_rule: boolean;
    weight: string;
    holiday_name: string | null;
    note: string;
  }[];
}
export interface Workspace {
  organization?: {id:number;name:string};
  permissions: {
    [permission: string]: boolean | number[] | Option[] | Record<string, string[]> | undefined;
    manage_branches: boolean; manage_employees: boolean; view_all_branches: boolean; read_only?: boolean;
    is_owner: boolean; manage_access: boolean; manage_access_organization: boolean;
    manageable_access_branch_ids: number[]; manageable_access_branches: Option[];
    delegable_permissions_by_branch: Record<string, string[]>;
    manage_sms_organization: boolean; manage_leave_organization: boolean;
    manage_schedule_branch_ids: number[]; manageable_schedule_branches: Option[];
  };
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
  const scoped = activeOrganizationId() ? {workspace_organization: activeOrganizationId()!, ...query} : query;
  const search = new URLSearchParams(Object.entries(scoped).filter(([,v]) => v !== '').map(([k,v]) => [k, String(v)]));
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
  const destination = url(path);
  const token = await csrfToken();
  return checked(await fetch(destination, {method, credentials: 'include', headers: {'Content-Type': 'application/json', 'X-CSRFToken': token, Accept: 'application/json'}, body: JSON.stringify(data)}));
}
export async function mutateForm<T>(path: string, data: FormData, method = 'POST'): Promise<T> {
  const destination = url(path);
  const token = await csrfToken();
  return checked(await fetch(destination, {method, credentials: 'include', headers: {'X-CSRFToken': token, Accept: 'application/json'}, body: data}));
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

export async function downloadPdf(path: string, query: Params = {}, filename = 'activity-report.pdf') {
  const response=await fetch(url(path,query),{credentials:'include',cache:'no-store',headers:{Accept:'application/pdf'}});
  if(!response.ok){await checked(response);throw new Error('PDF download failed.');}
  if(!response.headers.get('content-type')?.includes('application/pdf'))throw new Error('The server did not return a PDF. Deploy the updated backend.');
  const objectUrl=URL.createObjectURL(await response.blob());
  const link=document.createElement('a');
  link.href=objectUrl;link.download=filename;document.body.appendChild(link);link.click();link.remove();
  window.setTimeout(()=>URL.revokeObjectURL(objectUrl),1000);
}
