import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {CalendarDays, ChevronLeft, ChevronRight, FileText, History, Lock, Plus, Upload} from 'lucide-react';
import {
  get,
  mutate,
  mutateForm,
  LeaveBalanceRecord,
  LeaveCalculationPreview,
  LeaveOptionsResponse,
  LeaveRequestRecord,
  LeaveRequestStatus,
  LeaveSummaryResponse,
} from '../api/workspace';
import {useApp} from '../context/AppContext';
import {Button} from '../components/ui/Button';
import {ConfirmDialog} from '../components/ui/ConfirmDialog';
import {Drawer} from '../components/ui/Drawer';
import {Field, inputBaseClass} from '../components/ui/FormControls';
import {Modal} from '../components/ui/Modal';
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
import {CalendarEvent, addDays, dayKey, label, monthStart, shiftMonth, weekStart} from '../components/calendarDates';
import {formatDateShort, toDateKey} from '../utils/formatters';

const STATUS_TONES: Record<LeaveRequestStatus, string> = {
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  rejected: 'bg-red-50 text-red-700 border-red-200',
  returned: 'bg-orange-50 text-orange-800 border-orange-200',
  cancellation_requested: 'bg-purple-50 text-purple-800 border-purple-200',
  cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
};

export const LeaveStatusPill: React.FC<{status: LeaveRequestStatus; label: string}> = ({status, label: text}) => (
  <span className={`inline-flex items-center px-2 py-0.5 rounded-[4px] border text-[11px] font-medium whitespace-nowrap ${STATUS_TONES[status] || STATUS_TONES.cancelled}`}>
    {text}
  </span>
);

interface LeaveCalendarFeed {
  results: CalendarEvent[];
  weekly_off_days?: string[];
  holidays?: {id: number; date: string; name: string; scope: string; branch_name: string}[];
}

