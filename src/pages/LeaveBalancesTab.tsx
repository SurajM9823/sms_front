import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {CalendarPlus, History, Play, SlidersHorizontal} from 'lucide-react';
import {
  LeaveAllocateResult,
  LeaveBalanceRecord,
  LeaveCalculationPreview,
  LeaveDurationType,
  LeaveLedgerEntryRecord,
  LeaveOptionsResponse,
  LeaveSummaryResponse,
  LeaveTransactionType,
  get,
  mutate,
} from '../api/workspace';
import {LeaveHistorySection} from './LeaveHistorySection';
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
import {formatDateShort, toDateKey} from '../utils/formatters';

const TRANSACTION_TYPE_OPTIONS: {value: LeaveTransactionType; label: string}[] = [
  {value: 'opening', label: 'Opening Allocation'},
  {value: 'accrual', label: 'Monthly Accrual'},
  {value: 'adjustment', label: 'Manual Adjustment'},
  {value: 'approved_usage', label: 'Approved Leave Usage'},
  {value: 'cancellation_reversal', label: 'Cancellation Reversal'},
  {value: 'carry_forward', label: 'Carry Forward'},
  {value: 'expiry', label: 'Carry-Forward Expiry'},
  {value: 'historical_entry', label: 'Historical Leave Entry'},
];

const MONTHS = [
  {value: '1', label: 'January'},
  {value: '2', label: 'February'},
  {value: '3', label: 'March'},
  {value: '4', label: 'April'},
  {value: '5', label: 'May'},
  {value: '6', label: 'June'},
  {value: '7', label: 'July'},
  {value: '8', label: 'August'},
  {value: '9', label: 'September'},
  {value: '10', label: 'October'},
  {value: '11', label: 'November'},
  {value: '12', label: 'December'},
];

function transactionTone(type: LeaveTransactionType): 'success' | 'info' | 'warning' | 'danger' | 'neutral' {
  switch (type) {
    case 'opening':
    case 'accrual':
    case 'carry_forward':
    case 'cancellation_reversal':
      return 'success';
    case 'adjustment':
      return 'info';
    case 'historical_entry':
      return 'warning';
    case 'approved_usage':
    case 'expiry':
      return 'neutral';
    default:
      return 'neutral';
  }
}

const BADGE_CLASSES: Record<'success' | 'info' | 'warning' | 'danger' | 'neutral', string> = {
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  info: 'bg-blue-50 text-[#1E3A8A] border-blue-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  danger: 'bg-red-50 text-red-700 border-red-200',
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
};

const LeaveTag: React.FC<{label: string; tone: 'success' | 'info' | 'warning' | 'danger' | 'neutral'}> = ({label, tone}) => (
  <span className={`inline-flex items-center px-2 py-0.5 rounded-[4px] border text-[11px] font-medium whitespace-nowrap ${BADGE_CLASSES[tone]}`}>
    {label}
  </span>
);

