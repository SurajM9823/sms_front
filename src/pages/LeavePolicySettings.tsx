import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {Calculator, Edit2, Plus, ShieldAlert, Trash2, Users} from 'lucide-react';
import {
  LeaveAllocationMode,
  LeaveCalculationPreview,
  LeaveDurationType,
  LeaveOptionsResponse,
  LeavePolicyAssignmentRecord,
  LeaveTypeRecord,
  WeekdayCode,
  get,
  mutate,
} from '../api/workspace';
import {useApp} from '../context/AppContext';
import {useAuth} from '../context/AuthContext';
import {Button} from '../components/ui/Button';
import {ConfirmDialog} from '../components/ui/ConfirmDialog';
import {Drawer} from '../components/ui/Drawer';
import {Field, ToggleSwitch, inputBaseClass} from '../components/ui/FormControls';
import {Modal} from '../components/ui/Modal';
import {StatusBadge} from '../components/ui/StatusBadge';
import {
  ExportActions,
  FilterCard,
  LiveTable,
  Notice,
  ServerPagination,
  filterControlClass,
  message,
  useDirectory,
} from '../components/WorkspaceUI';
import {CANONICAL_WEEKDAYS, formatDateShort, toDateKey} from '../utils/formatters';

interface LeaveTypeDraft {
  name: string;
  code: string;
  description: string;
  is_paid: boolean;
  allocation_mode: LeaveAllocationMode;
  annual_quota: string;
  monthly_accrual_rate: string;
  prorate_on_join: boolean;
  prorate_on_exit: boolean;
  probation_days: string;
  allow_during_probation: boolean;
  carry_forward_limit: string;
  carry_forward_expiry_months: string;
  allow_negative_balance: boolean;
  max_negative_balance: string;
  advance_notice_days: string;
  max_consecutive_days: string;
  requires_attachment: boolean;
  attachment_required_after_days: string;
  allow_half_day: boolean;
  count_intervening_non_working_days: boolean;
  is_active: boolean;
}

const emptyLeaveTypeDraft = (): LeaveTypeDraft => ({
  name: '',
  code: '',
  description: '',
  is_paid: true,
  allocation_mode: 'opening',
  annual_quota: '0',
  monthly_accrual_rate: '',
  prorate_on_join: true,
  prorate_on_exit: false,
  probation_days: '0',
  allow_during_probation: true,
  carry_forward_limit: '0',
  carry_forward_expiry_months: '',
  allow_negative_balance: false,
  max_negative_balance: '0',
  advance_notice_days: '0',
  max_consecutive_days: '',
  requires_attachment: false,
  attachment_required_after_days: '',
  allow_half_day: true,
  count_intervening_non_working_days: false,
  is_active: true,
});

interface AssignmentDraft {
  scope_type: 'branch' | 'employee';
  branch: string;
  employee: string;
  leave_type: string;
  effective_from: string;
  effective_to: string;
  primary_approver: string;
  alternative_approver: string;
  override_weekly_off: boolean;
  weekly_off_days_override: WeekdayCode[];
  annual_quota_override: string;
  allocation_mode_override: '' | LeaveAllocationMode;
  probation_days_override: string;
  allow_during_probation_override: '' | 'true' | 'false';
  carry_forward_limit_override: string;
  allow_negative_balance_override: '' | 'true' | 'false';
  max_negative_balance_override: string;
  advance_notice_days_override: string;
  max_consecutive_days_override: string;
  requires_attachment_override: '' | 'true' | 'false';
  allow_half_day_override: '' | 'true' | 'false';
  count_intervening_non_working_days_override: '' | 'true' | 'false';
  is_active: boolean;
}

const emptyAssignmentDraft = (defaultBranch = ''): AssignmentDraft => ({
  scope_type: 'branch',
  branch: defaultBranch,
  employee: '',
  leave_type: '',
  effective_from: '',
  effective_to: '',
  primary_approver: '',
  alternative_approver: '',
  override_weekly_off: false,
  weekly_off_days_override: [],
  annual_quota_override: '',
  allocation_mode_override: '',
  probation_days_override: '',
  allow_during_probation_override: '',
  carry_forward_limit_override: '',
  allow_negative_balance_override: '',
  max_negative_balance_override: '',
  advance_notice_days_override: '',
  max_consecutive_days_override: '',
  requires_attachment_override: '',
  allow_half_day_override: '',
  count_intervening_non_working_days_override: '',
  is_active: true,
});

const triToBool = (val: '' | 'true' | 'false') =>
  val === '' ? null : val === 'true';
const boolToTri = (val: boolean | null): '' | 'true' | 'false' =>
  val === null ? '' : val ? 'true' : 'false';