export const MyLeaveTab: React.FC<{onChanged?: () => void}> = ({onChanged}) => {
  const {pushToast} = useApp();
  const todayKey = toDateKey();
  const currentYear = Number(todayKey.slice(0, 4));

  const [options, setOptions] = useState<LeaveOptionsResponse | null>(null);
  const [optionsError, setOptionsError] = useState('');
  const [balances, setBalances] = useState<LeaveBalanceRecord[]>([]);
  const [summary, setSummary] = useState<LeaveSummaryResponse | null>(null);
  const [calMonth, setCalMonth] = useState(monthStart(todayKey));
  const [calFeed, setCalFeed] = useState<LeaveCalendarFeed | null>(null);

  const loadHeaderData = useCallback(async () => {
    setOptionsError('');
    try {
      const [opt, sumRes] = await Promise.all([
        get<LeaveOptionsResponse>('leave/options'),
        get<LeaveSummaryResponse>('leave/summary'),
      ]);
      setOptions(opt);
      setSummary(sumRes);
      if (opt.permissions.self_employee_id) {
        const balRes = await get<{results: LeaveBalanceRecord[]}>('leave/balances', {
          employee: opt.permissions.self_employee_id,
          year: currentYear,
          page_size: 50,
        });
        setBalances(balRes.results);
      } else {
        setBalances([]);
      }
    } catch (err) {
      setOptionsError(message(err));
    }
  }, [currentYear]);

  useEffect(() => {
    void loadHeaderData();
  }, [loadHeaderData]);

  const selfEmployeeId = options?.permissions.self_employee_id ?? null;

  const loadPersonalCalendar = useCallback(async () => {
    if (!selfEmployeeId) return;
    const from = weekStart(monthStart(calMonth));
    const to = addDays(from, 42);
    try {
      const res = await get<LeaveCalendarFeed>('calendar/events', {
        kind: 'leave',
        employee: selfEmployeeId,
        from,
        to,
      });
      setCalFeed(res);
    } catch {
      // Calendar strip is supplementary; table errors handle surface alerts
    }
  }, [calMonth, selfEmployeeId]);

  useEffect(() => {
    void loadPersonalCalendar();
  }, [loadPersonalCalendar]);

  // My requests list
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [yearFilter, setYearFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const reqQuery = useMemo(
    () => ({
      scope: 'mine',
      status: statusFilter,
      leave_type: typeFilter,
      year: yearFilter,
      search: search.trim(),
      page,
      page_size: pageSize,
    }),
    [statusFilter, typeFilter, yearFilter, search, page, pageSize],
  );
  const reqExportQuery = useMemo(
    () => ({
      scope: 'mine',
      status: statusFilter,
      leave_type: typeFilter,
      year: yearFilter,
      search: search.trim(),
    }),
    [statusFilter, typeFilter, yearFilter, search],
  );
  const dir = useDirectory<LeaveRequestRecord>('leave/requests', reqQuery);

  const refreshAll = useCallback(() => {
    dir.reload();
    void loadHeaderData();
    void loadPersonalCalendar();
    onChanged?.();
  }, [dir, loadHeaderData, loadPersonalCalendar, onChanged]);

  // Apply / Edit & Resubmit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<LeaveRequestRecord | null>(null);
  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [startDate, setStartDate] = useState(todayKey);
  const [endDate, setEndDate] = useState(todayKey);
  const [durationChoice, setDurationChoice] = useState<'full_day' | 'half_am' | 'half_pm'>('full_day');
  const [reason, setReason] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [requestUuid, setRequestUuid] = useState(() => crypto.randomUUID());
  const [preview, setPreview] = useState<LeaveCalculationPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const openApplyModal = () => {
    setEditingRow(null);
    setLeaveTypeId(options?.leave_types[0] ? String(options.leave_types[0].id) : '');
    setStartDate(todayKey);
    setEndDate(todayKey);
    setDurationChoice('full_day');
    setReason('');
    setFiles([]);
    setRequestUuid(crypto.randomUUID());
    setPreview(null);
    setPreviewError('');
    setSaveError('');
    setFormOpen(true);
  };

  const openEditModal = (row: LeaveRequestRecord) => {
    setEditingRow(row);
    setLeaveTypeId(String(row.leave_type.id));
    setStartDate(row.start_date);
    setEndDate(row.end_date);
    setDurationChoice(
      row.duration_type === 'half_day'
        ? row.half_day_session === 'afternoon'
          ? 'half_pm'
          : 'half_am'
        : 'full_day',
    );
    setReason(row.reason);
    setFiles([]);
    setPreview(null);
    setPreviewError('');
    setSaveError('');
    setFormOpen(true);
  };

  useEffect(() => {
    if (!formOpen || !leaveTypeId || !startDate || !endDate) return;
    const effectiveEnd = durationChoice === 'full_day' ? endDate : startDate;
    if (startDate > effectiveEnd) {
      setPreview(null);
      setPreviewError('Start date must be on or before end date.');
      return;
    }
    let cancelled = false;
    setPreviewLoading(true);
    setPreviewError('');
    mutate<LeaveCalculationPreview>('leave/calculate-preview', {
      employee: selfEmployeeId,
      leave_type: Number(leaveTypeId),
      start_date: startDate,
      end_date: effectiveEnd,
      duration_type: durationChoice === 'full_day' ? 'full' : durationChoice,
      as_of_date: todayKey,
    })
      .then((res) => {
        if (!cancelled) setPreview(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setPreview(null);
          setPreviewError(message(err));
        }
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [formOpen, selfEmployeeId, leaveTypeId, startDate, endDate, durationChoice, todayKey]);

  const submitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveError('');
    const effectiveEnd = durationChoice === 'full_day' ? endDate : startDate;
    const durationType = durationChoice === 'full_day' ? 'full_day' : 'half_day';
    const halfDaySession =
      durationChoice === 'half_am' ? 'morning' : durationChoice === 'half_pm' ? 'afternoon' : '';
    try {
      if (files.length > 0) {
        const fd = new FormData();
        fd.append('leave_type_id', leaveTypeId);
        fd.append('start_date', startDate);
        fd.append('end_date', effectiveEnd);
        fd.append('duration_type', durationType);
        fd.append('half_day_session', halfDaySession);
        fd.append('reason', reason.trim());
        if (editingRow) {
          fd.append('version', String(editingRow.version));
        } else {
          fd.append('request_id', requestUuid);
        }
        files.forEach((f) => fd.append('attachments', f));
        if (editingRow) {
          await mutateForm(`leave/requests/${editingRow.id}`, fd, 'PATCH');
        } else {
          await mutateForm('leave/requests', fd, 'POST');
        }
      } else {
        const payload: Record<string, unknown> = {
          leave_type_id: Number(leaveTypeId),
          start_date: startDate,
          end_date: effectiveEnd,
          duration_type: durationType,
          half_day_session: halfDaySession,
          reason: reason.trim(),
        };
        if (editingRow) {
          payload.version = editingRow.version;
          await mutate(`leave/requests/${editingRow.id}`, payload, 'PATCH');
        } else {
          payload.request_id = requestUuid;
          await mutate('leave/requests', payload, 'POST');
        }
      }
      pushToast(editingRow ? 'Leave request resubmitted' : 'Leave request submitted', 'success');
      setFormOpen(false);
      refreshAll();
    } catch (err) {
      setSaveError(message(err));
    } finally {
      setSaving(false);
    }
  };

  // Detail & Approval History Drawer
  const [detailRow, setDetailRow] = useState<LeaveRequestRecord | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  const openDetailDrawer = async (row: LeaveRequestRecord) => {
    setDetailRow(row);
    setDetailLoading(true);
    setDetailError('');
    try {
      const full = await get<LeaveRequestRecord>(`leave/requests/${row.id}`);
      setDetailRow(full);
    } catch (err) {
      setDetailError(message(err));
    } finally {
      setDetailLoading(false);
    }
  };

  // Withdraw Confirm
  const [withdrawRow, setWithdrawRow] = useState<LeaveRequestRecord | null>(null);
  const [withdrawBusy, setWithdrawBusy] = useState(false);
  const confirmWithdraw = async () => {
    if (!withdrawRow) return;
    setWithdrawBusy(true);
    try {
      await mutate(`leave/requests/${withdrawRow.id}/action`, {
        action: 'withdraw',
        version: withdrawRow.version,
        reason: 'Withdrawn by employee',
      });
      pushToast('Leave request withdrawn', 'success');
      setWithdrawRow(null);
      if (detailRow?.id === withdrawRow.id) setDetailRow(null);
      refreshAll();
    } catch (err) {
      pushToast(message(err), 'error');
    } finally {
      setWithdrawBusy(false);
    }
  };

  // Request Cancellation Modal
  const [cancelRow, setCancelRow] = useState<LeaveRequestRecord | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const submitCancelRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelRow) return;
    setCancelBusy(true);
    setCancelError('');
    try {
      await mutate(`leave/requests/${cancelRow.id}/action`, {
        action: 'request_cancel',
        version: cancelRow.version,
        reason: cancelReason.trim(),
      });
      pushToast('Cancellation request submitted', 'success');
      setCancelRow(null);
      setDetailRow(null);
      refreshAll();
    } catch (err) {
      setCancelError(message(err));
    } finally {
      setCancelBusy(false);
    }
  };

  // Calendar grid helper
  const calDays = useMemo(() => {
    const start = weekStart(monthStart(calMonth));
    return Array.from({length: 42}, (_, i) => addDays(start, i));
  }, [calMonth]);
  const holidayByDate = useMemo(() => {
    const map = new Map<string, string>();
    (calFeed?.holidays ?? []).forEach((h) => map.set(h.date, h.name));
    return map;
  }, [calFeed]);

  const balanceByType = useMemo(() => {
    const map = new Map<number, LeaveBalanceRecord>();
    balances.forEach((b) => map.set(b.leave_type.id, b));
    return map;
  }, [balances]);

  return (
    <div className="space-y-6">
      <Notice error={optionsError} />

      {options && !selfEmployeeId && (
        <div className="bg-amber-50 border border-amber-200 rounded-[6px] px-4 py-3 text-[13px] text-amber-900">
          Your user account is not linked to an employee profile. You can review team requests under{' '}
          <strong>Leave Approvals</strong> or manage organization balances under{' '}
          <strong>Leave Balances & History</strong>.
        </div>
      )}

      {selfEmployeeId && (
        <>
          {/* Header & Apply CTA */}
          <div className="bg-white border border-slate-200 rounded-[6px] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[14px] font-semibold text-[#0F172A]">My Leave Balances ({currentYear})</h2>
              <p className="text-[12px] text-slate-600">
                Available days reflect opening allocations, accruals, approved usage, and active pending holds.
              </p>
            </div>
            <Button size="sm" icon={<Plus className="w-3.5 h-3.5" />} onClick={openApplyModal}>
              Apply for Leave
            </Button>
          </div>

          {/* Clickable Balance Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {(options?.leave_types ?? []).map((lt) => {
              const bal = balanceByType.get(lt.id);
              const entitled = bal
                ? (Number(bal.opening_balance) + Number(bal.carried_forward)).toFixed(2)
                : lt.annual_quota;
              const selectedCard = typeFilter === String(lt.id);
              return (
                <div
                  key={lt.id}
                  className={`bg-white border rounded-[6px] p-3.5 space-y-2 transition-colors ${selectedCard ? 'border-[#1E3A8A] ring-1 ring-[#1E3A8A]/20' : 'border-slate-200'}`}
                >
                  <button
                    type="button"
                    onClick={() => {setTypeFilter(String(lt.id)); setStatusFilter('all'); setPage(1);}}
                    className="w-full flex items-start justify-between gap-2 text-left"
                  >
                    <div>
                      <div className="text-[13px] font-semibold text-[#0F172A]">{lt.name}</div>
                      <div className="text-[11px] text-slate-500">{lt.code} · {lt.is_paid ? 'Paid' : 'Unpaid'}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[18px] font-bold tabular-nums text-[#0e6b6e]">
                        {bal ? bal.available_balance : '0.00'}
                      </div>
                      <div className="text-[10.5px] text-slate-500">Available</div>
                    </div>
                  </button>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 pt-2 border-t border-slate-100 text-[11.5px] text-slate-600">
                    <span>Opening/CF: <strong className="text-slate-800 tabular-nums">{entitled}</strong></span>
                    <span>Accrued: <strong className="text-slate-800 tabular-nums">{bal?.accrued ?? '0.00'}</strong></span>
                    <button
                      type="button"
                      onClick={() => {setTypeFilter(String(lt.id)); setStatusFilter('approved'); setPage(1);}}
                      className="text-left hover:text-[#1E3A8A] hover:underline"
                    >
                      Used: <strong className="text-slate-800 tabular-nums">{bal?.used ?? '0.00'}</strong>
                    </button>
                    <button
                      type="button"
                      onClick={() => {setTypeFilter(String(lt.id)); setStatusFilter('pending'); setPage(1);}}
                      className="text-left hover:text-[#1E3A8A] hover:underline"
                    >
                      Pending: <strong className="text-amber-700 tabular-nums">{bal?.pending ?? '0.00'}</strong>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Personal Leave Calendar */}
          <section className="bg-white border border-slate-200 rounded-[6px] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-[#1E3A8A]" />
                <h3 className="text-[13.5px] font-semibold text-[#0F172A]">Personal Leave Calendar</h3>
              </div>
              <div className="flex items-center gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => setCalMonth(monthStart(todayKey))}>Today</Button>
                <button
                  type="button"
                  aria-label="Previous personal calendar month"
                  className="p-1 rounded hover:bg-slate-100"
                  onClick={() => setCalMonth((m) => shiftMonth(m, -1))}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-[12.5px] font-medium px-2">
                  {label(calMonth, {month: 'long', year: 'numeric'})}
                </span>
                <button
                  type="button"
                  aria-label="Next personal calendar month"
                  className="p-1 rounded hover:bg-slate-100"
                  onClick={() => setCalMonth((m) => shiftMonth(m, 1))}
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-7 bg-slate-50 border-b border-slate-200 text-[11px] font-medium text-slate-600">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                <div key={d} className="text-center py-1.5">{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 divide-x divide-y divide-slate-200">
              {calDays.map((day) => {
                const inMonth = day.slice(0, 7) === calMonth.slice(0, 7);
                const wCode = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date(day + 'T12:00:00Z').getUTCDay()];
                const isOff = (calFeed?.weekly_off_days ?? []).includes(wCode);
                const holiday = holidayByDate.get(day);
                const dayEvents = (calFeed?.results ?? []).filter((e) => e.start <= day && e.end > day);
                return (
                  <div key={day} className={`min-h-[68px] p-1.5 text-[11px] ${inMonth ? 'bg-white' : 'bg-slate-50 text-slate-400'}`}>
                    <div className="flex items-center justify-between">
                      <span className={`font-medium ${day === todayKey ? 'text-[#1E3A8A] underline' : ''}`}>
                        {Number(day.slice(-2))}
                      </span>
                      {isOff && <span className="text-[9.5px] text-slate-400">Off</span>}
                    </div>
                    {holiday && (
                      <div className="mt-0.5 px-1 py-0.5 rounded bg-rose-50 text-rose-700 truncate text-[10px]" title={holiday}>
                        {holiday}
                      </div>
                    )}
                    {dayEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className={`mt-0.5 px-1 py-0.5 rounded truncate text-[10px] ${ev.status === 'Approved' ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}
                        title={ev.title}
                      >
                        {ev.customer} · {ev.status}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}

      {/* My Requests Table */}
      <section className="space-y-3">
        <div>
          <h2 className="text-[15px] font-semibold text-[#0F172A]">My Leave Requests</h2>
          <p className="text-[12px] text-slate-600">
            Track submission status, view approval timelines, edit returned requests, or request cancellation of approved leave.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            {id: 'all', label: 'All My Requests', count: summary?.my_total ?? dir.data.count},
            {id: 'pending', label: 'Pending Requests', count: summary?.my_pending ?? 0},
            {id: 'approved', label: 'Approved Leaves', count: summary?.my_approved ?? 0},
            {id: 'returned_or_rejected', label: 'Returned / Rejected', count: summary?.my_returned_or_rejected ?? 0},
          ].map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => {setStatusFilter(card.id); setPage(1);}}
              className={`rounded-[6px] border px-3 py-2 text-left transition-colors ${statusFilter === card.id ? 'border-[#1E3A8A] bg-blue-50/40' : 'border-slate-200 bg-white hover:border-[#0e6b6e]'}`}
            >
              <div className="text-[11.5px] text-slate-600">{card.label}</div>
              <div className="text-[16px] font-bold tabular-nums text-[#0F172A]">{card.count}</div>
            </button>
          ))}
        </div>

        <FilterCard summary={<span>{dir.data.count} leave request(s)</span>}>
          <select aria-label="My leave status" value={statusFilter} onChange={(e) => {setStatusFilter(e.target.value); setPage(1);}} className={filterControlClass}>
            <option value="all">All statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="returned">Returned</option>
            <option value="rejected">Rejected</option>
            <option value="returned_or_rejected">Returned / Rejected</option>
            <option value="cancellation_requested">Cancellation Requested</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <select aria-label="My leave type" value={typeFilter} onChange={(e) => {setTypeFilter(e.target.value); setPage(1);}} className={filterControlClass}>
            <option value="all">All leave types</option>
            {(options?.leave_types ?? []).map((lt) => (
              <option key={lt.id} value={String(lt.id)}>{lt.name} ({lt.code})</option>
            ))}
          </select>

          <select aria-label="My leave year" value={yearFilter} onChange={(e) => {setYearFilter(e.target.value); setPage(1);}} className={filterControlClass}>
            <option value="all">All years</option>
            {[currentYear - 1, currentYear, currentYear + 1].map((yr) => (
              <option key={yr} value={String(yr)}>{yr}</option>
            ))}
          </select>

          <input
            type="search"
            aria-label="Search my leave requests"
            placeholder="Search leave type or reason..."
            value={search}
            onChange={(e) => {setSearch(e.target.value); setPage(1);}}
            className={`${filterControlClass} min-w-[200px]`}
          />

          <div className="ml-auto">
            <ExportActions path="leave/requests/export" query={reqExportQuery} />
          </div>
        </FilterCard>

        <LiveTable
          rows={dir.data.results}
          loading={dir.loading}
          error={dir.error}
          columns={[
            {
              label: 'Leave Type',
              cell: (row) => (
                <div>
                  <div className="font-medium text-[#0F172A]">{row.leave_type.name} ({row.leave_type.code})</div>
                  <div className="text-[11px] text-slate-500">
                    {row.duration_type === 'half_day' ? `Half Day (${row.half_day_session})` : 'Full Day'}
                  </div>
                </div>
              ),
            },
            {
              label: 'Dates',
              cell: (row) => (
                <div>
                  <div className="whitespace-nowrap">
                    {formatDateShort(row.start_date)}{row.end_date !== row.start_date ? ` – ${formatDateShort(row.end_date)}` : ''}
                  </div>
                  <div className="text-[11px] text-slate-500">{row.branch.name}</div>
                </div>
              ),
            },
            {label: 'Days', cell: (row) => <span className="font-semibold tabular-nums">{row.calculated_days}</span>},
            {
              label: 'Status',
              cell: (row) => (
                <div className="flex flex-wrap items-center gap-1.5">
                  <LeaveStatusPill status={row.status} label={row.status_label} />
                  {row.is_payroll_finalized && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border border-indigo-200 bg-indigo-50 text-indigo-800 text-[11px] font-medium whitespace-nowrap">
                      <Lock className="w-3 h-3" />
                      Payroll Finalized
                    </span>
                  )}
                </div>
              ),
            },
            {
              label: 'Approver / Decision',
              cell: (row) => (
                <div className="text-[12px]">
                  <div>{row.reviewed_by?.name || row.delegated_approver?.name || row.assigned_approver?.name || 'Organization Owner'}</div>
                  {row.decision_reason && <div className="text-[11px] text-slate-500 truncate max-w-[200px]">{row.decision_reason}</div>}
                </div>
              ),
            },
            {
              label: 'Reason & Files',
              cell: (row) => (
                <div className="text-[12px]">
                  <div className="max-w-[240px] truncate">{row.reason}</div>
                  {row.attachments.length > 0 && (
                    <div className="text-[11px] text-[#1E3A8A]">{row.attachments.length} attachment(s)</div>
                  )}
                </div>
              ),
            },
            {
              label: 'Actions',
              cell: (row) => (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button size="sm" variant="ghost" icon={<History className="w-3.5 h-3.5" />} onClick={() => void openDetailDrawer(row)}>
                    History
                  </Button>
                  {row.available_actions.includes('edit') && (
                    <Button size="sm" variant="secondary" onClick={() => openEditModal(row)}>
                      {row.status === 'returned' ? 'Resubmit' : 'Edit'}
                    </Button>
                  )}
                  {row.available_actions.includes('withdraw') && (
                    <Button size="sm" variant="secondary" onClick={() => setWithdrawRow(row)}>
                      Withdraw
                    </Button>
                  )}
                  {row.available_actions.includes('request_cancel') && (
                    <Button size="sm" variant="secondary" onClick={() => {setCancelRow(row); setCancelReason(''); setCancelError('');}}>
                      Cancel
                    </Button>
                  )}
                </div>
              ),
            },
          ]}
        />

        <ServerPagination data={dir.data} setPage={setPage} setSize={setPageSize} />
      </section>

      {/* Apply / Resubmit Modal */}
      <Modal
        open={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editingRow ? `Edit & Resubmit Leave #${editingRow.id}` : 'Apply for Leave'}
        subtitle="Chargeable days automatically exclude configured weekly offs and active public holidays."
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={submitForm} className="space-y-3.5">
          <Notice error={saveError} />
          <Field label="Leave Type" required>
            <select
              aria-label="Leave type"
              className={inputBaseClass}
              value={leaveTypeId}
              onChange={(e) => setLeaveTypeId(e.target.value)}
              required
            >
              <option value="">Choose leave type...</option>
              {(options?.leave_types ?? []).map((lt) => (
                <option key={lt.id} value={String(lt.id)}>{lt.name} ({lt.code})</option>
              ))}
            </select>
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Start Date" required>
              <input
                aria-label="Leave start date"
                type="date"
                className={inputBaseClass}
                value={startDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setStartDate(val);
                  if (durationChoice !== 'full_day' || endDate < val) setEndDate(val);
                }}
                required
              />
            </Field>
            <Field label="End Date" required>
              <input
                aria-label="Leave end date"
                type="date"
                className={inputBaseClass}
                value={durationChoice === 'full_day' ? endDate : startDate}
                disabled={durationChoice !== 'full_day'}
                onChange={(e) => setEndDate(e.target.value)}
                required
              />
            </Field>
            <Field label="Duration" required>
              <select
                aria-label="Leave duration"
                className={inputBaseClass}
                value={durationChoice}
                onChange={(e) => {
                  const val = e.target.value as 'full_day' | 'half_am' | 'half_pm';
                  setDurationChoice(val);
                  if (val !== 'full_day') setEndDate(startDate);
                }}
              >
                <option value="full_day">Full Day</option>
                <option value="half_am">Half Day — Morning</option>
                <option value="half_pm">Half Day — Afternoon</option>
              </select>
            </Field>
          </div>

          {/* Live Calculation Preview */}
          <div className="border border-slate-200 rounded-[6px] bg-slate-50/80 p-3 text-[12.5px] space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#0F172A]">Calculated Leave Days Preview</span>
              {previewLoading && <span className="text-slate-500">Calculating...</span>}
              {preview && !previewLoading && (
                <span className="font-semibold text-[#0e6b6e]">{preview.charged_days} day(s) chargeable</span>
              )}
            </div>
            <Notice error={previewError} />
            {preview && (
              <>
                <div className="text-slate-600">
                  Calendar: {preview.calendar_days} · Working: {preview.working_days} · Holidays excluded: {preview.holiday_days} · Weekly offs excluded: {preview.weekly_off_days}
                  {preview.intervening_counted_days > 0 ? ` · Intervening counted: ${preview.intervening_counted_days}` : ''}
                </div>
                {preview.attachment_required && (
                  <p className="text-amber-800 font-medium">Supporting document attachment is required for this request.</p>
                )}
                {preview.warnings.length > 0 && (
                  <ul className="list-disc pl-4 text-red-700 text-[12px]">
                    {preview.warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>

          <Field label="Reason" required>
            <textarea
              aria-label="Leave reason"
              rows={3}
              className={`${inputBaseClass} !h-auto py-2`}
              placeholder="Explain the reason for your leave request..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />
          </Field>

          <Field label={preview?.attachment_required ? 'Supporting Document (Required)' : 'Supporting Document (Optional PDF/Image)'}>
            <div className="flex items-center gap-2">
              <Upload className="w-4 h-4 text-slate-500 shrink-0" />
              <input
                aria-label="Supporting documents"
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
                className="text-[12px] text-slate-700"
              />
            </div>
            {files.length > 0 && (
              <p className="text-[11px] text-slate-600 mt-1">{files.map((f) => f.name).join(', ')}</p>
            )}
          </Field>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Submitting...' : editingRow ? 'Resubmit Leave' : 'Submit Leave Request'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Approval History Drawer */}
      <Drawer
        open={detailRow !== null}
        onClose={() => setDetailRow(null)}
        title={detailRow ? `Leave #${detailRow.id} · ${detailRow.leave_type.name}` : 'Leave History'}
        subtitle={detailRow ? `${formatDateShort(detailRow.start_date)} – ${formatDateShort(detailRow.end_date)} (${detailRow.calculated_days} day(s))` : undefined}
        widthClass="max-w-xl"
      >
        {detailRow && (
          <div className="space-y-4 text-[12.5px]">
            <Notice error={detailError} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <LeaveStatusPill status={detailRow.status} label={detailRow.status_label} />
                {detailRow.is_payroll_finalized && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border border-indigo-200 bg-indigo-50 text-indigo-800 text-[11px] font-medium whitespace-nowrap">
                    <Lock className="w-3 h-3" />
                    Payroll Finalized
                  </span>
                )}
              </div>
              <span className="text-slate-500">Approver: {detailRow.delegated_approver?.name || detailRow.assigned_approver?.name || 'Owner'}</span>
            </div>

            {detailRow.is_payroll_finalized && (
              <div className="border border-indigo-200 bg-indigo-50/70 rounded-[6px] p-3 text-indigo-950 space-y-1">
                <div className="font-semibold">Payroll Finalized</div>
                <p>This leave is locked for a finalized payroll period and cannot be cancelled normally.</p>
                {detailRow.payroll_lock_note && <p><strong>Note:</strong> {detailRow.payroll_lock_note}</p>}
              </div>
            )}

            <div className="border border-slate-200 rounded-[6px] p-3 bg-slate-50/70 space-y-1">
              <div className="font-semibold text-[#0F172A]">Reason</div>
              <p className="text-slate-700 whitespace-pre-wrap">{detailRow.reason}</p>
              {detailRow.decision_reason && (
                <p className="text-slate-600 pt-1 border-t border-slate-200">
                  <strong>Latest note:</strong> {detailRow.decision_reason}
                </p>
              )}
            </div>

            {detailRow.attachments.length > 0 && (
              <div className="space-y-1.5">
                <h4 className="font-semibold text-[#0F172A]">Supporting Attachments</h4>
                {detailRow.attachments.map((att) => (
                  <a
                    key={att.id}
                    href={att.download_url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2 text-[#1E3A8A] hover:underline"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{att.original_name}</span>
                  </a>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <h4 className="font-semibold text-[#0F172A]">Approval & Audit Timeline</h4>
              {detailLoading ? (
                <p className="text-slate-500">Loading approval history...</p>
              ) : (detailRow.events ?? []).length === 0 ? (
                <p className="text-slate-500">No events recorded.</p>
              ) : (
                <div className="space-y-2">
                  {(detailRow.events ?? []).map((ev) => (
                    <div key={ev.id} className="border border-slate-200 rounded-[6px] p-2.5 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#0F172A]">{ev.action_label}</span>
                        <span className="text-[11px] text-slate-500">{formatDateShort(ev.created_at.slice(0, 10))}</span>
                      </div>
                      <div className="text-[11.5px] text-slate-600">
                        By {ev.actor?.name || 'System'} · {ev.from_status ? `${ev.from_status} → ` : ''}{ev.to_status}
                      </div>
                      {ev.reason && <p className="text-slate-700">{ev.reason}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={withdrawRow !== null}
        onCancel={() => !withdrawBusy && setWithdrawRow(null)}
        onConfirm={() => void confirmWithdraw()}
        title="Withdraw Leave Request"
        message={withdrawRow ? `Withdraw your ${withdrawRow.leave_type.name} request (${withdrawRow.calculated_days} day(s)) and release any held balance?` : ''}
        confirmLabel={withdrawBusy ? 'Withdrawing...' : 'Withdraw Request'}
      />

      <Modal
        open={cancelRow !== null}
        onClose={() => !cancelBusy && setCancelRow(null)}
        title="Request Cancellation of Approved Leave"
        subtitle="An approver must review your cancellation request before used leave is reversed."
      >
        <form onSubmit={submitCancelRequest} className="space-y-3">
          <Notice error={cancelError} />
          <Field label="Cancellation Reason" required>
            <textarea
              aria-label="Cancellation reason"
              rows={3}
              className={`${inputBaseClass} !h-auto py-2`}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Explain why you need to cancel this approved leave..."
              required
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCancelRow(null)}>Back</Button>
            <Button type="submit" disabled={cancelBusy}>{cancelBusy ? 'Submitting...' : 'Submit Cancellation Request'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