export const LeaveBalancesTab: React.FC = () => {
  const {pushToast} = useApp();
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1;
  const yearChoices = useMemo(
    () => [String(currentYear - 1), String(currentYear), String(currentYear + 1)],
    [currentYear],
  );

  const [options, setOptions] = useState<LeaveOptionsResponse | null>(null);
  const [optionsError, setOptionsError] = useState('');
  const [summary, setSummary] = useState<LeaveSummaryResponse | null>(null);
  const [activeSubView, setActiveSubView] = useState<'all' | 'balances' | 'history' | 'ledger'>('all');

  const loadOptions = useCallback(async () => {
    setOptionsError('');
    try {
      const [res, sumRes] = await Promise.all([
        get<LeaveOptionsResponse>('leave/options'),
        get<LeaveSummaryResponse>('leave/summary'),
      ]);
      setOptions(res);
      setSummary(sumRes);
    } catch (err) {
      setOptionsError(message(err));
    }
  }, []);

  useEffect(() => {
    void loadOptions();
  }, [loadOptions]);

  const canManage = Boolean(options?.permissions.can_manage_balances);
  const canManageOrg = Boolean(options?.permissions.can_manage_org);
  const activeEmployees = useMemo(
    () => (options?.employees ?? []).filter((e) => e.status === 'Active'),
    [options],
  );

  // Balances directory state
  const [balYear, setBalYear] = useState(String(currentYear));
  const [balBranch, setBalBranch] = useState('all');
  const [balDept, setBalDept] = useState('all');
  const [balEmployee, setBalEmployee] = useState('all');
  const [balLeaveType, setBalLeaveType] = useState('all');
  const [balHasPending, setBalHasPending] = useState('all');
  const [balSearch, setBalSearch] = useState('');
  const [balPage, setBalPage] = useState(1);
  const [balSize, setBalSize] = useState(15);

  const balanceQuery = useMemo(
    () => ({
      year: balYear,
      branch: balBranch,
      department: balDept,
      employee: balEmployee,
      leave_type: balLeaveType,
      has_pending: balHasPending === 'true' ? 'true' : '',
      search: balSearch.trim(),
      page: balPage,
      page_size: balSize,
    }),
    [balYear, balBranch, balDept, balEmployee, balLeaveType, balHasPending, balSearch, balPage, balSize],
  );
  const balanceExportQuery = useMemo(
    () => ({
      year: balYear,
      branch: balBranch,
      department: balDept,
      employee: balEmployee,
      leave_type: balLeaveType,
      has_pending: balHasPending === 'true' ? 'true' : '',
      search: balSearch.trim(),
    }),
    [balYear, balBranch, balDept, balEmployee, balLeaveType, balHasPending, balSearch],
  );
  const balancesDir = useDirectory<LeaveBalanceRecord>('leave/balances', balanceQuery);

  // Ledger directory state
  const [ledYear, setLedYear] = useState(String(currentYear));
  const [ledBranch, setLedBranch] = useState('all');
  const [ledEmployee, setLedEmployee] = useState('all');
  const [ledLeaveType, setLedLeaveType] = useState('all');
  const [ledTxType, setLedTxType] = useState('all');
  const [ledHistoricalOnly, setLedHistoricalOnly] = useState('all');
  const [ledFrom, setLedFrom] = useState('');
  const [ledTo, setLedTo] = useState('');
  const [ledSearch, setLedSearch] = useState('');
  const [ledPage, setLedPage] = useState(1);
  const [ledSize, setLedSize] = useState(15);
  const [histPayrollFilter, setHistPayrollFilter] = useState('all');

  const ledgerQuery = useMemo(
    () => ({
      year: ledYear,
      branch: ledBranch,
      employee: ledEmployee,
      leave_type: ledLeaveType,
      transaction_type: ledTxType,
      is_historical: ledHistoricalOnly === 'true' ? 'true' : '',
      date_from: ledFrom,
      date_to: ledTo,
      search: ledSearch.trim(),
      page: ledPage,
      page_size: ledSize,
    }),
    [ledYear, ledBranch, ledEmployee, ledLeaveType, ledTxType, ledHistoricalOnly, ledFrom, ledTo, ledSearch, ledPage, ledSize],
  );
  const ledgerExportQuery = useMemo(
    () => ({
      year: ledYear,
      branch: ledBranch,
      employee: ledEmployee,
      leave_type: ledLeaveType,
      transaction_type: ledTxType,
      is_historical: ledHistoricalOnly === 'true' ? 'true' : '',
      date_from: ledFrom,
      date_to: ledTo,
      search: ledSearch.trim(),
    }),
    [ledYear, ledBranch, ledEmployee, ledLeaveType, ledTxType, ledHistoricalOnly, ledFrom, ledTo, ledSearch],
  );
  const ledgerDir = useDirectory<LeaveLedgerEntryRecord>('leave/ledger', ledgerQuery);

  const reloadAll = useCallback(() => {
    balancesDir.reload();
    ledgerDir.reload();
    void loadOptions();
  }, [balancesDir, ledgerDir, loadOptions]);

  // Quick Balance Ledger Drawer
  const [drawerBalance, setDrawerBalance] = useState<LeaveBalanceRecord | null>(null);
  const [drawerEntries, setDrawerEntries] = useState<LeaveLedgerEntryRecord[]>([]);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerError, setDrawerError] = useState('');

  const openBalanceDrawer = useCallback(async (row: LeaveBalanceRecord) => {
    setDrawerBalance(row);
    setDrawerLoading(true);
    setDrawerError('');
    try {
      const res = await get<{results: LeaveLedgerEntryRecord[]}>('leave/ledger', {
        employee: row.employee.id,
        leave_type: row.leave_type.id,
        year: row.leave_year,
        page_size: 50,
      });
      setDrawerEntries(res.results);
    } catch (err) {
      setDrawerError(message(err));
    } finally {
      setDrawerLoading(false);
    }
  }, []);

  // 1. Adjust Balance Modal
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjEmployee, setAdjEmployee] = useState('');
  const [adjLeaveType, setAdjLeaveType] = useState('');
  const [adjYear, setAdjYear] = useState(String(currentYear));
  const [adjAmount, setAdjAmount] = useState('');
  const [adjReason, setAdjReason] = useState('');
  const [adjOverrideNeg, setAdjOverrideNeg] = useState(false);
  const [adjVersion, setAdjVersion] = useState<number | null>(null);
  const [adjSaving, setAdjSaving] = useState(false);
  const [adjError, setAdjError] = useState('');

  const openAdjustModal = (prefill?: LeaveBalanceRecord) => {
    setAdjError('');
    setAdjOverrideNeg(false);
    setAdjAmount('');
    setAdjReason('');
    if (prefill) {
      setAdjEmployee(String(prefill.employee.id));
      setAdjLeaveType(String(prefill.leave_type.id));
      setAdjYear(String(prefill.leave_year));
      setAdjVersion(prefill.version);
    } else {
      setAdjEmployee(activeEmployees[0] ? String(activeEmployees[0].id) : '');
      setAdjLeaveType(options?.leave_types[0] ? String(options.leave_types[0].id) : '');
      setAdjYear(balYear === 'all' ? String(currentYear) : balYear);
      setAdjVersion(null);
    }
    setAdjustOpen(true);
  };

  const submitAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdjSaving(true);
    setAdjError('');
    try {
      const payload: Record<string, unknown> = {
        employee_id: Number(adjEmployee),
        leave_type_id: Number(adjLeaveType),
        leave_year: Number(adjYear),
        amount: adjAmount.trim(),
        reason: adjReason.trim(),
        override_negative_balance: adjOverrideNeg,
      };
      if (adjVersion !== null) {
        payload.expected_version = adjVersion;
      }
      await mutate('leave/balances/adjust', payload);
      pushToast('Leave balance adjusted', 'success');
      setAdjustOpen(false);
      reloadAll();
    } catch (err) {
      setAdjError(message(err));
    } finally {
      setAdjSaving(false);
    }
  };

  // 2. Record Historical Leave Modal
  const todayKey = toDateKey();
  const [histOpen, setHistOpen] = useState(false);
  const [histEmployee, setHistEmployee] = useState('');
  const [histLeaveType, setHistLeaveType] = useState('');
  const [histStart, setHistStart] = useState(todayKey);
  const [histEnd, setHistEnd] = useState(todayKey);
  const [histDuration, setHistDuration] = useState<LeaveDurationType>('full');
  const [histReason, setHistReason] = useState('');
  const [histOverrideNeg, setHistOverrideNeg] = useState(false);
  const [histPreview, setHistPreview] = useState<LeaveCalculationPreview | null>(null);
  const [histPreviewLoading, setHistPreviewLoading] = useState(false);
  const [histPreviewError, setHistPreviewError] = useState('');
  const [histSaving, setHistSaving] = useState(false);
  const [histError, setHistError] = useState('');

  const openHistoricalModal = () => {
    setHistError('');
    setHistPreviewError('');
    setHistPreview(null);
    setHistOverrideNeg(false);
    setHistReason('');
    setHistDuration('full');
    setHistStart(todayKey);
    setHistEnd(todayKey);
    setHistEmployee(activeEmployees[0] ? String(activeEmployees[0].id) : '');
    setHistLeaveType(options?.leave_types[0] ? String(options.leave_types[0].id) : '');
    setHistOpen(true);
  };

  useEffect(() => {
    if (!histOpen || !histEmployee || !histLeaveType || !histStart || !histEnd) {
      return;
    }
    const effectiveEnd = histDuration === 'full' ? histEnd : histStart;
    if (histStart > effectiveEnd) {
      setHistPreview(null);
      setHistPreviewError('Start date must be on or before end date.');
      return;
    }
    let cancelled = false;
    setHistPreviewLoading(true);
    setHistPreviewError('');
    mutate<LeaveCalculationPreview>('leave/calculate-preview', {
      employee: Number(histEmployee),
      leave_type: Number(histLeaveType),
      start_date: histStart,
      end_date: effectiveEnd,
      duration_type: histDuration,
      as_of_date: histStart,
    })
      .then((res) => {
        if (!cancelled) setHistPreview(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setHistPreview(null);
          setHistPreviewError(message(err));
        }
      })
      .finally(() => {
        if (!cancelled) setHistPreviewLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [histOpen, histEmployee, histLeaveType, histStart, histEnd, histDuration]);

  const submitHistoricalLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setHistSaving(true);
    setHistError('');
    try {
      const effectiveEnd = histDuration === 'full' ? histEnd : histStart;
      const durationPayload =
        histDuration === 'full'
          ? {duration_type: 'full', half_day_session: ''}
          : {
              duration_type: 'half',
              half_day_session: histDuration === 'half_am' ? 'morning' : 'afternoon',
            };
      const res = await mutate<{charged_days: string}>('leave/historical', {
        employee_id: Number(histEmployee),
        leave_type_id: Number(histLeaveType),
        start_date: histStart,
        end_date: effectiveEnd,
        ...durationPayload,
        reason: histReason.trim(),
        override_negative_balance: histOverrideNeg,
      });
      pushToast(`Recorded ${res.charged_days} historical leave day(s)`, 'success');
      setHistOpen(false);
      reloadAll();
    } catch (err) {
      setHistError(message(err));
    } finally {
      setHistSaving(false);
    }
  };

  // 3. Initialize / Run Accrual Modal
  const [allocOpen, setAllocOpen] = useState(false);
  const [allocMode, setAllocMode] = useState<'opening' | 'monthly_accrual'>('opening');
  const [allocYear, setAllocYear] = useState(String(currentYear));
  const [allocMonth, setAllocMonth] = useState(String(currentMonth));
  const [allocBranch, setAllocBranch] = useState('all');
  const [allocEmployee, setAllocEmployee] = useState('all');
  const [allocLeaveType, setAllocLeaveType] = useState('all');
  const [allocSaving, setAllocSaving] = useState(false);
  const [allocError, setAllocError] = useState('');
  const [allocResult, setAllocResult] = useState<LeaveAllocateResult | null>(null);

  const openAllocateModal = () => {
    setAllocError('');
    setAllocResult(null);
    setAllocMode('opening');
    setAllocYear(balYear === 'all' ? String(currentYear) : balYear);
    setAllocMonth(String(currentMonth));
    setAllocBranch('all');
    setAllocEmployee('all');
    setAllocLeaveType('all');
    setAllocOpen(true);
  };

  const submitAllocate = async (e: React.FormEvent) => {
    e.preventDefault();
    setAllocSaving(true);
    setAllocError('');
    setAllocResult(null);
    try {
      const payload: Record<string, unknown> = {
        mode: allocMode,
        leave_year: Number(allocYear),
      };
      if (allocMode === 'monthly_accrual') {
        payload.month = Number(allocMonth);
      }
      if (canManageOrg && allocBranch !== 'all') {
        payload.branch_id = Number(allocBranch);
      }
      if (allocEmployee !== 'all') {
        payload.employee_id = Number(allocEmployee);
      }
      if (allocLeaveType !== 'all') {
        payload.leave_type_id = Number(allocLeaveType);
      }
      const res = await mutate<LeaveAllocateResult>('leave/balances/allocate', payload);
      setAllocResult(res);
      pushToast(
        `${res.mode === 'opening' ? 'Opening allocation' : 'Monthly accrual'} completed (${res.credited_count} credited, ${res.skipped_count} skipped)`,
        'success',
      );
      reloadAll();
    } catch (err) {
      setAllocError(message(err));
    } finally {
      setAllocSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Notice error={optionsError} />

      {/* Clickable Summary Count Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {[
          {
            id: 'tracked',
            label: 'Total Balances Tracked',
            count: summary?.tracked_balances_count ?? balancesDir.data.count,
            active: activeSubView === 'balances' && balHasPending !== 'true',
            onClick: () => {setBalHasPending('all'); setBalPage(1); setActiveSubView('balances');},
          },
          {
            id: 'pending_held',
            label: 'Pending Days Held',
            count: summary?.pending_days_held_count ?? 0,
            active: balHasPending === 'true',
            onClick: () => {setBalHasPending('true'); setBalYear('all'); setBalPage(1); setActiveSubView('balances');},
          },
          {
            id: 'historical',
            label: 'Historical Entries',
            count: summary?.historical_entries_count ?? 0,
            active: ledHistoricalOnly === 'true',
            onClick: () => {setLedHistoricalOnly('true'); setLedTxType('historical_entry'); setLedYear('all'); setLedPage(1); setActiveSubView('ledger');},
          },
          {
            id: 'payroll_locked',
            label: 'Payroll-Locked Leaves',
            count: summary?.payroll_locked_count ?? 0,
            active: histPayrollFilter === 'true',
            onClick: () => {setHistPayrollFilter('true'); setActiveSubView('history');},
          },
        ].map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={card.onClick}
            className={`rounded-[6px] border px-3 py-2 text-left transition-colors ${card.active ? 'border-[#1E3A8A] bg-blue-50/40' : 'border-slate-200 bg-white hover:border-[#0e6b6e]'}`}
          >
            <div className="text-[11.5px] text-slate-600">{card.label}</div>
            <div className="text-[16px] font-bold tabular-nums text-[#0F172A]">{card.count}</div>
          </button>
        ))}
      </div>

      {/* Section Sub-Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          ['all', 'All Views'],
          ['balances', 'Employee Balances'],
          ['history', 'Leave History'],
          ['ledger', 'Transaction Ledger'],
        ].map(([id, label]) => (
          <Button
            key={id}
            size="sm"
            variant={activeSubView === id ? 'primary' : 'secondary'}
            onClick={() => setActiveSubView(id as 'all' | 'balances' | 'history' | 'ledger')}
          >
            {label}
          </Button>
        ))}
      </div>

      {canManage && (
        <div className="bg-white border border-slate-200 rounded-[6px] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[14px] font-semibold text-[#0F172A]">Balance Operations & Historical Backfill</h2>
            <p className="text-[12px] text-slate-600">
              Initialize annual quotas, run idempotent monthly accruals, record HR manual adjustments, or log past leave.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" icon={<SlidersHorizontal className="w-3.5 h-3.5" />} onClick={() => openAdjustModal()}>
              Adjust Balance
            </Button>
            <Button size="sm" variant="secondary" icon={<CalendarPlus className="w-3.5 h-3.5" />} onClick={openHistoricalModal}>
              Record Historical Leave
            </Button>
            <Button size="sm" icon={<Play className="w-3.5 h-3.5" />} onClick={openAllocateModal}>
              Initialize / Run Accrual
            </Button>
          </div>
        </div>
      )}

      {/* 1. EMPLOYEE LEAVE BALANCES */}
      {(activeSubView === 'all' || activeSubView === 'balances') && (
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold text-[#0F172A]">Employee Leave Balances</h2>
            <p className="text-[12px] text-slate-600">
              Available = Opening + Accrued + Carried Forward + Adjusted − Used − Pending − Expired
            </p>
          </div>
        </div>

        <FilterCard summary={<span>Showing {balancesDir.data.count} balance record(s)</span>}>
          <select
            aria-label="Balance year"
            value={balYear}
            onChange={(e) => {setBalYear(e.target.value); setBalPage(1);}}
            className={filterControlClass}
          >
            <option value="all">All years</option>
            {yearChoices.map((yr) => (
              <option key={yr} value={yr}>{yr}</option>
            ))}
          </select>

          {(canManageOrg || (options?.branches.length ?? 0) > 1) && (
            <select
              aria-label="Balance branch"
              value={balBranch}
              onChange={(e) => {setBalBranch(e.target.value); setBalPage(1);}}
              className={filterControlClass}
            >
              <option value="all">All branches</option>
              {(options?.branches ?? []).map((b) => (
                <option key={b.id} value={String(b.id)}>{b.name}</option>
              ))}
            </select>
          )}

          {(options?.departments?.length ?? 0) > 0 && (
            <select
              aria-label="Balance department"
              value={balDept}
              onChange={(e) => {setBalDept(e.target.value); setBalPage(1);}}
              className={filterControlClass}
            >
              <option value="all">All departments</option>
              {(options?.departments ?? []).map((dept) => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
          )}

          {canManage && (
            <select
              aria-label="Balance employee"
              value={balEmployee}
              onChange={(e) => {setBalEmployee(e.target.value); setBalPage(1);}}
              className={filterControlClass}
            >
              <option value="all">All employees</option>
              {(options?.employees ?? []).map((emp) => (
                <option key={emp.id} value={String(emp.id)}>{emp.name}</option>
              ))}
            </select>
          )}

          <select
            aria-label="Balance leave type"
            value={balLeaveType}
            onChange={(e) => {setBalLeaveType(e.target.value); setBalPage(1);}}
            className={filterControlClass}
          >
            <option value="all">All leave types</option>
            {(options?.leave_types ?? []).map((lt) => (
              <option key={lt.id} value={String(lt.id)}>{lt.name} ({lt.code})</option>
            ))}
          </select>

          <input
            type="search"
            aria-label="Search leave balances"
            placeholder="Search employee or leave type..."
            value={balSearch}
            onChange={(e) => {setBalSearch(e.target.value); setBalPage(1);}}
            className={`${filterControlClass} min-w-[210px]`}
          />

          <div className="ml-auto">
            <ExportActions path="leave/balances" query={balanceExportQuery} />
          </div>
        </FilterCard>

        <LiveTable
          rows={balancesDir.data.results}
          loading={balancesDir.loading}
          error={balancesDir.error}
          columns={[
            {
              label: 'Employee',
              cell: (row) => (
                <div>
                  <div className="font-medium text-[#0F172A]">{row.employee.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {row.employee.employee_code || 'No code'} · {row.leave_year}
                  </div>
                </div>
              ),
            },
            {
              label: 'Branch / Dept',
              cell: (row) => (
                <div>
                  <div>{row.employee.branch_name}</div>
                  {row.employee.department && <div className="text-[11px] text-slate-500">{row.employee.department}</div>}
                </div>
              ),
            },
            {
              label: 'Leave Type',
              cell: (row) => (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium">{row.leave_type.name}</span>
                  <span className="text-[11px] text-slate-500">({row.leave_type.code})</span>
                  <LeaveTag label={row.leave_type.is_paid ? 'Paid' : 'Unpaid'} tone={row.leave_type.is_paid ? 'info' : 'neutral'} />
                </div>
              ),
            },
            {label: 'Opening', cell: (row) => <span className="tabular-nums">{row.opening_balance}</span>},
            {label: 'Accrued', cell: (row) => <span className="tabular-nums">{row.accrued}</span>},
            {label: 'Carried Fwd', cell: (row) => <span className="tabular-nums">{row.carried_forward}</span>},
            {
              label: 'Adjusted',
              cell: (row) => {
                const n = Number(row.adjusted);
                return (
                  <span className={`tabular-nums ${n > 0 ? 'text-emerald-700' : n < 0 ? 'text-amber-700' : 'text-slate-600'}`}>
                    {n > 0 ? `+${row.adjusted}` : row.adjusted}
                  </span>
                );
              },
            },
            {label: 'Used', cell: (row) => <span className="tabular-nums">{row.used}</span>},
            {label: 'Pending', cell: (row) => <span className="tabular-nums">{row.pending}</span>},
            {
              label: 'Available',
              cell: (row) => {
                const avail = Number(row.available_balance);
                return (
                  <span className={`font-semibold tabular-nums ${avail < 0 ? 'text-red-700' : 'text-[#0e6b6e]'}`}>
                    {row.available_balance}
                  </span>
                );
              },
            },
            {
              label: 'Actions',
              cell: (row) => (
                <div className="flex items-center gap-1.5 whitespace-nowrap">
                  <Button size="sm" variant="ghost" icon={<History className="w-3.5 h-3.5" />} onClick={() => void openBalanceDrawer(row)}>
                    Ledger
                  </Button>
                  {canManage && (
                    <Button size="sm" variant="secondary" onClick={() => openAdjustModal(row)}>
                      Adjust
                    </Button>
                  )}
                </div>
              ),
            },
          ]}
        />

        <ServerPagination data={balancesDir.data} setPage={setBalPage} setSize={setBalSize} />
      </section>
      )}

      {/* 2. LEAVE HISTORY (REQUESTS, DECISIONS, ATTACHMENTS & EVENTS) */}
      {(activeSubView === 'all' || activeSubView === 'history') && (
        <LeaveHistorySection
          options={options}
          canManage={canManage}
          payrollFilterExternal={histPayrollFilter}
          onPayrollFilterExternalChange={setHistPayrollFilter}
          onChanged={reloadAll}
        />
      )}

      {/* 3. IMMUTABLE TRANSACTION LEDGER */}
      {(activeSubView === 'all' || activeSubView === 'ledger') && (
      <section className="space-y-3">
        <div>
          <h2 className="text-[15px] font-semibold text-[#0F172A]">Immutable Leave Transaction Ledger</h2>
          <p className="text-[12px] text-slate-600">
            Append-only audit trail of all opening allocations, monthly accruals, HR adjustments, historical entries, and usage.
          </p>
        </div>

        <FilterCard summary={<span>{ledgerDir.data.count} ledger transaction(s)</span>}>
          <select
            aria-label="Ledger year"
            value={ledYear}
            onChange={(e) => {setLedYear(e.target.value); setLedPage(1);}}
            className={filterControlClass}
          >
            <option value="all">All years</option>
            {yearChoices.map((yr) => (
              <option key={yr} value={yr}>{yr}</option>
            ))}
          </select>

          <select
            aria-label="Ledger transaction type"
            value={ledTxType}
            onChange={(e) => {setLedTxType(e.target.value); setLedPage(1);}}
            className={filterControlClass}
          >
            <option value="all">All transaction types</option>
            {TRANSACTION_TYPE_OPTIONS.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>

          {(canManageOrg || (options?.branches.length ?? 0) > 1) && (
            <select
              aria-label="Ledger branch"
              value={ledBranch}
              onChange={(e) => {setLedBranch(e.target.value); setLedPage(1);}}
              className={filterControlClass}
            >
              <option value="all">All branches</option>
              {(options?.branches ?? []).map((b) => (
                <option key={b.id} value={String(b.id)}>{b.name}</option>
              ))}
            </select>
          )}

          {canManage && (
            <select
              aria-label="Ledger employee"
              value={ledEmployee}
              onChange={(e) => {setLedEmployee(e.target.value); setLedPage(1);}}
              className={filterControlClass}
            >
              <option value="all">All employees</option>
              {(options?.employees ?? []).map((emp) => (
                <option key={emp.id} value={String(emp.id)}>{emp.name}</option>
              ))}
            </select>
          )}

          <select
            aria-label="Ledger leave type"
            value={ledLeaveType}
            onChange={(e) => {setLedLeaveType(e.target.value); setLedPage(1);}}
            className={filterControlClass}
          >
            <option value="all">All leave types</option>
            {(options?.leave_types ?? []).map((lt) => (
              <option key={lt.id} value={String(lt.id)}>{lt.name} ({lt.code})</option>
            ))}
          </select>

          <input
            type="date"
            aria-label="Ledger from date"
            value={ledFrom}
            onChange={(e) => {setLedFrom(e.target.value); setLedPage(1);}}
            className={filterControlClass}
          />
          <input
            type="date"
            aria-label="Ledger to date"
            value={ledTo}
            onChange={(e) => {setLedTo(e.target.value); setLedPage(1);}}
            className={filterControlClass}
          />
          <input
            type="search"
            aria-label="Search ledger entries"
            placeholder="Search employee or type..."
            value={ledSearch}
            onChange={(e) => {setLedSearch(e.target.value); setLedPage(1);}}
            className={`${filterControlClass} min-w-[190px]`}
          />

          <div className="ml-auto">
            <ExportActions path="leave/ledger" query={ledgerExportQuery} />
          </div>
        </FilterCard>

        <LiveTable
          rows={ledgerDir.data.results}
          loading={ledgerDir.loading}
          error={ledgerDir.error}
          columns={[
            {
              label: 'Recorded At',
              cell: (row) => (
                <div>
                  <div className="whitespace-nowrap">{formatDateShort(row.created_at.slice(0, 10))}</div>
                  <div className="text-[11px] text-slate-500">{row.created_by?.name || 'System'}</div>
                </div>
              ),
            },
            {
              label: 'Employee',
              cell: (row) => (
                <div>
                  <div className="font-medium text-[#0F172A]">{row.employee.name}</div>
                  <div className="text-[11px] text-slate-500">{row.employee.branch_name}</div>
                </div>
              ),
            },
            {
              label: 'Leave Type',
              cell: (row) => <span>{row.leave_type.name} ({row.leave_type.code}) · {row.leave_year}</span>,
            },
            {
              label: 'Transaction',
              cell: (row) => (
                <div className="flex flex-wrap items-center gap-1.5">
                  <LeaveTag label={row.transaction_type_label} tone={transactionTone(row.transaction_type)} />
                  {row.is_historical && <LeaveTag label="Historical" tone="warning" />}
                </div>
              ),
            },
            {
              label: 'Amount',
              cell: (row) => {
                const n = Number(row.amount);
                return (
                  <span className={`font-semibold tabular-nums ${n >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                    {n > 0 ? `+${row.amount}` : row.amount}
                  </span>
                );
              },
            },
            {
              label: 'Balance After',
              cell: (row) => <span className="font-medium tabular-nums">{row.balance_after}</span>,
            },
            {
              label: 'Reference / Dates',
              cell: (row) => (
                <div className="text-[11.5px] text-slate-600">
                  {row.reference_code && <div className="font-mono text-[11px]">{row.reference_code}</div>}
                  {row.historical_start_date && row.historical_end_date && (
                    <div>
                      {formatDateShort(row.historical_start_date)} – {formatDateShort(row.historical_end_date)}
                    </div>
                  )}
                  {!row.reference_code && !row.historical_start_date && '—'}
                </div>
              ),
            },
            {
              label: 'Reason',
              cell: (row) => <span className="text-slate-700">{row.reason}</span>,
            },
          ]}
        />

        <ServerPagination data={ledgerDir.data} setPage={setLedPage} setSize={setLedSize} />
      </section>
      )}

      {/* QUICK BALANCE AUDIT DRAWER */}
      <Drawer
        open={drawerBalance !== null}
        onClose={() => setDrawerBalance(null)}
        title={drawerBalance ? `${drawerBalance.employee.name} — ${drawerBalance.leave_type.name}` : 'Balance Ledger'}
        subtitle={drawerBalance ? `Leave Year ${drawerBalance.leave_year} · ${drawerBalance.employee.branch_name}` : undefined}
        widthClass="max-w-2xl"
      >
        {drawerBalance && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[12.5px]">
              {[
                ['Opening', drawerBalance.opening_balance],
                ['Accrued', drawerBalance.accrued],
                ['Carried Fwd', drawerBalance.carried_forward],
                ['Adjusted', drawerBalance.adjusted],
                ['Used', drawerBalance.used],
                ['Pending', drawerBalance.pending],
                ['Expired', drawerBalance.expired],
                ['Available', drawerBalance.available_balance],
              ].map(([label, val]) => (
                <div key={label} className="border border-slate-200 rounded-[6px] p-2.5 bg-slate-50/70">
                  <div className="text-[11px] text-slate-500">{label}</div>
                  <div className="text-[14px] font-semibold tabular-nums text-[#0F172A]">{val}</div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13.5px] font-semibold text-[#0F172A]">Audit Transactions</h3>
              <ExportActions
                path="leave/ledger"
                query={{
                  employee: drawerBalance.employee.id,
                  leave_type: drawerBalance.leave_type.id,
                  year: drawerBalance.leave_year,
                }}
              />
            </div>

            <Notice error={drawerError} />

            {drawerLoading ? (
              <p className="text-[13px] text-slate-600 py-4">Loading ledger entries...</p>
            ) : drawerEntries.length === 0 ? (
              <p className="text-[13px] text-slate-500 py-4">No ledger transactions recorded for this balance yet.</p>
            ) : (
              <div className="space-y-2">
                {drawerEntries.map((entry) => {
                  const n = Number(entry.amount);
                  return (
                    <div key={entry.id} className="border border-slate-200 rounded-[6px] p-3 text-[12.5px] space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <LeaveTag label={entry.transaction_type_label} tone={transactionTone(entry.transaction_type)} />
                        <span className={`font-semibold tabular-nums ${n >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                          {n > 0 ? `+${entry.amount}` : entry.amount} (After: {entry.balance_after})
                        </span>
                      </div>
                      <p className="text-slate-800">{entry.reason}</p>
                      <div className="flex flex-wrap items-center justify-between text-[11px] text-slate-500">
                        <span>{formatDateShort(entry.created_at.slice(0, 10))} · {entry.created_by?.name || 'System'}</span>
                        {entry.historical_start_date && entry.historical_end_date && (
                          <span>Dates: {formatDateShort(entry.historical_start_date)} – {formatDateShort(entry.historical_end_date)}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* MODAL 1: ADJUST BALANCE */}
      <Modal
        open={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        title="Adjust Leave Balance"
        subtitle="Record a positive credit or negative deduction with a mandatory audit reason."
      >
        <form id="adjust-balance-form" onSubmit={submitAdjustment} className="space-y-3.5">
          <Notice error={adjError} />
          <Field label="Employee" required>
            <select
              aria-label="Adjustment employee"
              className={inputBaseClass}
              value={adjEmployee}
              onChange={(e) => {setAdjEmployee(e.target.value); setAdjVersion(null);}}
              required
            >
              <option value="">Choose employee...</option>
              {activeEmployees.map((emp) => (
                <option key={emp.id} value={String(emp.id)}>
                  {emp.name} ({emp.branch_name})
                </option>
              ))}
            </select>
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Leave Type" required>
              <select
                aria-label="Adjustment leave type"
                className={inputBaseClass}
                value={adjLeaveType}
                onChange={(e) => {setAdjLeaveType(e.target.value); setAdjVersion(null);}}
                required
              >
                <option value="">Choose leave type...</option>
                {(options?.leave_types ?? []).map((lt) => (
                  <option key={lt.id} value={String(lt.id)}>{lt.name} ({lt.code})</option>
                ))}
              </select>
            </Field>
            <Field label="Leave Year" required>
              <input
                aria-label="Adjustment year"
                type="number"
                min={2000}
                max={2100}
                className={inputBaseClass}
                value={adjYear}
                onChange={(e) => {setAdjYear(e.target.value); setAdjVersion(null);}}
                required
              />
            </Field>
          </div>

          <Field label="Adjustment Days (+ to add, - to deduct)" required>
            <input
              aria-label="Adjustment days"
              type="number"
              step="0.5"
              placeholder="e.g. 2 or -1.5"
              className={inputBaseClass}
              value={adjAmount}
              onChange={(e) => setAdjAmount(e.target.value)}
              required
            />
          </Field>

          <label className="flex items-center gap-2 text-[12.5px] text-slate-700">
            <input
              type="checkbox"
              aria-label="Override negative balance limit"
              checked={adjOverrideNeg}
              onChange={(e) => setAdjOverrideNeg(e.target.checked)}
              className="rounded border-slate-300 text-[#1E3A8A]"
            />
            <span>Override negative balance policy limit (requires clear reason)</span>
          </label>

          <Field label="Audit Reason" required>
            <textarea
              aria-label="Adjustment reason"
              rows={3}
              className={`${inputBaseClass} !h-auto py-2`}
              placeholder="Explain why this leave balance is being adjusted..."
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              required
            />
          </Field>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setAdjustOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={adjSaving}>{adjSaving ? 'Saving...' : 'Save Adjustment'}</Button>
          </div>
        </form>
      </Modal>

      {/* MODAL 2: RECORD HISTORICAL LEAVE */}
      <Modal
        open={histOpen}
        onClose={() => setHistOpen(false)}
        title="Record Historical Leave"
        subtitle="Log previously taken leave using the active working-day and holiday calculator."
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={submitHistoricalLeave} className="space-y-3.5">
          <Notice error={histError} />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Employee" required>
              <select
                aria-label="Historical employee"
                className={inputBaseClass}
                value={histEmployee}
                onChange={(e) => setHistEmployee(e.target.value)}
                required
              >
                <option value="">Choose employee...</option>
                {activeEmployees.map((emp) => (
                  <option key={emp.id} value={String(emp.id)}>
                    {emp.name} ({emp.branch_name})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Leave Type" required>
              <select
                aria-label="Historical leave type"
                className={inputBaseClass}
                value={histLeaveType}
                onChange={(e) => setHistLeaveType(e.target.value)}
                required
              >
                <option value="">Choose leave type...</option>
                {(options?.leave_types ?? []).map((lt) => (
                  <option key={lt.id} value={String(lt.id)}>{lt.name} ({lt.code})</option>
                ))}
              </select>
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Start Date" required>
              <input
                aria-label="Historical start date"
                type="date"
                className={inputBaseClass}
                value={histStart}
                onChange={(e) => {
                  const val = e.target.value;
                  setHistStart(val);
                  if (histDuration !== 'full' || histEnd < val) setHistEnd(val);
                }}
                required
              />
            </Field>
            <Field label="End Date" required>
              <input
                aria-label="Historical end date"
                type="date"
                className={inputBaseClass}
                value={histDuration === 'full' ? histEnd : histStart}
                disabled={histDuration !== 'full'}
                onChange={(e) => setHistEnd(e.target.value)}
                required
              />
            </Field>
            <Field label="Duration" required>
              <select
                aria-label="Historical duration"
                className={inputBaseClass}
                value={histDuration}
                onChange={(e) => {
                  const d = e.target.value as LeaveDurationType;
                  setHistDuration(d);
                  if (d !== 'full') setHistEnd(histStart);
                }}
              >
                <option value="full">Full Day</option>
                <option value="half_am">Half Day — Morning</option>
                <option value="half_pm">Half Day — Afternoon</option>
              </select>
            </Field>
          </div>

          <div className="border border-slate-200 rounded-[6px] bg-slate-50/80 p-3 text-[12.5px] space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#0F172A]">Calculated Working-Day Deduction</span>
              {histPreviewLoading && <span className="text-slate-500">Calculating...</span>}
              {histPreview && !histPreviewLoading && (
                <span className="font-semibold text-[#0e6b6e]">{histPreview.charged_days} day(s) charged</span>
              )}
            </div>
            <Notice error={histPreviewError} />
            {histPreview && (
              <>
                <div className="text-slate-600">
                  Calendar: {histPreview.calendar_days} · Working: {histPreview.working_days} · Holidays excluded: {histPreview.holiday_days} · Weekly offs excluded: {histPreview.weekly_off_days}
                  {histPreview.intervening_counted_days > 0 ? ` · Intervening counted: ${histPreview.intervening_counted_days}` : ''}
                </div>
                {histPreview.warnings.length > 0 && (
                  <ul className="list-disc pl-4 text-amber-700 text-[12px]">
                    {histPreview.warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>

          <label className="flex items-center gap-2 text-[12.5px] text-slate-700">
            <input
              type="checkbox"
              aria-label="Override historical negative balance limit"
              checked={histOverrideNeg}
              onChange={(e) => setHistOverrideNeg(e.target.checked)}
              className="rounded border-slate-300 text-[#1E3A8A]"
            />
            <span>Allow negative balance override for historical backfill</span>
          </label>

          <Field label="Reason" required>
            <textarea
              aria-label="Historical reason"
              rows={3}
              className={`${inputBaseClass} !h-auto py-2`}
              placeholder="Provide reason / legacy reference for this historical leave..."
              value={histReason}
              onChange={(e) => setHistReason(e.target.value)}
              required
            />
          </Field>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setHistOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={histSaving}>{histSaving ? 'Recording...' : 'Record Historical Leave'}</Button>
          </div>
        </form>
      </Modal>

      {/* MODAL 3: INITIALIZE / RUN ACCRUAL */}
      <Modal
        open={allocOpen}
        onClose={() => setAllocOpen(false)}
        title="Initialize Balances / Run Monthly Accrual"
        subtitle="Idempotent per period: re-running skips employees already credited for the selected year or month."
      >
        <form onSubmit={submitAllocate} className="space-y-3.5">
          <Notice error={allocError} />

          {allocResult && (
            <div className="p-3 rounded-[6px] bg-emerald-50 border border-emerald-200 text-emerald-900 text-[12.5px]">
              <strong>{allocResult.reference_code}:</strong> {allocResult.credited_count} balance(s) credited, {allocResult.skipped_count} skipped.
            </div>
          )}

          <Field label="Operation Mode" required>
            <select
              aria-label="Allocation mode"
              className={inputBaseClass}
              value={allocMode}
              onChange={(e) => setAllocMode(e.target.value as 'opening' | 'monthly_accrual')}
            >
              <option value="opening">Initialize Annual Opening Allocation</option>
              <option value="monthly_accrual">Run Monthly Accrual</option>
            </select>
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Leave Year" required>
              <input
                aria-label="Allocation year"
                type="number"
                min={2000}
                max={2100}
                className={inputBaseClass}
                value={allocYear}
                onChange={(e) => setAllocYear(e.target.value)}
                required
              />
            </Field>
            {allocMode === 'monthly_accrual' && (
              <Field label="Month" required>
                <select
                  aria-label="Allocation month"
                  className={inputBaseClass}
                  value={allocMonth}
                  onChange={(e) => setAllocMonth(e.target.value)}
                >
                  {MONTHS.map((m) => (
                    <option key={m.value} value={m.value}>{m.label}</option>
                  ))}
                </select>
              </Field>
            )}
          </div>

          {canManageOrg && (
            <Field label="Branch (optional)">
              <select
                aria-label="Allocation branch"
                className={inputBaseClass}
                value={allocBranch}
                onChange={(e) => setAllocBranch(e.target.value)}
              >
                <option value="all">All active branches</option>
                {(options?.branches ?? []).map((b) => (
                  <option key={b.id} value={String(b.id)}>{b.name}</option>
                ))}
              </select>
            </Field>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Employee (optional)">
              <select
                aria-label="Allocation employee"
                className={inputBaseClass}
                value={allocEmployee}
                onChange={(e) => setAllocEmployee(e.target.value)}
              >
                <option value="all">All active employees</option>
                {activeEmployees.map((emp) => (
                  <option key={emp.id} value={String(emp.id)}>{emp.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Leave Type (optional)">
              <select
                aria-label="Allocation leave type"
                className={inputBaseClass}
                value={allocLeaveType}
                onChange={(e) => setAllocLeaveType(e.target.value)}
              >
                <option value="all">All matching leave types</option>
                {(options?.leave_types ?? []).map((lt) => (
                  <option key={lt.id} value={String(lt.id)}>{lt.name} ({lt.code})</option>
                ))}
              </select>
            </Field>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setAllocOpen(false)}>Close</Button>
            <Button type="submit" disabled={allocSaving}>
              {allocSaving ? 'Running...' : allocMode === 'opening' ? 'Run Opening Allocation' : 'Run Monthly Accrual'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