export const LeavePolicySettings: React.FC = () => {
  const {user} = useAuth();
  const {pushToast} = useApp();

  const [options, setOptions] = useState<LeaveOptionsResponse | null>(null);
  const [optionsError, setOptionsError] = useState('');

  const loadOptions = useCallback(async () => {
    try {
      const data = await get<LeaveOptionsResponse>('leave/options');
      setOptions(data);
      setOptionsError('');
    } catch (e) {
      setOptionsError(message(e));
    }
  }, []);

  useEffect(() => {
    void loadOptions();
  }, [loadOptions]);

  const canManageTypes = options?.permissions.can_manage_types === true;
  const canManageAssignments = options?.permissions.can_manage_assignments === true;
  const canManageOrg = options?.permissions.can_manage_org === true;

  // Leave Types directory
  const [typeFilters, setTypeFilters] = useState({search: '', status: 'active', is_paid: 'all'});
  const [typePage, setTypePage] = useState(1);
  const [typeSize, setTypeSize] = useState(15);
  const typesDirectory = useDirectory<LeaveTypeRecord>('leave/types', {
    ...typeFilters,
    page: typePage,
    page_size: typeSize,
  });

  // Policy Assignments directory
  const [assignFilters, setAssignFilters] = useState({
    scope_type: 'all',
    branch: 'all',
    leave_type: 'all',
    status: 'active',
  });
  const [assignPage, setAssignPage] = useState(1);
  const [assignSize, setAssignSize] = useState(15);
  const assignDirectory = useDirectory<LeavePolicyAssignmentRecord>('leave/assignments', {
    ...assignFilters,
    page: assignPage,
    page_size: assignSize,
  });

  // Leave Type Modal
  const [typeModalOpen, setTypeModalOpen] = useState(false);
  const [editingType, setEditingType] = useState<LeaveTypeRecord | null>(null);
  const [typeDraft, setTypeDraft] = useState<LeaveTypeDraft>(emptyLeaveTypeDraft);
  const [typeBusy, setTypeBusy] = useState(false);
  const [typeFormError, setTypeFormError] = useState('');
  const [deletingType, setDeletingType] = useState<LeaveTypeRecord | null>(null);

  // Assignment Modal
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [editingAssign, setEditingAssign] = useState<LeavePolicyAssignmentRecord | null>(null);
  const [assignDraft, setAssignDraft] = useState<AssignmentDraft>(() => emptyAssignmentDraft());
  const [assignBusy, setAssignBusy] = useState(false);
  const [assignFormError, setAssignFormError] = useState('');
  const [deletingAssign, setDeletingAssign] = useState<LeavePolicyAssignmentRecord | null>(null);

  // Calculator Drawer
  const [calcOpen, setCalcOpen] = useState(false);
  const todayKey = toDateKey();
  const [calcTypeId, setCalcTypeId] = useState('');
  const [calcBranchId, setCalcBranchId] = useState('');
  const [calcEmployeeId, setCalcEmployeeId] = useState('');
  const [calcStart, setCalcStart] = useState(todayKey);
  const [calcEnd, setCalcEnd] = useState(todayKey);
  const [calcDuration, setCalcDuration] = useState<LeaveDurationType>('full');
  const [calcAsOf, setCalcAsOf] = useState(todayKey);
  const [calcBusy, setCalcBusy] = useState(false);
  const [calcError, setCalcError] = useState('');
  const [calcResult, setCalcResult] = useState<LeaveCalculationPreview | null>(null);

  useEffect(() => {
    if (options && !calcTypeId && options.leave_types.length > 0) {
      setCalcTypeId(String(options.leave_types[0].id));
    }
    if (options && !canManageOrg && user?.branch && !calcBranchId) {
      setCalcBranchId(String(user.branch.id));
    }
  }, [options, calcTypeId, canManageOrg, user?.branch, calcBranchId]);

  const openCreateType = () => {
    setEditingType(null);
    setTypeDraft(emptyLeaveTypeDraft());
    setTypeFormError('');
    setTypeModalOpen(true);
  };

  const openEditType = (row: LeaveTypeRecord) => {
    setEditingType(row);
    setTypeDraft({
      name: row.name,
      code: row.code,
      description: row.description || '',
      is_paid: row.is_paid,
      allocation_mode: row.allocation_mode,
      annual_quota: row.annual_quota,
      monthly_accrual_rate: row.monthly_accrual_rate ?? '',
      prorate_on_join: row.prorate_on_join,
      prorate_on_exit: row.prorate_on_exit,
      probation_days: String(row.probation_days),
      allow_during_probation: row.allow_during_probation,
      carry_forward_limit: row.carry_forward_limit,
      carry_forward_expiry_months:
        row.carry_forward_expiry_months !== null ? String(row.carry_forward_expiry_months) : '',
      allow_negative_balance: row.allow_negative_balance,
      max_negative_balance: row.max_negative_balance,
      advance_notice_days: String(row.advance_notice_days),
      max_consecutive_days: row.max_consecutive_days ?? '',
      requires_attachment: row.requires_attachment,
      attachment_required_after_days: row.attachment_required_after_days ?? '',
      allow_half_day: row.allow_half_day,
      count_intervening_non_working_days: row.count_intervening_non_working_days,
      is_active: row.is_active,
    });
    setTypeFormError('');
    setTypeModalOpen(true);
  };

  const saveLeaveType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageTypes || typeBusy) return;
    setTypeBusy(true);
    setTypeFormError('');
    try {
      const payload = {
        ...typeDraft,
        monthly_accrual_rate: typeDraft.monthly_accrual_rate || null,
        carry_forward_expiry_months: typeDraft.carry_forward_expiry_months || null,
        max_consecutive_days: typeDraft.max_consecutive_days || null,
        attachment_required_after_days: typeDraft.attachment_required_after_days || null,
      };
      await mutate(
        editingType ? `leave/types/${editingType.id}` : 'leave/types',
        payload,
        editingType ? 'PATCH' : 'POST'
      );
      setTypeModalOpen(false);
      typesDirectory.reload();
      await loadOptions();
      pushToast(editingType ? 'Leave type updated' : 'Leave type created', 'success');
    } catch (err) {
      setTypeFormError(message(err));
    } finally {
      setTypeBusy(false);
    }
  };

  const toggleTypeActive = async (row: LeaveTypeRecord) => {
    if (!canManageTypes || typeBusy) return;
    setTypeBusy(true);
    try {
      await mutate(`leave/types/${row.id}`, {is_active: !row.is_active}, 'PATCH');
      typesDirectory.reload();
      await loadOptions();
      pushToast(row.is_active ? 'Leave type deactivated' : 'Leave type activated', 'info');
    } catch (err) {
      pushToast('Unable to update leave type', 'error', message(err));
    } finally {
      setTypeBusy(false);
    }
  };

  const confirmDeleteType = async () => {
    if (!deletingType || typeBusy) return;
    setTypeBusy(true);
    try {
      await mutate(`leave/types/${deletingType.id}`, {}, 'DELETE');
      setDeletingType(null);
      typesDirectory.reload();
      await loadOptions();
      pushToast('Leave type removed', 'info');
    } catch (err) {
      setDeletingType(null);
      pushToast('Cannot delete leave type', 'error', message(err));
    } finally {
      setTypeBusy(false);
    }
  };

  const openCreateAssignment = () => {
    const defaultBranch = user?.branch ? String(user.branch.id) : String(options?.branches[0]?.id || '');
    setEditingAssign(null);
    setAssignDraft(emptyAssignmentDraft(defaultBranch));
    setAssignFormError('');
    setAssignModalOpen(true);
  };

  const openEditAssignment = (row: LeavePolicyAssignmentRecord) => {
    setEditingAssign(row);
    setAssignDraft({
      scope_type: row.scope_type,
      branch: row.branch ? String(row.branch.id) : '',
      employee: row.employee ? String(row.employee.id) : '',
      leave_type: row.leave_type ? String(row.leave_type.id) : '',
      effective_from: row.effective_from || '',
      effective_to: row.effective_to || '',
      primary_approver: row.primary_approver ? String(row.primary_approver.id) : '',
      alternative_approver: row.alternative_approver ? String(row.alternative_approver.id) : '',
      override_weekly_off: row.weekly_off_days_override !== null,
      weekly_off_days_override: row.weekly_off_days_override || [],
      annual_quota_override: row.annual_quota_override ?? '',
      allocation_mode_override: row.allocation_mode_override || '',
      probation_days_override:
        row.probation_days_override !== null ? String(row.probation_days_override) : '',
      allow_during_probation_override: boolToTri(row.allow_during_probation_override),
      carry_forward_limit_override: row.carry_forward_limit_override ?? '',
      allow_negative_balance_override: boolToTri(row.allow_negative_balance_override),
      max_negative_balance_override: row.max_negative_balance_override ?? '',
      advance_notice_days_override:
        row.advance_notice_days_override !== null ? String(row.advance_notice_days_override) : '',
      max_consecutive_days_override: row.max_consecutive_days_override ?? '',
      requires_attachment_override: boolToTri(row.requires_attachment_override),
      allow_half_day_override: boolToTri(row.allow_half_day_override),
      count_intervening_non_working_days_override: boolToTri(
        row.count_intervening_non_working_days_override
      ),
      is_active: row.is_active,
    });
    setAssignFormError('');
    setAssignModalOpen(true);
  };

  const selectedAssignEmployee = useMemo(
    () => (options?.employees || []).find(e => String(e.id) === assignDraft.employee) || null,
    [options?.employees, assignDraft.employee]
  );

  const eligibleApprovers = useMemo(() => {
    const all = options?.approvers || [];
    if (assignDraft.scope_type === 'employee' && selectedAssignEmployee) {
      return all.filter(u => u.id !== selectedAssignEmployee.user_id);
    }
    return all;
  }, [options?.approvers, assignDraft.scope_type, selectedAssignEmployee]);

  const saveAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageAssignments || assignBusy) return;
    setAssignBusy(true);
    setAssignFormError('');
    try {
      const payload = {
        branch: assignDraft.scope_type === 'branch' ? Number(assignDraft.branch) : null,
        employee: assignDraft.scope_type === 'employee' ? Number(assignDraft.employee) : null,
        leave_type: assignDraft.leave_type ? Number(assignDraft.leave_type) : null,
        effective_from: assignDraft.effective_from || null,
        effective_to: assignDraft.effective_to || null,
        primary_approver: assignDraft.primary_approver ? Number(assignDraft.primary_approver) : null,
        alternative_approver: assignDraft.alternative_approver
          ? Number(assignDraft.alternative_approver)
          : null,
        weekly_off_days_override: assignDraft.override_weekly_off
          ? assignDraft.weekly_off_days_override
          : null,
        annual_quota_override: assignDraft.annual_quota_override || null,
        allocation_mode_override: assignDraft.allocation_mode_override || '',
        probation_days_override: assignDraft.probation_days_override || null,
        allow_during_probation_override: triToBool(assignDraft.allow_during_probation_override),
        carry_forward_limit_override: assignDraft.carry_forward_limit_override || null,
        allow_negative_balance_override: triToBool(assignDraft.allow_negative_balance_override),
        max_negative_balance_override: assignDraft.max_negative_balance_override || null,
        advance_notice_days_override: assignDraft.advance_notice_days_override || null,
        max_consecutive_days_override: assignDraft.max_consecutive_days_override || null,
        requires_attachment_override: triToBool(assignDraft.requires_attachment_override),
        allow_half_day_override: triToBool(assignDraft.allow_half_day_override),
        count_intervening_non_working_days_override: triToBool(
          assignDraft.count_intervening_non_working_days_override
        ),
        is_active: assignDraft.is_active,
      };
      await mutate(
        editingAssign ? `leave/assignments/${editingAssign.id}` : 'leave/assignments',
        payload,
        editingAssign ? 'PATCH' : 'POST'
      );
      setAssignModalOpen(false);
      assignDirectory.reload();
      pushToast(editingAssign ? 'Policy assignment updated' : 'Policy assignment created', 'success');
    } catch (err) {
      setAssignFormError(message(err));
    } finally {
      setAssignBusy(false);
    }
  };

  const confirmDeleteAssignment = async () => {
    if (!deletingAssign || assignBusy) return;
    setAssignBusy(true);
    try {
      await mutate(`leave/assignments/${deletingAssign.id}`, {}, 'DELETE');
      setDeletingAssign(null);
      assignDirectory.reload();
      pushToast('Policy assignment removed', 'info');
    } catch (err) {
      setDeletingAssign(null);
      pushToast('Unable to remove assignment', 'error', message(err));
    } finally {
      setAssignBusy(false);
    }
  };

  const runCalculator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (calcBusy) return;
    if (!calcTypeId) {
      setCalcError('Create or select a leave type first.');
      return;
    }
    setCalcBusy(true);
    setCalcError('');
    try {
      const result = await mutate<LeaveCalculationPreview>('leave/calculate-preview', {
        leave_type: Number(calcTypeId),
        start_date: calcStart,
        end_date: calcEnd,
        duration_type: calcDuration,
        as_of_date: calcAsOf,
        ...(calcEmployeeId ? {employee: Number(calcEmployeeId)} : {}),
        ...(!calcEmployeeId && calcBranchId ? {branch: Number(calcBranchId)} : {}),
      });
      setCalcResult(result);
    } catch (err) {
      setCalcError(message(err));
      setCalcResult(null);
    } finally {
      setCalcBusy(false);
    }
  };

  const formatOverrideSummary = (row: LeavePolicyAssignmentRecord) => {
    const items: string[] = [];
    if (row.annual_quota_override !== null) items.push(`Quota: ${row.annual_quota_override}`);
    if (row.allocation_mode_override) items.push(`Mode: ${row.allocation_mode_override}`);
    if (row.probation_days_override !== null) items.push(`Probation: ${row.probation_days_override}d`);
    if (row.carry_forward_limit_override !== null) items.push(`CF: ${row.carry_forward_limit_override}`);
    if (row.allow_negative_balance_override !== null)
      items.push(row.allow_negative_balance_override ? 'Negative OK' : 'No negative');
    if (row.advance_notice_days_override !== null) items.push(`Notice: ${row.advance_notice_days_override}d`);
    if (row.max_consecutive_days_override !== null) items.push(`Max: ${row.max_consecutive_days_override}d`);
    if (row.allow_half_day_override !== null)
      items.push(row.allow_half_day_override ? 'Half-day' : 'Full-day only');
    if (row.count_intervening_non_working_days_override !== null)
      items.push(row.count_intervening_non_working_days_override ? 'Sandwich on' : 'Sandwich off');
    if (row.weekly_off_days_override !== null) {
      const labels = row.weekly_off_days_override.join(', ') || 'None';
      items.push(`Offs: ${labels}`);
    }
    return items.length ? items.join(' · ') : 'Approvers only (inherits rules)';
  };

  return (
    <div className="space-y-6">
      <Notice error={optionsError} />

      {/* 1. LEAVE TYPES */}
      <section className="bg-white border border-slate-200 rounded-[6px] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-[14.5px] font-semibold text-[#0F172A]">Leave Types &amp; Organization Policies</h2>
            <p className="text-[12px] text-slate-600">
              Define paid/unpaid leave types, accrual, probation, carry-forward, notice, attachment, and non-working day rules.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ExportActions path="leave/types" query={typeFilters} disabled={typesDirectory.loading} />
            <Button
              size="sm"
              variant="secondary"
              icon={<Calculator className="w-3.5 h-3.5" />}
              onClick={() => setCalcOpen(true)}
            >
              Leave Calculator
            </Button>
            {canManageTypes && (
              <Button
                size="sm"
                variant="primary"
                icon={<Plus className="w-3.5 h-3.5" />}
                onClick={openCreateType}
              >
                Add Leave Type
              </Button>
            )}
          </div>
        </div>

        <FilterCard
          summary={
            <span>
              <strong className="font-semibold text-[#0F172A]">Total Leave Types:</strong>{' '}
              {typesDirectory.data.count}
            </span>
          }
        >
          <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
            <span className="font-medium text-slate-600">Search:</span>
            <input
              aria-label="Search leave types"
              className={filterControlClass}
              value={typeFilters.search}
              onChange={e => {
                setTypeFilters(p => ({...p, search: e.target.value}));
                setTypePage(1);
              }}
            />
          </label>
          <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
            <span className="font-medium text-slate-600">Pay Type:</span>
            <select
              aria-label="Leave pay type filter"
              className={filterControlClass}
              value={typeFilters.is_paid}
              onChange={e => {
                setTypeFilters(p => ({...p, is_paid: e.target.value}));
                setTypePage(1);
              }}
            >
              <option value="all">All</option>
              <option value="true">Paid</option>
              <option value="false">Unpaid</option>
            </select>
          </label>
          <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
            <span className="font-medium text-slate-600">Status:</span>
            <select
              aria-label="Leave type status filter"
              className={filterControlClass}
              value={typeFilters.status}
              onChange={e => {
                setTypeFilters(p => ({...p, status: e.target.value}));
                setTypePage(1);
              }}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="all">All</option>
            </select>
          </label>
        </FilterCard>

        <LiveTable
          rows={typesDirectory.data.results}
          loading={typesDirectory.loading}
          error={typesDirectory.error}
          columns={[
            {
              label: 'Leave Type',
              cell: r => (
                <div>
                  <span className="font-medium text-[#0F172A]">{r.name}</span>
                  <div className="text-[11px] font-mono text-slate-500">{r.code}</div>
                </div>
              ),
            },
            {
              label: 'Pay',
              cell: r => (
                <span
                  className={`inline-flex px-2 py-0.5 rounded-[4px] text-[11.5px] font-medium ${
                    r.is_paid ? 'bg-emerald-50 text-[#15803D]' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {r.is_paid ? 'Paid' : 'Unpaid'}
                </span>
              ),
            },
            {
              label: 'Entitlement & Accrual',
              cell: r => (
                <div className="tabular-nums">
                  <div className="font-medium">{r.annual_quota} days/yr</div>
                  <div className="text-[11px] text-slate-500">
                    {r.allocation_mode === 'monthly_accrual'
                      ? `Monthly accrual${r.monthly_accrual_rate ? ` (${r.monthly_accrual_rate}/mo)` : ''}`
                      : 'Opening allocation'}
                  </div>
                </div>
              ),
            },
            {
              label: 'Policy Rules',
              cell: r => (
                <div className="text-[11.5px] text-slate-600 space-y-0.5">
                  <div>
                    {r.allow_half_day ? 'Half-day OK' : 'Full-day only'} · Notice: {r.advance_notice_days}d
                    {r.max_consecutive_days ? ` · Max: ${r.max_consecutive_days}d` : ''}
                  </div>
                  <div>
                    CF: {r.carry_forward_limit}d · Probation: {r.probation_days}d (
                    {r.allow_during_probation ? 'eligible' : 'blocked'})
                  </div>
                  <div>
                    {r.requires_attachment ? 'Attachment required' : 'No attachment'} ·{' '}
                    {r.count_intervening_non_working_days ? 'Counts intervening offs' : 'Excludes offs'}
                  </div>
                </div>
              ),
            },
            {
              label: 'Status',
              cell: r => <StatusBadge status={r.is_active ? 'Active' : 'Inactive'} />,
            },
            ...(canManageTypes
              ? [
                  {
                    label: 'Actions',
                    cell: (r: LeaveTypeRecord) => (
                      <div className="flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Edit ${r.name}`}
                          icon={<Edit2 className="w-3.5 h-3.5" />}
                          onClick={() => openEditType(r)}
                        />
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={typeBusy}
                          onClick={() => void toggleTypeActive(r)}
                        >
                          {r.is_active ? 'Deactivate' : 'Activate'}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Remove ${r.name}`}
                          disabled={typeBusy}
                          icon={<Trash2 className="w-3.5 h-3.5 text-[#B91C1C]" />}
                          onClick={() => setDeletingType(r)}
                        />
                      </div>
                    ),
                  },
                ]
              : []),
          ]}
        />

        <ServerPagination
          data={typesDirectory.data}
          setPage={setTypePage}
          setSize={value => {
            setTypeSize(value);
            setTypePage(1);
          }}
        />
      </section>

      {/* 2. BRANCH & EMPLOYEE POLICY & APPROVER OVERRIDES */}
      <section className="bg-white border border-slate-200 rounded-[6px] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#1E3A8A]" />
            <div>
              <h2 className="text-[14.5px] font-semibold text-[#0F172A]">
                Branch &amp; Employee Policy / Approver Overrides
              </h2>
              <p className="text-[12px] text-slate-600">
                Assign branch-level or employee-level policy overrides, custom weekly offs, and primary/alternative approvers.
              </p>
            </div>
          </div>
          {canManageAssignments && (
            <Button
              size="sm"
              variant="primary"
              icon={<Plus className="w-3.5 h-3.5" />}
              onClick={openCreateAssignment}
            >
              Add Override / Approver
            </Button>
          )}
        </div>

        <FilterCard
          summary={
            <span>
              <strong className="font-semibold text-[#0F172A]">Total Overrides:</strong>{' '}
              {assignDirectory.data.count}
            </span>
          }
        >
          <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
            <span className="font-medium text-slate-600">Scope:</span>
            <select
              aria-label="Assignment scope filter"
              className={filterControlClass}
              value={assignFilters.scope_type}
              onChange={e => {
                setAssignFilters(p => ({...p, scope_type: e.target.value}));
                setAssignPage(1);
              }}
            >
              <option value="all">All scopes</option>
              <option value="branch">Branch</option>
              <option value="employee">Employee</option>
            </select>
          </label>
          <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
            <span className="font-medium text-slate-600">Leave Type:</span>
            <select
              aria-label="Assignment leave type filter"
              className={filterControlClass}
              value={assignFilters.leave_type}
              onChange={e => {
                setAssignFilters(p => ({...p, leave_type: e.target.value}));
                setAssignPage(1);
              }}
            >
              <option value="all">All leave types</option>
              <option value="none">Generic (All types)</option>
              {(options?.leave_types || []).map(lt => (
                <option key={lt.id} value={String(lt.id)}>
                  {lt.name}
                </option>
              ))}
            </select>
          </label>
          <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
            <span className="font-medium text-slate-600">Status:</span>
            <select
              aria-label="Assignment status filter"
              className={filterControlClass}
              value={assignFilters.status}
              onChange={e => {
                setAssignFilters(p => ({...p, status: e.target.value}));
                setAssignPage(1);
              }}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="all">All</option>
            </select>
          </label>
        </FilterCard>

        <LiveTable
          rows={assignDirectory.data.results}
          loading={assignDirectory.loading}
          error={assignDirectory.error}
          columns={[
            {
              label: 'Target',
              cell: r => (
                <div>
                  <span
                    className={`inline-flex px-1.5 py-0.5 rounded text-[11px] font-medium mr-1.5 ${
                      r.scope_type === 'employee'
                        ? 'bg-blue-50 text-[#1E3A8A]'
                        : 'bg-teal-50 text-[#0e6b6e]'
                    }`}
                  >
                    {r.scope_type === 'employee' ? 'Employee' : 'Branch'}
                  </span>
                  <span className="font-medium text-[#0F172A]">
                    {r.scope_type === 'employee' ? r.employee?.name : r.branch?.name}
                  </span>
                  {r.scope_type === 'employee' && r.employee && (
                    <div className="text-[11px] text-slate-500">{r.employee.branch_name}</div>
                  )}
                </div>
              ),
            },
            {
              label: 'Leave Type',
              cell: r => r.leave_type ? `${r.leave_type.name} (${r.leave_type.code})` : 'All leave types',
            },
            {
              label: 'Overrides',
              cell: r => <span className="text-[12px] text-slate-700">{formatOverrideSummary(r)}</span>,
            },
            {
              label: 'Approvers',
              cell: r => (
                <div className="text-[12px]">
                  <div>Primary: {r.primary_approver?.name || 'Inherit / Owner'}</div>
                  {r.alternative_approver && (
                    <div className="text-[11px] text-slate-500">Alt: {r.alternative_approver.name}</div>
                  )}
                </div>
              ),
            },
            {
              label: 'Effective Window',
              cell: r =>
                r.effective_from || r.effective_to
                  ? `${r.effective_from ? formatDateShort(r.effective_from) : 'Any'} – ${r.effective_to ? formatDateShort(r.effective_to) : 'Ongoing'}`
                  : 'Always',
            },
            {
              label: 'Status',
              cell: r => <StatusBadge status={r.is_active ? 'Active' : 'Inactive'} />,
            },
            ...(canManageAssignments
              ? [
                  {
                    label: 'Actions',
                    cell: (r: LeavePolicyAssignmentRecord) => (
                      <div className="flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Edit assignment ${r.id}`}
                          icon={<Edit2 className="w-3.5 h-3.5" />}
                          onClick={() => openEditAssignment(r)}
                        />
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Remove assignment ${r.id}`}
                          disabled={assignBusy}
                          icon={<Trash2 className="w-3.5 h-3.5 text-[#B91C1C]" />}
                          onClick={() => setDeletingAssign(r)}
                        />
                      </div>
                    ),
                  },
                ]
              : []),
          ]}
        />

        <ServerPagination
          data={assignDirectory.data}
          setPage={setAssignPage}
          setSize={value => {
            setAssignSize(value);
            setAssignPage(1);
          }}
        />
      </section>

      {/* LEAVE TYPE CREATE/EDIT MODAL */}
      <Modal
        open={typeModalOpen}
        onClose={() => !typeBusy && setTypeModalOpen(false)}
        title={editingType ? `Edit Leave Type — ${editingType.name}` : 'Create Leave Type'}
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={saveLeaveType} className="space-y-4">
          <Notice error={typeFormError} />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Leave Type Name" required>
              <input
                type="text"
                aria-label="Leave Type Name"
                required
                maxLength={100}
                value={typeDraft.name}
                onChange={e => setTypeDraft(p => ({...p, name: e.target.value}))}
                className={inputBaseClass}
              />
            </Field>
            <Field label="Code" required>
              <input
                type="text"
                aria-label="Leave Type Code"
                required
                maxLength={30}
                value={typeDraft.code}
                onChange={e => setTypeDraft(p => ({...p, code: e.target.value.toUpperCase()}))}
                className={inputBaseClass}
              />
            </Field>
            <Field label="Allocation Mode" required>
              <select
                aria-label="Allocation Mode"
                value={typeDraft.allocation_mode}
                onChange={e =>
                  setTypeDraft(p => ({...p, allocation_mode: e.target.value as LeaveAllocationMode}))
                }
                className={inputBaseClass}
              >
                <option value="opening">Opening annual allocation</option>
                <option value="monthly_accrual">Monthly accrual</option>
              </select>
            </Field>
          </div>

          <Field label="Description">
            <input
              type="text"
              aria-label="Description"
              maxLength={500}
              value={typeDraft.description}
              onChange={e => setTypeDraft(p => ({...p, description: e.target.value}))}
              className={inputBaseClass}
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <Field label="Annual Quota (days)" required>
              <input
                type="number"
                step="0.5"
                min="0"
                aria-label="Annual Quota"
                required
                value={typeDraft.annual_quota}
                onChange={e => setTypeDraft(p => ({...p, annual_quota: e.target.value}))}
                className={inputBaseClass}
              />
            </Field>
            <Field label="Monthly Rate (optional)">
              <input
                type="number"
                step="0.01"
                min="0"
                aria-label="Monthly Accrual Rate"
                disabled={typeDraft.allocation_mode !== 'monthly_accrual'}
                value={typeDraft.monthly_accrual_rate}
                onChange={e => setTypeDraft(p => ({...p, monthly_accrual_rate: e.target.value}))}
                className={inputBaseClass}
              />
            </Field>
            <Field label="Probation Days">
              <input
                type="number"
                min="0"
                max="1095"
                aria-label="Probation Days"
                value={typeDraft.probation_days}
                onChange={e => setTypeDraft(p => ({...p, probation_days: e.target.value}))}
                className={inputBaseClass}
              />
            </Field>
            <Field label="Advance Notice (days)">
              <input
                type="number"
                min="0"
                max="365"
                aria-label="Advance Notice Days"
                value={typeDraft.advance_notice_days}
                onChange={e => setTypeDraft(p => ({...p, advance_notice_days: e.target.value}))}
                className={inputBaseClass}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <Field label="Carry-Forward Limit">
              <input
                type="number"
                step="0.5"
                min="0"
                aria-label="Carry-Forward Limit"
                value={typeDraft.carry_forward_limit}
                onChange={e => setTypeDraft(p => ({...p, carry_forward_limit: e.target.value}))}
                className={inputBaseClass}
              />
            </Field>
            <Field label="CF Expiry (months)">
              <input
                type="number"
                min="1"
                max="36"
                aria-label="Carry-Forward Expiry Months"
                value={typeDraft.carry_forward_expiry_months}
                onChange={e =>
                  setTypeDraft(p => ({...p, carry_forward_expiry_months: e.target.value}))
                }
                className={inputBaseClass}
              />
            </Field>
            <Field label="Max Consecutive Days">
              <input
                type="number"
                step="0.5"
                min="0.5"
                aria-label="Max Consecutive Days"
                value={typeDraft.max_consecutive_days}
                onChange={e => setTypeDraft(p => ({...p, max_consecutive_days: e.target.value}))}
                className={inputBaseClass}
              />
            </Field>
            <Field label="Max Negative Balance">
              <input
                type="number"
                step="0.5"
                min="0"
                aria-label="Max Negative Balance"
                disabled={!typeDraft.allow_negative_balance}
                value={typeDraft.max_negative_balance}
                onChange={e => setTypeDraft(p => ({...p, max_negative_balance: e.target.value}))}
                className={inputBaseClass}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Attachment Required After (days, optional)">
              <input
                type="number"
                step="0.5"
                min="0"
                aria-label="Attachment Required After Days"
                disabled={!typeDraft.requires_attachment}
                value={typeDraft.attachment_required_after_days}
                onChange={e =>
                  setTypeDraft(p => ({...p, attachment_required_after_days: e.target.value}))
                }
                className={inputBaseClass}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 border-t border-slate-100 pt-3">
            {[
              ['is_paid', 'Paid Leave'],
              ['allow_half_day', 'Allow Half-Day Leave'],
              ['prorate_on_join', 'Prorate on Join'],
              ['prorate_on_exit', 'Prorate on Exit'],
              ['allow_during_probation', 'Eligible During Probation'],
              ['allow_negative_balance', 'Allow Negative Balance'],
              ['requires_attachment', 'Require Supporting Attachment'],
              ['count_intervening_non_working_days', 'Count Intervening Offs/Holidays'],
              ['is_active', 'Leave Type Active'],
            ].map(([key, label]) => (
              <label key={key} className="flex items-center justify-between gap-2 text-[12.5px] text-slate-800 border border-slate-200 rounded-[4px] px-3 py-2">
                <span>{label}</span>
                <ToggleSwitch
                  checked={Boolean(typeDraft[key as keyof LeaveTypeDraft])}
                  ariaLabel={label}
                  onChange={v => setTypeDraft(p => ({...p, [key]: v}))}
                />
              </label>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button size="sm" variant="secondary" disabled={typeBusy} onClick={() => setTypeModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" variant="primary" disabled={typeBusy}>
              {typeBusy ? 'Saving...' : editingType ? 'Save Leave Type' : 'Create Leave Type'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ASSIGNMENT CREATE/EDIT MODAL */}
      <Modal
        open={assignModalOpen}
        onClose={() => !assignBusy && setAssignModalOpen(false)}
        title={editingAssign ? 'Edit Policy / Approver Override' : 'Add Policy / Approver Override'}
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={saveAssignment} className="space-y-4">
          <Notice error={assignFormError} />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Target Scope" required>
              <select
                aria-label="Assignment Target Scope"
                value={assignDraft.scope_type}
                onChange={e =>
                  setAssignDraft(p => ({
                    ...p,
                    scope_type: e.target.value as 'branch' | 'employee',
                  }))
                }
                className={inputBaseClass}
              >
                <option value="branch">Branch</option>
                <option value="employee">Employee</option>
              </select>
            </Field>

            {assignDraft.scope_type === 'branch' ? (
              <Field label="Branch" required>
                <select
                  aria-label="Assignment Branch"
                  required
                  value={assignDraft.branch}
                  onChange={e => setAssignDraft(p => ({...p, branch: e.target.value}))}
                  className={inputBaseClass}
                >
                  <option value="">Choose branch...</option>
                  {(options?.branches || []).map(b => (
                    <option key={b.id} value={String(b.id)}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </Field>
            ) : (
              <Field label="Employee" required>
                <select
                  aria-label="Assignment Employee"
                  required
                  value={assignDraft.employee}
                  onChange={e => {
                    const empId = e.target.value;
                    const emp = (options?.employees || []).find(item => String(item.id) === empId);
                    setAssignDraft(p => ({
                      ...p,
                      employee: empId,
                      primary_approver:
                        emp && String(emp.user_id) === p.primary_approver ? '' : p.primary_approver,
                      alternative_approver:
                        emp && String(emp.user_id) === p.alternative_approver
                          ? ''
                          : p.alternative_approver,
                    }));
                  }}
                  className={inputBaseClass}
                >
                  <option value="">Choose employee...</option>
                  {(options?.employees || []).map(emp => (
                    <option key={emp.id} value={String(emp.id)}>
                      {emp.name} ({emp.branch_name})
                    </option>
                  ))}
                </select>
              </Field>
            )}

            <Field label="Leave Type">
              <select
                aria-label="Assignment Leave Type"
                value={assignDraft.leave_type}
                onChange={e => setAssignDraft(p => ({...p, leave_type: e.target.value}))}
                className={inputBaseClass}
              >
                <option value="">All leave types (Generic)</option>
                {(options?.leave_types || []).map(lt => (
                  <option key={lt.id} value={String(lt.id)}>
                    {lt.name} ({lt.code})
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Primary Approver">
              <select
                aria-label="Primary Approver"
                value={assignDraft.primary_approver}
                onChange={e => setAssignDraft(p => ({...p, primary_approver: e.target.value}))}
                className={inputBaseClass}
              >
                <option value="">Inherit / Organization Owner</option>
                {eligibleApprovers.map(u => (
                  <option key={u.id} value={String(u.id)}>
                    {u.name} ({u.branch_name})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Alternative Approver">
              <select
                aria-label="Alternative Approver"
                value={assignDraft.alternative_approver}
                onChange={e => setAssignDraft(p => ({...p, alternative_approver: e.target.value}))}
                className={inputBaseClass}
              >
                <option value="">None</option>
                {eligibleApprovers
                  .filter(u => String(u.id) !== assignDraft.primary_approver)
                  .map(u => (
                    <option key={u.id} value={String(u.id)}>
                      {u.name} ({u.branch_name})
                    </option>
                  ))}
              </select>
            </Field>
          </div>

          <p className="text-[11.5px] text-slate-500 flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-[#1E3A8A]" />
            Self-approval is automatically blocked; employees cannot be selected as their own approvers.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Effective From">
              <input
                type="date"
                aria-label="Effective From"
                value={assignDraft.effective_from}
                onChange={e => setAssignDraft(p => ({...p, effective_from: e.target.value}))}
                className={inputBaseClass}
              />
            </Field>
            <Field label="Effective To">
              <input
                type="date"
                aria-label="Effective To"
                value={assignDraft.effective_to}
                onChange={e => setAssignDraft(p => ({...p, effective_to: e.target.value}))}
                className={inputBaseClass}
              />
            </Field>
          </div>

          <div className="border border-slate-200 rounded-[4px] p-3 space-y-2.5 bg-slate-50/50">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12.5px] font-medium text-[#0F172A]">
                Override Weekly Off Days (Optional)
              </span>
              <ToggleSwitch
                checked={assignDraft.override_weekly_off}
                ariaLabel="Override weekly off days"
                onChange={v => setAssignDraft(p => ({...p, override_weekly_off: v}))}
              />
            </div>
            {assignDraft.override_weekly_off && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {CANONICAL_WEEKDAYS.map(day => {
                  const checked = assignDraft.weekly_off_days_override.includes(day.code);
                  return (
                    <label key={day.code} className="flex items-center gap-2 text-[12px] text-slate-700">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setAssignDraft(p => ({
                            ...p,
                            weekly_off_days_override: checked
                              ? p.weekly_off_days_override.filter(c => c !== day.code)
                              : [...p.weekly_off_days_override, day.code],
                          }))
                        }
                      />
                      <span>{day.label}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <details className="border border-slate-200 rounded-[4px] p-3">
            <summary className="text-[12.5px] font-medium text-[#0F172A] cursor-pointer">
              Optional Policy Rule Overrides (leave blank to inherit)
            </summary>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
              <Field label="Annual Quota Override">
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={assignDraft.annual_quota_override}
                  onChange={e => setAssignDraft(p => ({...p, annual_quota_override: e.target.value}))}
                  className={inputBaseClass}
                />
              </Field>
              <Field label="Probation Days Override">
                <input
                  type="number"
                  min="0"
                  value={assignDraft.probation_days_override}
                  onChange={e => setAssignDraft(p => ({...p, probation_days_override: e.target.value}))}
                  className={inputBaseClass}
                />
              </Field>
              <Field label="Advance Notice Override">
                <input
                  type="number"
                  min="0"
                  value={assignDraft.advance_notice_days_override}
                  onChange={e =>
                    setAssignDraft(p => ({...p, advance_notice_days_override: e.target.value}))
                  }
                  className={inputBaseClass}
                />
              </Field>
              <Field label="Max Consecutive Override">
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  value={assignDraft.max_consecutive_days_override}
                  onChange={e =>
                    setAssignDraft(p => ({...p, max_consecutive_days_override: e.target.value}))
                  }
                  className={inputBaseClass}
                />
              </Field>
              <Field label="Carry-Forward Override">
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={assignDraft.carry_forward_limit_override}
                  onChange={e =>
                    setAssignDraft(p => ({...p, carry_forward_limit_override: e.target.value}))
                  }
                  className={inputBaseClass}
                />
              </Field>
              <Field label="Count Intervening Offs">
                <select
                  value={assignDraft.count_intervening_non_working_days_override}
                  onChange={e =>
                    setAssignDraft(p => ({
                      ...p,
                      count_intervening_non_working_days_override: e.target.value as '' | 'true' | 'false',
                    }))
                  }
                  className={inputBaseClass}
                >
                  <option value="">Inherit</option>
                  <option value="true">Yes</option>
                  <option value="false">No</option>
                </select>
              </Field>
            </div>
          </details>

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[12.5px] font-medium text-[#0F172A]">Override Active</span>
            <ToggleSwitch
              checked={assignDraft.is_active}
              ariaLabel="Override active"
              onChange={v => setAssignDraft(p => ({...p, is_active: v}))}
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button size="sm" variant="secondary" disabled={assignBusy} onClick={() => setAssignModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" variant="primary" disabled={assignBusy}>
              {assignBusy ? 'Saving...' : 'Save Override'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* LEAVE CALCULATOR PREVIEW DRAWER */}
      <Drawer
        open={calcOpen}
        onClose={() => setCalcOpen(false)}
        title="Leave Calculator Preview"
        subtitle="Simulate working-day leave counts, holiday/weekly-off exclusions, intervening rules, and approvers."
        widthClass="max-w-2xl"
      >
        <form onSubmit={runCalculator} className="space-y-4">
          <Notice error={calcError} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Leave Type" required>
              <select
                aria-label="Calculator Leave Type"
                required
                value={calcTypeId}
                onChange={e => setCalcTypeId(e.target.value)}
                className={inputBaseClass}
              >
                <option value="">Choose leave type...</option>
                {(options?.leave_types || []).map(lt => (
                  <option key={lt.id} value={String(lt.id)}>
                    {lt.name} ({lt.code})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Duration Type">
              <select
                aria-label="Calculator Duration Type"
                value={calcDuration}
                onChange={e => setCalcDuration(e.target.value as LeaveDurationType)}
                className={inputBaseClass}
              >
                <option value="full">Full day</option>
                <option value="half_am">Half day (Morning / AM)</option>
                <option value="half_pm">Half day (Afternoon / PM)</option>
              </select>
            </Field>
          </div>

          {(canManageOrg || canManageAssignments) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Branch (optional)">
                <select
                  aria-label="Calculator Branch"
                  value={calcBranchId}
                  onChange={e => {
                    setCalcBranchId(e.target.value);
                    setCalcEmployeeId('');
                  }}
                  className={inputBaseClass}
                >
                  <option value="">Organization Default / Auto</option>
                  {(options?.branches || []).map(b => (
                    <option key={b.id} value={String(b.id)}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Employee (optional)">
                <select
                  aria-label="Calculator Employee"
                  value={calcEmployeeId}
                  onChange={e => setCalcEmployeeId(e.target.value)}
                  className={inputBaseClass}
                >
                  <option value="">None (Branch / Org rule only)</option>
                  {(options?.employees || [])
                    .filter(emp => !calcBranchId || String(emp.branch_id) === calcBranchId)
                    .map(emp => (
                      <option key={emp.id} value={String(emp.id)}>
                        {emp.name} ({emp.branch_name})
                      </option>
                    ))}
                </select>
              </Field>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Start Date" required>
              <input
                type="date"
                aria-label="Calculator Start Date"
                required
                value={calcStart}
                onChange={e => setCalcStart(e.target.value)}
                className={inputBaseClass}
              />
            </Field>
            <Field label="End Date" required>
              <input
                type="date"
                aria-label="Calculator End Date"
                required
                value={calcEnd}
                onChange={e => setCalcEnd(e.target.value)}
                className={inputBaseClass}
              />
            </Field>
            <Field label="As-Of Date (for notice/accrual)">
              <input
                type="date"
                aria-label="Calculator As-Of Date"
                value={calcAsOf}
                onChange={e => setCalcAsOf(e.target.value)}
                className={inputBaseClass}
              />
            </Field>
          </div>

          <div className="flex justify-end">
            <Button type="submit" variant="primary" size="sm" disabled={calcBusy}>
              {calcBusy ? 'Calculating...' : 'Calculate Leave'}
            </Button>
          </div>
        </form>

        {calcResult && (
          <div className="mt-5 space-y-4 border-t border-slate-200 pt-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {[
                ['Chargeable Days', calcResult.charged_days],
                ['Calendar Days', String(calcResult.calendar_days)],
                ['Working Days', String(calcResult.working_days)],
                ['Holidays Excluded', String(calcResult.holiday_days)],
                ['Weekly Offs Excluded', String(calcResult.weekly_off_days)],
                ['Intervening Counted', String(calcResult.intervening_counted_days)],
              ].map(([label, val]) => (
                <div key={label} className="rounded-[4px] border border-slate-200 bg-slate-50/70 p-2.5">
                  <div className="text-[11px] text-slate-500">{label}</div>
                  <div className="text-[16px] font-bold text-[#0F172A] tabular-nums">{val}</div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={calcResult.eligible ? 'Active' : 'Warning'} />
              <span className="text-[12.5px] font-medium text-[#0F172A]">
                {calcResult.eligible ? 'Eligible under active policy' : 'Policy warnings detected'}
              </span>
              {calcResult.attachment_required && (
                <span className="text-[11.5px] px-2 py-0.5 rounded bg-amber-50 text-[#B45309] font-medium">
                  Attachment required
                </span>
              )}
            </div>

            {calcResult.warnings.length > 0 && (
              <ul className="rounded bg-amber-50 border border-amber-200 p-3 text-[12px] text-[#B45309] list-disc pl-6 space-y-1">
                {calcResult.warnings.map(w => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            )}

            <div className="rounded-[4px] border border-slate-200 p-3 text-[12px] space-y-1 bg-white">
              <div>
                <strong className="text-[#0F172A]">Approvers:</strong>{' '}
                {calcResult.approvers.effective_approvers.map(a => a.name).join(' → ') || 'None available'}
                {calcResult.approvers.self_approval_blocked && (
                  <span className="ml-2 text-[#1E3A8A]">(Self-approval skipped)</span>
                )}
              </div>
              <div>
                <strong className="text-[#0F172A]">Entitlement Preview:</strong>{' '}
                {calcResult.entitlement.entitled_days} / {calcResult.entitlement.annual_quota} days (
                {calcResult.entitlement.allocation_mode === 'monthly_accrual'
                  ? 'Monthly accrual'
                  : 'Opening'}
                {calcResult.entitlement.prorated ? ', prorated' : ''})
              </div>
              <div>
                <strong className="text-[#0F172A]">Weekly Off Schedule:</strong>{' '}
                {calcResult.effective_policy.weekly_off_days.join(', ') || 'None'} (
                {calcResult.effective_policy.weekly_off_source})
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-[4px]">
              <table className="w-full text-left text-[12px] border-collapse">
                <thead className="bg-[#0e6b6e] text-white">
                  <tr className="divide-x divide-[#0a5457]">
                    <th className="px-2.5 py-2">Date</th>
                    <th className="px-2.5 py-2">Day</th>
                    <th className="px-2.5 py-2">Counted</th>
                    <th className="px-2.5 py-2">Weight</th>
                    <th className="px-2.5 py-2">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {calcResult.day_breakdown.map(d => (
                    <tr key={d.date} className="divide-x divide-slate-200">
                      <td className="px-2.5 py-1.5 tabular-nums whitespace-nowrap">{d.date}</td>
                      <td className="px-2.5 py-1.5">{d.weekday_label}</td>
                      <td className="px-2.5 py-1.5">
                        {d.counted ? (
                          <span className="text-[#15803D] font-medium">Yes</span>
                        ) : (
                          <span className="text-slate-500">No</span>
                        )}
                      </td>
                      <td className="px-2.5 py-1.5 tabular-nums">{d.weight}</td>
                      <td className="px-2.5 py-1.5 text-slate-700">{d.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={Boolean(deletingType)}
        title="Remove Leave Type"
        message={`Remove "${deletingType?.name || ''}" (${deletingType?.code || ''})?`}
        confirmLabel="Remove"
        onConfirm={() => void confirmDeleteType()}
        onCancel={() => !typeBusy && setDeletingType(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingAssign)}
        title="Remove Override"
        message="Remove this policy/approver override?"
        confirmLabel="Remove"
        onConfirm={() => void confirmDeleteAssignment()}
        onCancel={() => !assignBusy && setDeletingAssign(null)}
      />
    </div>
  );
};
