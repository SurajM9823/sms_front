import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {CheckCircle2, CornerUpLeft, Eye, FileText, Lock, ShieldCheck, UserCheck, XCircle} from 'lucide-react';
import {
  get,
  mutate,
  LeaveOptionsResponse,
  LeaveRequestRecord,
  LeaveSummaryResponse,
} from '../api/workspace';
import {useApp} from '../context/AppContext';
import {Button} from '../components/ui/Button';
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
import {dayKey, monthStart} from '../components/calendarDates';
import {formatDateShort} from '../utils/formatters';
import {LeaveStatusPill} from './MyLeaveTab';
import {PayrollFinalizedBadge, PayrollLockModal} from './LeaveHistorySection';

type DecisionAction = 'approve' | 'reject' | 'return' | 'approve_cancel' | 'reject_cancel';

export const LeaveApprovalsTab: React.FC<{onChanged?: () => void}> = ({onChanged}) => {
  const {pushToast} = useApp();

  const [options, setOptions] = useState<LeaveOptionsResponse | null>(null);
  const [optionsError, setOptionsError] = useState('');
  const [summary, setSummary] = useState<LeaveSummaryResponse | null>(null);

  const loadMeta = useCallback(() => {
    get<LeaveOptionsResponse>('leave/options')
      .then(setOptions)
      .catch((err) => setOptionsError(message(err)));
    get<LeaveSummaryResponse>('leave/summary').then(setSummary).catch(() => {});
  }, []);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  const [statusFilter, setStatusFilter] = useState('awaiting_review');
  const [branchFilter, setBranchFilter] = useState('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const query = useMemo(
    () => ({
      scope: 'approvals',
      status: statusFilter,
      branch: branchFilter,
      department: deptFilter,
      leave_type: typeFilter,
      date_from: dateFrom,
      date_to: dateTo,
      search: search.trim(),
      page,
      page_size: pageSize,
    }),
    [statusFilter, branchFilter, deptFilter, typeFilter, dateFrom, dateTo, search, page, pageSize],
  );
  const exportQuery = useMemo(
    () => ({
      scope: 'approvals',
      status: statusFilter,
      branch: branchFilter,
      department: deptFilter,
      leave_type: typeFilter,
      date_from: dateFrom,
      date_to: dateTo,
      search: search.trim(),
    }),
    [statusFilter, branchFilter, deptFilter, typeFilter, dateFrom, dateTo, search],
  );
  const dir = useDirectory<LeaveRequestRecord>('leave/requests', query);

  // Detail Drawer
  const [detailRow, setDetailRow] = useState<LeaveRequestRecord | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  const openDetail = useCallback(async (row: LeaveRequestRecord) => {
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
  }, []);

  const reloadAll = useCallback(() => {
    dir.reload();
    loadMeta();
    onChanged?.();
  }, [dir, loadMeta, onChanged]);

  const [payrollTarget, setPayrollTarget] = useState<{
    row: LeaveRequestRecord;
    action: 'mark_payroll_finalized' | 'payroll_correction';
  } | null>(null);

  // Decision Modal (Approve, Reject, Return, Approve/Reject Cancel)
  const [decisionState, setDecisionState] = useState<{row: LeaveRequestRecord; action: DecisionAction} | null>(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [decisionSaving, setDecisionSaving] = useState(false);
  const [decisionError, setDecisionError] = useState('');

  const openDecisionModal = (row: LeaveRequestRecord, action: DecisionAction) => {
    setDecisionState({row, action});
    setDecisionReason('');
    setDecisionError('');
  };

  const requiresReason = (action: DecisionAction) =>
    action === 'reject' || action === 'return' || action === 'reject_cancel';

  const submitDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionState) return;
    setDecisionSaving(true);
    setDecisionError('');
    try {
      await mutate(`leave/requests/${decisionState.row.id}/action`, {
        action: decisionState.action,
        version: decisionState.row.version,
        reason: decisionReason.trim(),
      });
      pushToast(`Leave request ${decisionState.action.replace('_', ' ')} completed`, 'success');
      const targetId = decisionState.row.id;
      setDecisionState(null);
      if (detailRow?.id === targetId) setDetailRow(null);
      reloadAll();
    } catch (err) {
      setDecisionError(message(err));
    } finally {
      setDecisionSaving(false);
    }
  };

  // Delegate Approver Modal
  const [delegateRow, setDelegateRow] = useState<LeaveRequestRecord | null>(null);
  const [delegateUserId, setDelegateUserId] = useState('');
  const [delegateReason, setDelegateReason] = useState('');
  const [delegateSaving, setDelegateSaving] = useState(false);
  const [delegateError, setDelegateError] = useState('');

  const openDelegateModal = (row: LeaveRequestRecord) => {
    setDelegateRow(row);
    const eligible = (options?.approvers ?? []).filter((a) => a.id !== row.employee.user_id);
    setDelegateUserId(eligible[0] ? String(eligible[0].id) : '');
    setDelegateReason('');
    setDelegateError('');
  };

  const submitDelegate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!delegateRow) return;
    setDelegateSaving(true);
    setDelegateError('');
    try {
      await mutate(`leave/requests/${delegateRow.id}/action`, {
        action: 'delegate',
        version: delegateRow.version,
        delegated_approver_id: Number(delegateUserId),
        reason: delegateReason.trim(),
      });
      pushToast('Delegated approver updated', 'success');
      setDelegateRow(null);
      if (detailRow?.id === delegateRow.id) setDetailRow(null);
      reloadAll();
    } catch (err) {
      setDelegateError(message(err));
    } finally {
      setDelegateSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <Notice error={optionsError} />

      <div>
        <h2 className="text-[15px] font-semibold text-[#0F172A]">Leave Approvals Queue</h2>
        <p className="text-[12px] text-slate-600">
          Review pending leave and cancellation requests, inspect balance impacts & attachments, or delegate approvals. Self-approval is always blocked.
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {[
          {
            id: 'pending',
            label: 'Pending Review',
            count: summary?.approvals_pending ?? 0,
            onClick: () => {setStatusFilter('pending'); setDateFrom(''); setDateTo(''); setPage(1);},
          },
          {
            id: 'cancellation_requested',
            label: 'Cancellation Requests',
            count: summary?.cancellation_requests ?? 0,
            onClick: () => {setStatusFilter('cancellation_requested'); setDateFrom(''); setDateTo(''); setPage(1);},
          },
          {
            id: 'approved',
            label: 'Approved This Month',
            count: summary?.approved_this_month ?? 0,
            onClick: () => {setStatusFilter('approved'); setDateFrom(monthStart(dayKey())); setDateTo(dayKey()); setPage(1);},
          },
          {
            id: 'returned_or_rejected',
            label: 'Returned / Rejected',
            count: summary?.returned_or_rejected ?? 0,
            onClick: () => {setStatusFilter('returned_or_rejected'); setDateFrom(''); setDateTo(''); setPage(1);},
          },
        ].map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={card.onClick}
            className={`rounded-[6px] border px-3 py-2 text-left transition-colors ${statusFilter === card.id ? 'border-[#1E3A8A] bg-blue-50/40' : 'border-slate-200 bg-white hover:border-[#0e6b6e]'}`}
          >
            <div className="text-[11.5px] text-slate-600">{card.label}</div>
            <div className="text-[16px] font-bold tabular-nums text-[#0F172A]">{card.count}</div>
          </button>
        ))}
      </div>

      <FilterCard summary={<span>{dir.data.count} request(s) in queue</span>}>
        <select aria-label="Approval status filter" value={statusFilter} onChange={(e) => {setStatusFilter(e.target.value); setPage(1);}} className={filterControlClass}>
          <option value="awaiting_review">Awaiting Review (Pending & Cancellations)</option>
          <option value="all">All statuses</option>
          <option value="pending">Pending</option>
          <option value="cancellation_requested">Cancellation Requested</option>
          <option value="approved">Approved</option>
          <option value="returned">Returned</option>
          <option value="rejected">Rejected</option>
          <option value="returned_or_rejected">Returned / Rejected</option>
          <option value="cancelled">Cancelled</option>
        </select>

        {(options?.branches.length ?? 0) > 1 && (
          <select aria-label="Approval branch filter" value={branchFilter} onChange={(e) => {setBranchFilter(e.target.value); setPage(1);}} className={filterControlClass}>
            <option value="all">All branches</option>
            {(options?.branches ?? []).map((b) => (
              <option key={b.id} value={String(b.id)}>{b.name}</option>
            ))}
          </select>
        )}

        {(options?.departments?.length ?? 0) > 0 && (
          <select aria-label="Approval department filter" value={deptFilter} onChange={(e) => {setDeptFilter(e.target.value); setPage(1);}} className={filterControlClass}>
            <option value="all">All departments</option>
            {(options?.departments ?? []).map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        )}

        <select aria-label="Approval leave type filter" value={typeFilter} onChange={(e) => {setTypeFilter(e.target.value); setPage(1);}} className={filterControlClass}>
          <option value="all">All leave types</option>
          {(options?.leave_types ?? []).map((lt) => (
            <option key={lt.id} value={String(lt.id)}>{lt.name} ({lt.code})</option>
          ))}
        </select>

        <input
          type="search"
          aria-label="Search approval queue"
          placeholder="Search employee or reason..."
          value={search}
          onChange={(e) => {setSearch(e.target.value); setPage(1);}}
          className={`${filterControlClass} min-w-[210px]`}
        />

        <div className="ml-auto">
          <ExportActions path="leave/requests/export" query={exportQuery} />
        </div>
      </FilterCard>

      <LiveTable
        rows={dir.data.results}
        loading={dir.loading}
        error={dir.error}
        columns={[
          {
            label: 'Employee',
            cell: (row) => (
              <div>
                <div className="font-medium text-[#0F172A]">{row.employee.name}</div>
                <div className="text-[11px] text-slate-500">
                  {row.branch.name}{row.employee.department ? ` · ${row.employee.department}` : ''}
                </div>
              </div>
            ),
          },
          {
            label: 'Leave Type',
            cell: (row) => (
              <div>
                <div className="font-medium">{row.leave_type.name} ({row.leave_type.code})</div>
                <div className="text-[11px] text-slate-500">
                  {row.duration_type === 'half_day' ? `Half Day (${row.half_day_session})` : 'Full Day'}
                </div>
              </div>
            ),
          },
          {
            label: 'Dates',
            cell: (row) => (
              <span className="whitespace-nowrap">
                {formatDateShort(row.start_date)}{row.end_date !== row.start_date ? ` – ${formatDateShort(row.end_date)}` : ''}
              </span>
            ),
          },
          {label: 'Days', cell: (row) => <span className="font-semibold tabular-nums">{row.calculated_days}</span>},
          {
            label: 'Status',
            cell: (row) => (
              <div className="flex flex-wrap items-center gap-1.5">
                <LeaveStatusPill status={row.status} label={row.status_label} />
                {row.is_payroll_finalized && <PayrollFinalizedBadge />}
              </div>
            ),
          },
          {
            label: 'Approver',
            cell: (row) => (
              <div className="text-[12px]">
                <div>{row.assigned_approver?.name || 'Organization Owner'}</div>
                {row.delegated_approver && (
                  <div className="text-[11px] text-[#1E3A8A]">Delegated: {row.delegated_approver.name}</div>
                )}
              </div>
            ),
          },
          {
            label: 'Actions',
            cell: (row) => (
              <div className="flex flex-wrap items-center gap-1.5">
                <Button size="sm" variant="ghost" icon={<Eye className="w-3.5 h-3.5" />} onClick={() => void openDetail(row)}>
                  Review
                </Button>
                {row.available_actions.includes('approve') && (
                  <Button size="sm" icon={<CheckCircle2 className="w-3.5 h-3.5" />} onClick={() => openDecisionModal(row, 'approve')}>
                    Approve
                  </Button>
                )}
                {row.available_actions.includes('reject') && (
                  <Button size="sm" variant="secondary" icon={<XCircle className="w-3.5 h-3.5" />} onClick={() => openDecisionModal(row, 'reject')}>
                    Reject
                  </Button>
                )}
                {row.available_actions.includes('return') && (
                  <Button size="sm" variant="secondary" icon={<CornerUpLeft className="w-3.5 h-3.5" />} onClick={() => openDecisionModal(row, 'return')}>
                    Return
                  </Button>
                )}
                {row.available_actions.includes('approve_cancel') && (
                  <Button size="sm" onClick={() => openDecisionModal(row, 'approve_cancel')}>
                    Approve Cancel
                  </Button>
                )}
                {row.available_actions.includes('reject_cancel') && (
                  <Button size="sm" variant="secondary" onClick={() => openDecisionModal(row, 'reject_cancel')}>
                    Reject Cancel
                  </Button>
                )}
                {row.available_actions.includes('delegate') && (
                  <Button size="sm" variant="ghost" icon={<UserCheck className="w-3.5 h-3.5" />} onClick={() => openDelegateModal(row)}>
                    Delegate
                  </Button>
                )}
              </div>
            ),
          },
        ]}
      />

      <ServerPagination data={dir.data} setPage={setPage} setSize={setPageSize} />

      {/* Request Detail Drawer */}
      <Drawer
        open={detailRow !== null}
        onClose={() => setDetailRow(null)}
        title={detailRow ? `${detailRow.employee.name} — ${detailRow.leave_type.name}` : 'Leave Request Detail'}
        subtitle={detailRow ? `${detailRow.branch.name} · ${detailRow.calculated_days} day(s) (${formatDateShort(detailRow.start_date)} – ${formatDateShort(detailRow.end_date)})` : undefined}
        widthClass="max-w-2xl"
      >
        {detailRow && (
          <div className="space-y-4 text-[12.5px]">
            <Notice error={detailError} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <LeaveStatusPill status={detailRow.status} label={detailRow.status_label} />
                {detailRow.is_payroll_finalized && <PayrollFinalizedBadge />}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {detailRow.available_actions.includes('approve') && (
                  <Button size="sm" onClick={() => openDecisionModal(detailRow, 'approve')}>Approve</Button>
                )}
                {detailRow.available_actions.includes('reject') && (
                  <Button size="sm" variant="secondary" onClick={() => openDecisionModal(detailRow, 'reject')}>Reject</Button>
                )}
                {detailRow.available_actions.includes('return') && (
                  <Button size="sm" variant="secondary" onClick={() => openDecisionModal(detailRow, 'return')}>Return</Button>
                )}
                {detailRow.available_actions.includes('approve_cancel') && (
                  <Button size="sm" onClick={() => openDecisionModal(detailRow, 'approve_cancel')}>Approve Cancel</Button>
                )}
                {detailRow.available_actions.includes('reject_cancel') && (
                  <Button size="sm" variant="secondary" onClick={() => openDecisionModal(detailRow, 'reject_cancel')}>Reject Cancel</Button>
                )}
                {detailRow.available_actions.includes('delegate') && (
                  <Button size="sm" variant="secondary" onClick={() => openDelegateModal(detailRow)}>Delegate</Button>
                )}
                {detailRow.available_actions.includes('mark_payroll_finalized') && (
                  <Button size="sm" variant="secondary" icon={<Lock className="w-3.5 h-3.5" />} onClick={() => setPayrollTarget({row: detailRow, action: 'mark_payroll_finalized'})}>
                    Mark Payroll Finalized
                  </Button>
                )}
                {detailRow.available_actions.includes('payroll_correction') && (
                  <Button size="sm" variant="secondary" icon={<ShieldCheck className="w-3.5 h-3.5" />} onClick={() => setPayrollTarget({row: detailRow, action: 'payroll_correction'})}>
                    Payroll Correction
                  </Button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="border border-slate-200 rounded-[6px] p-2.5 bg-slate-50/70">
                <div className="text-[11px] text-slate-500">Charged Days</div>
                <div className="font-semibold text-[14px]">{detailRow.calculated_days}</div>
              </div>
              <div className="border border-slate-200 rounded-[6px] p-2.5 bg-slate-50/70">
                <div className="text-[11px] text-slate-500">Working Days</div>
                <div className="font-semibold text-[14px]">{detailRow.working_days_count}</div>
              </div>
              <div className="border border-slate-200 rounded-[6px] p-2.5 bg-slate-50/70">
                <div className="text-[11px] text-slate-500">Holidays Excl.</div>
                <div className="font-semibold text-[14px]">{detailRow.excluded_holidays_count}</div>
              </div>
              <div className="border border-slate-200 rounded-[6px] p-2.5 bg-slate-50/70">
                <div className="text-[11px] text-slate-500">Weekly Offs Excl.</div>
                <div className="font-semibold text-[14px]">{detailRow.excluded_weekly_offs_count}</div>
              </div>
            </div>

            <div className="border border-slate-200 rounded-[6px] p-3 space-y-1">
              <div className="font-semibold text-[#0F172A]">Employee Reason</div>
              <p className="text-slate-700 whitespace-pre-wrap">{detailRow.reason}</p>
            </div>

            {detailRow.balance_summary && (
              <div className="border border-slate-200 rounded-[6px] p-3 space-y-1.5">
                <div className="font-semibold text-[#0F172A]">Employee Balance Snapshot ({detailRow.balance_summary.leave_year})</div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-[11.5px]">
                  <span>Open: <strong>{detailRow.balance_summary.opening_balance}</strong></span>
                  <span>Accrued: <strong>{detailRow.balance_summary.accrued}</strong></span>
                  <span>Used: <strong>{detailRow.balance_summary.used}</strong></span>
                  <span>Pending: <strong>{detailRow.balance_summary.pending}</strong></span>
                  <span>Adj: <strong>{detailRow.balance_summary.adjusted}</strong></span>
                  <span>Avail: <strong className="text-[#0e6b6e]">{detailRow.balance_summary.available_balance}</strong></span>
                </div>
              </div>
            )}

            {detailRow.attachments.length > 0 && (
              <div className="space-y-1.5">
                <div className="font-semibold text-[#0F172A]">Attachments</div>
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

            {(detailRow.recent_history ?? []).length > 0 && (
              <div className="space-y-1.5">
                <div className="font-semibold text-[#0F172A]">Prior Employee Leave History</div>
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-[6px]">
                  {(detailRow.recent_history ?? []).map((h) => (
                    <div key={h.id} className="px-3 py-2 flex items-center justify-between gap-2 text-[12px]">
                      <span>{h.leave_type} · {formatDateShort(h.start_date)} ({h.calculated_days}d)</span>
                      <LeaveStatusPill status={h.status} label={h.status_label} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="font-semibold text-[#0F172A]">Approval Timeline</div>
              {detailLoading ? (
                <p className="text-slate-500">Loading timeline...</p>
              ) : (detailRow.events ?? []).length === 0 ? (
                <p className="text-slate-500">No timeline entries.</p>
              ) : (
                <div className="space-y-2">
                  {(detailRow.events ?? []).map((ev) => (
                    <div key={ev.id} className="border border-slate-200 rounded-[6px] p-2.5 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{ev.action_label}</span>
                        <span className="text-[11px] text-slate-500">{formatDateShort(ev.created_at.slice(0, 10))}</span>
                      </div>
                      <div className="text-[11.5px] text-slate-600">
                        {ev.actor?.name || 'System'} · {ev.from_status ? `${ev.from_status} → ` : ''}{ev.to_status}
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

      {/* Decision Reason Modal */}
      <Modal
        open={decisionState !== null}
        onClose={() => !decisionSaving && setDecisionState(null)}
        title={
          decisionState
            ? `${decisionState.action.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())} — ${decisionState.row.employee.name}`
            : 'Leave Decision'
        }
        subtitle={
          decisionState
            ? `${decisionState.row.leave_type.name} · ${decisionState.row.calculated_days} day(s) (${formatDateShort(decisionState.row.start_date)})`
            : undefined
        }
      >
        {decisionState && (
          <form onSubmit={submitDecision} className="space-y-3">
            <Notice error={decisionError} />
            <Field
              label={requiresReason(decisionState.action) ? 'Decision Reason (Required)' : 'Approval Note (Optional)'}
              required={requiresReason(decisionState.action)}
            >
              <textarea
                aria-label="Decision reason"
                rows={3}
                className={`${inputBaseClass} !h-auto py-2`}
                value={decisionReason}
                onChange={(e) => setDecisionReason(e.target.value)}
                placeholder={
                  requiresReason(decisionState.action)
                    ? 'Enter mandatory reason...'
                    : 'Optional note for the employee...'
                }
                required={requiresReason(decisionState.action)}
              />
            </Field>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setDecisionState(null)}>Cancel</Button>
              <Button type="submit" disabled={decisionSaving}>
                {decisionSaving ? 'Processing...' : 'Confirm'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Delegate Approver Modal */}
      <Modal
        open={delegateRow !== null}
        onClose={() => !delegateSaving && setDelegateRow(null)}
        title="Delegate Leave Approval"
        subtitle={delegateRow ? `Assign another authorized reviewer for ${delegateRow.employee.name}'s request.` : undefined}
      >
        {delegateRow && (
          <form onSubmit={submitDelegate} className="space-y-3">
            <Notice error={delegateError} />
            <Field label="Delegated Approver" required>
              <select
                aria-label="Delegated approver"
                className={inputBaseClass}
                value={delegateUserId}
                onChange={(e) => setDelegateUserId(e.target.value)}
                required
              >
                <option value="">Choose approver...</option>
                {(options?.approvers ?? [])
                  .filter((a) => a.id !== delegateRow.employee.user_id)
                  .map((a) => (
                    <option key={a.id} value={String(a.id)}>
                      {a.name} ({a.branch_name}{a.role_name ? ` · ${a.role_name}` : ''})
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Delegation Note">
              <textarea
                aria-label="Delegation reason"
                rows={2}
                className={`${inputBaseClass} !h-auto py-2`}
                value={delegateReason}
                onChange={(e) => setDelegateReason(e.target.value)}
                placeholder="e.g. Primary manager is unavailable..."
              />
            </Field>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setDelegateRow(null)}>Cancel</Button>
              <Button type="submit" disabled={delegateSaving}>{delegateSaving ? 'Saving...' : 'Delegate Approval'}</Button>
            </div>
          </form>
        )}
      </Modal>
      <PayrollLockModal
        target={payrollTarget}
        onClose={() => setPayrollTarget(null)}
        onSuccess={(updated) => {
          setDetailRow(updated);
          reloadAll();
        }}
      />
    </div>
  );
};
