import React, {useCallback, useMemo, useState} from 'react';
import {Eye, FileText, Lock, ShieldCheck} from 'lucide-react';
import {
  get,
  mutate,
  LeaveOptionsResponse,
  LeaveRequestRecord,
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
import {formatDateShort} from '../utils/formatters';
import {LeaveStatusPill} from './MyLeaveTab';

export const PayrollFinalizedBadge: React.FC = () => (
  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border border-indigo-200 bg-indigo-50 text-indigo-800 text-[11px] font-medium whitespace-nowrap">
    <Lock className="w-3 h-3" />
    Payroll Finalized
  </span>
);

export const PayrollLockModal: React.FC<{
  target: {row: LeaveRequestRecord; action: 'mark_payroll_finalized' | 'payroll_correction'} | null;
  onClose: () => void;
  onSuccess: (updated: LeaveRequestRecord) => void;
}> = ({target, onClose, onSuccess}) => {
  const {pushToast} = useApp();
  const [reason, setReason] = useState('');
  const [adjAmount, setAdjAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (target) {
      setReason('');
      setAdjAmount('');
      setError('');
    }
  }, [target]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    setBusy(true);
    setError('');
    try {
      const payload: Record<string, unknown> = {
        action: target.action,
        version: target.row.version,
        reason: reason.trim(),
      };
      if (target.action === 'payroll_correction' && adjAmount.trim()) {
        payload.adjustment_amount = adjAmount.trim();
      }
      const updated = await mutate<LeaveRequestRecord>(
        `leave/requests/${target.row.id}/payroll-lock`,
        payload,
      );
      pushToast(
        target.action === 'mark_payroll_finalized'
          ? 'Leave locked for finalized payroll'
          : 'HR payroll correction recorded',
        'success',
      );
      onSuccess(updated);
      onClose();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={target !== null}
      onClose={() => !busy && onClose()}
      title={
        target?.action === 'mark_payroll_finalized'
          ? 'Mark Leave as Payroll Finalized'
          : 'Record HR Payroll Correction'
      }
      subtitle={
        target
          ? `${target.row.employee.name} · ${target.row.leave_type.name} (${target.row.calculated_days} day(s))`
          : undefined
      }
    >
      {target && (
        <form onSubmit={submit} className="space-y-3">
          <Notice error={error} />
          {target.action === 'payroll_correction' && (
            <Field label="Next-Cycle Balance Adjustment Days (+ or -, optional)">
              <input
                aria-label="Payroll adjustment days"
                type="number"
                step="0.5"
                placeholder="e.g. 1.00 to credit back or -0.50 to deduct (leave blank for audit note only)"
                className={inputBaseClass}
                value={adjAmount}
                onChange={(e) => setAdjAmount(e.target.value)}
              />
            </Field>
          )}
          <Field
            label={
              target.action === 'payroll_correction'
                ? 'Correction Reason (Required)'
                : 'Payroll Period / Lock Note (Optional)'
            }
            required={target.action === 'payroll_correction'}
          >
            <textarea
              aria-label="Payroll lock note"
              rows={3}
              className={`${inputBaseClass} !h-auto py-2`}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                target.action === 'payroll_correction'
                  ? 'Explain the next-cycle payroll correction...'
                  : 'e.g. Locked in December 2026 payroll run'
              }
              required={target.action === 'payroll_correction'}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving...' : target.action === 'mark_payroll_finalized' ? 'Lock for Payroll' : 'Save Correction'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
};

export interface LeaveHistorySectionProps {
  options: LeaveOptionsResponse | null;
  canManage: boolean;
  payrollFilterExternal?: string;
  onPayrollFilterExternalChange?: (val: string) => void;
  onChanged?: () => void;
}

export const LeaveHistorySection: React.FC<LeaveHistorySectionProps> = ({
  options,
  canManage,
  payrollFilterExternal,
  onPayrollFilterExternalChange,
  onChanged,
}) => {
  const canManageOrg = Boolean(options?.permissions.can_manage_org);
  const [branch, setBranch] = useState('all');
  const [department, setDepartment] = useState('all');
  const [employee, setEmployee] = useState('all');
  const [leaveType, setLeaveType] = useState('all');
  const [status, setStatus] = useState('all');
  const [payrollLocal, setPayrollLocal] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(15);

  const payrollFilter = payrollFilterExternal ?? payrollLocal;
  const setPayrollFilter = (val: string) => {
    setPayrollLocal(val);
    onPayrollFilterExternalChange?.(val);
    setPage(1);
  };

  const query = useMemo(
    () => ({
      scope: 'all',
      branch,
      department,
      employee,
      leave_type: leaveType,
      status,
      is_payroll_finalized: payrollFilter,
      date_from: dateFrom,
      date_to: dateTo,
      search: search.trim(),
      page,
      page_size: size,
    }),
    [branch, department, employee, leaveType, status, payrollFilter, dateFrom, dateTo, search, page, size],
  );
  const exportQuery = useMemo(
    () => ({
      scope: 'all',
      branch,
      department,
      employee,
      leave_type: leaveType,
      status,
      is_payroll_finalized: payrollFilter,
      date_from: dateFrom,
      date_to: dateTo,
      search: search.trim(),
    }),
    [branch, department, employee, leaveType, status, payrollFilter, dateFrom, dateTo, search],
  );
  const dir = useDirectory<LeaveRequestRecord>('leave/requests', query);

  const [detailRow, setDetailRow] = useState<LeaveRequestRecord | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [payrollTarget, setPayrollTarget] = useState<{
    row: LeaveRequestRecord;
    action: 'mark_payroll_finalized' | 'payroll_correction';
  } | null>(null);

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

  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-[15px] font-semibold text-[#0F172A]">Leave History (Requests, Decisions & Audit Trail)</h2>
        <p className="text-[12px] text-slate-600">
          Inspect full leave requests, frozen policy snapshots, supporting documents, payroll finalization locks, and chronological approval timelines.
        </p>
      </div>

      <FilterCard summary={<span>Showing {dir.data.count} leave history record(s)</span>}>
        {(canManageOrg || (options?.branches.length ?? 0) > 1) && (
          <select aria-label="History branch" value={branch} onChange={(e) => {setBranch(e.target.value); setPage(1);}} className={filterControlClass}>
            <option value="all">All branches</option>
            {(options?.branches ?? []).map((b) => (
              <option key={b.id} value={String(b.id)}>{b.name}</option>
            ))}
          </select>
        )}

        {(options?.departments?.length ?? 0) > 0 && (
          <select aria-label="History department" value={department} onChange={(e) => {setDepartment(e.target.value); setPage(1);}} className={filterControlClass}>
            <option value="all">All departments</option>
            {(options?.departments ?? []).map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        )}

        {canManage && (
          <select aria-label="History employee" value={employee} onChange={(e) => {setEmployee(e.target.value); setPage(1);}} className={filterControlClass}>
            <option value="all">All employees</option>
            {(options?.employees ?? []).map((emp) => (
              <option key={emp.id} value={String(emp.id)}>{emp.name}</option>
            ))}
          </select>
        )}

        <select aria-label="History leave type" value={leaveType} onChange={(e) => {setLeaveType(e.target.value); setPage(1);}} className={filterControlClass}>
          <option value="all">All leave types</option>
          {(options?.leave_types ?? []).map((lt) => (
            <option key={lt.id} value={String(lt.id)}>{lt.name} ({lt.code})</option>
          ))}
        </select>

        <select aria-label="History status" value={status} onChange={(e) => {setStatus(e.target.value); setPage(1);}} className={filterControlClass}>
          <option value="all">All statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="returned">Returned</option>
          <option value="rejected">Rejected</option>
          <option value="returned_or_rejected">Returned / Rejected</option>
          <option value="cancellation_requested">Cancellation Requested</option>
          <option value="cancelled">Cancelled</option>
        </select>

        <select aria-label="History payroll status" value={payrollFilter} onChange={(e) => setPayrollFilter(e.target.value)} className={filterControlClass}>
          <option value="all">All payroll states</option>
          <option value="true">Payroll Finalized Only</option>
          <option value="false">Not Payroll Locked</option>
        </select>

        <input type="date" aria-label="History from date" value={dateFrom} onChange={(e) => {setDateFrom(e.target.value); setPage(1);}} className={filterControlClass} />
        <input type="date" aria-label="History to date" value={dateTo} onChange={(e) => {setDateTo(e.target.value); setPage(1);}} className={filterControlClass} />

        <input
          type="search"
          aria-label="Search leave history"
          placeholder="Search employee or reason..."
          value={search}
          onChange={(e) => {setSearch(e.target.value); setPage(1);}}
          className={`${filterControlClass} min-w-[190px]`}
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
            label: 'Reviewed / Approver',
            cell: (row) => (
              <div className="text-[12px]">
                <div>{row.reviewed_by?.name || row.delegated_approver?.name || row.assigned_approver?.name || 'Owner'}</div>
                {row.decision_reason && <div className="text-[11px] text-slate-500 max-w-[190px] truncate">{row.decision_reason}</div>}
              </div>
            ),
          },
          {
            label: 'Actions',
            cell: (row) => (
              <Button size="sm" variant="ghost" icon={<Eye className="w-3.5 h-3.5" />} onClick={() => void openDetail(row)}>
                Details
              </Button>
            ),
          },
        ]}
      />

      <ServerPagination data={dir.data} setPage={setPage} setSize={setSize} />

      <Drawer
        open={detailRow !== null}
        onClose={() => setDetailRow(null)}
        title={detailRow ? `Leave History #${detailRow.id} — ${detailRow.employee.name}` : 'Leave History Detail'}
        subtitle={detailRow ? `${detailRow.leave_type.name} · ${formatDateShort(detailRow.start_date)} – ${formatDateShort(detailRow.end_date)} (${detailRow.calculated_days} day(s))` : undefined}
        widthClass="max-w-2xl"
      >
        {detailRow && (
          <div className="space-y-4 text-[12.5px]">
            <Notice error={detailError} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <LeaveStatusPill status={detailRow.status} label={detailRow.status_label} />
                {detailRow.is_payroll_finalized && <PayrollFinalizedBadge />}
              </div>
              <div className="flex flex-wrap gap-2">
                {detailRow.available_actions.includes('mark_payroll_finalized') && (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<Lock className="w-3.5 h-3.5" />}
                    onClick={() => setPayrollTarget({row: detailRow, action: 'mark_payroll_finalized'})}
                  >
                    Mark Payroll Finalized
                  </Button>
                )}
                {detailRow.available_actions.includes('payroll_correction') && (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<ShieldCheck className="w-3.5 h-3.5" />}
                    onClick={() => setPayrollTarget({row: detailRow, action: 'payroll_correction'})}
                  >
                    Payroll Correction
                  </Button>
                )}
              </div>
            </div>

            {detailRow.is_payroll_finalized && (
              <div className="border border-indigo-200 bg-indigo-50/70 rounded-[6px] p-3 text-indigo-950 space-y-1">
                <div className="font-semibold">Payroll Finalized Lock Active</div>
                <p>Normal cancellation is disabled because this leave belongs to a finalized payroll period.</p>
                {detailRow.payroll_lock_note && <p><strong>Note:</strong> {detailRow.payroll_lock_note}</p>}
              </div>
            )}

            <div className="border border-slate-200 rounded-[6px] p-3 space-y-1">
              <div className="font-semibold text-[#0F172A]">Reason & Decision</div>
              <p className="text-slate-700 whitespace-pre-wrap">{detailRow.reason}</p>
              {detailRow.decision_reason && (
                <p className="text-slate-600 pt-1 border-t border-slate-200">
                  <strong>Decision Note:</strong> {detailRow.decision_reason}
                </p>
              )}
            </div>

            {detailRow.attachments.length > 0 && (
              <div className="space-y-1.5">
                <div className="font-semibold text-[#0F172A]">Supporting Attachments</div>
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

            {detailRow.policy_snapshot?.day_breakdown && detailRow.policy_snapshot.day_breakdown.length > 0 && (
              <div className="space-y-1.5">
                <div className="font-semibold text-[#0F172A]">Frozen Calculation Snapshot</div>
                <div className="border border-slate-200 rounded-[6px] divide-y divide-slate-200 max-h-48 overflow-y-auto">
                  {detailRow.policy_snapshot.day_breakdown.map((d) => (
                    <div key={d.date} className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11.5px]">
                      <span>{d.date} ({d.weekday_label}) — {d.note}</span>
                      <span className="font-semibold tabular-nums">{d.weight}d</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="font-semibold text-[#0F172A]">Complete Audit Timeline</div>
              {detailLoading ? (
                <p className="text-slate-500">Loading timeline...</p>
              ) : (detailRow.events ?? []).length === 0 ? (
                <p className="text-slate-500">No events recorded.</p>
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

      <PayrollLockModal
        target={payrollTarget}
        onClose={() => setPayrollTarget(null)}
        onSuccess={(updated) => {
          setDetailRow(updated);
          dir.reload();
          onChanged?.();
        }}
      />
    </section>
  );
};
