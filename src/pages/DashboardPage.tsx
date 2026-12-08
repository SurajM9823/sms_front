import React, { useMemo, useState } from 'react';
import {
  Users,
  Footprints,
  TrendingUp,
  Send,
  AlertCircle,
  ArrowRight,
  Cake,
  ClipboardList,
  RefreshCw,
  MessageSquareWarning,
  CalendarOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/ui/PageHeader';
import { Button } from '../components/ui/Button';
import { StatusBadge } from '../components/ui/StatusBadge';
import { DateRangeFilter } from '../components/ui/DateRangeFilter';
import {
  formatBirthdayDisplay,
  formatDateShort,
  formatNPR,
  formatTimeOnly,
  getDaysUntilBirthday,
  isWithinDateRange,
  toDateKey,
} from '../utils/formatters';

export const DashboardPage: React.FC = () => {
  const {
    state,
    effectiveBranchId,
    setSelectedBranchFilter,
    currentPermissions,
    getBranchName,
    getHolidayStatus,
    navigate,
    retryFailedSms,
    sendBirthdaySms,
    updateInquiryStatus,
  } = useApp();

  const todayKey = toDateKey();
  const [startDate, setStartDate] = useState(todayKey);
  const [endDate, setEndDate] = useState(todayKey);

  const inBranch = (branchId: string) =>
    effectiveBranchId === 'all' || branchId === effectiveBranchId;

  const todayHoliday = getHolidayStatus(todayKey);

  const scopedCustomers = useMemo(
    () => state.customers.filter((c) => inBranch(c.branchId)),
    [state.customers, effectiveBranchId]
  );

  const filteredVisits = useMemo(
    () =>
      state.visits.filter(
        (v) =>
          inBranch(v.branchId) &&
          isWithinDateRange(v.visitDateTime, startDate, endDate)
      ),
    [state.visits, effectiveBranchId, startDate, endDate]
  );

  const filteredSales = useMemo(
    () =>
      state.sales.filter(
        (s) => inBranch(s.branchId) && isWithinDateRange(s.date, startDate, endDate)
      ),
    [state.sales, effectiveBranchId, startDate, endDate]
  );

  const filteredSms = useMemo(
    () =>
      state.smsLogs.filter(
        (l) => inBranch(l.branchId) && isWithinDateRange(l.sentAt, startDate, endDate)
      ),
    [state.smsLogs, effectiveBranchId, startDate, endDate]
  );

  const totalSalesAmount = filteredSales.reduce((acc, s) => acc + s.amount, 0);

  const smsStats = useMemo(() => {
    const delivered = filteredSms.filter((l) => l.status === 'Delivered (Demo)').length;
    const sentOnly = filteredSms.filter((l) => l.status === 'Sent (Demo)').length;
    const failed = filteredSms.filter((l) => l.status === 'Failed (Demo)').length;
    const pending = filteredSms.filter((l) => l.status === 'Pending').length;
    return {
      totalSent: delivered + sentOnly,
      delivered,
      sentOnly,
      failed,
      pending,
    };
  }, [filteredSms]);

  // Recent lists (branch-scoped & filtered by date range)
  const recentVisits = useMemo(
    () =>
      filteredVisits
        .slice()
        .sort((a, b) => b.visitDateTime.localeCompare(a.visitDateTime))
        .slice(0, 6),
    [filteredVisits]
  );

  const recentSales = useMemo(
    () =>
      filteredSales
        .slice()
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 6),
    [filteredSales]
  );

  const recentDailyReports = useMemo(
    () =>
      state.dailyReports
        .filter(
          (r) => inBranch(r.branchId) && isWithinDateRange(r.date, startDate, endDate)
        )
        .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
        .slice(0, 3),
    [state.dailyReports, effectiveBranchId, startDate, endDate]
  );

  const recentFieldReports = useMemo(
    () =>
      state.fieldReports
        .filter(
          (r) => inBranch(r.branchId) && isWithinDateRange(r.date, startDate, endDate)
        )
        .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
        .slice(0, 3),
    [state.fieldReports, effectiveBranchId, startDate, endDate]
  );

  // Operational Alerts
  const openInquiries = useMemo(
    () =>
      state.visits
        .filter(
          (v) =>
            v.entryType === 'Inquiry' &&
            (v.inquiryStatus === 'Open' || !v.inquiryStatus) &&
            inBranch(v.branchId)
        )
        .sort((a, b) => b.visitDateTime.localeCompare(a.visitDateTime)),
    [state.visits, effectiveBranchId]
  );

  const failedSmsItems = useMemo(
    () =>
      state.smsLogs
        .filter((l) => l.status === 'Failed (Demo)' && inBranch(l.branchId))
        .slice(0, 4),
    [state.smsLogs, effectiveBranchId]
  );

  const upcomingBirthdays = useMemo(() => {
    return state.employees
      .filter((e) => e.status === 'Active' && inBranch(e.branchId))
      .map((e) => ({
        employee: e,
        daysUntil: getDaysUntilBirthday(e.dateOfBirth),
        wishedToday: state.smsLogs.some(
          (l) =>
            l.referenceKey === `birthday:${e.id}:${todayKey}` &&
            l.status !== 'Failed (Demo)'
        ),
      }))
      .filter((item) => item.daysUntil <= 14)
      .sort((a, b) => a.daysUntil - b.daysUntil)
      .slice(0, 5);
  }, [state.employees, state.smsLogs, effectiveBranchId, todayKey]);

  const missingDailyEmployees = useMemo(() => {
    if (!state.generalSettings.dailyReportDeadlineEnabled || todayHoliday.isHoliday) {
      return [];
    }
    const submittedToday = new Set(
      state.dailyReports.filter((r) => r.date === todayKey).map((r) => r.employeeId)
    );
    return state.employees.filter(
      (e) =>
        e.status === 'Active' &&
        e.dailyReportRequired &&
        inBranch(e.branchId) &&
        !submittedToday.has(e.id)
    );
  }, [
    state.employees,
    state.dailyReports,
    state.generalSettings.dailyReportDeadlineEnabled,
    todayHoliday.isHoliday,
    effectiveBranchId,
    todayKey,
  ]);

  const summaryStats = [
    {
      label: 'Total Customers',
      value: scopedCustomers.length.toLocaleString('en-IN'),
      icon: Users,
      accent: 'text-[#1E3A8A]',
      onClick: () => navigate('customers', 'list'),
    },
    {
      label: 'Visits & Inquiries',
      value: filteredVisits.length.toLocaleString('en-IN'),
      sub:
        openInquiries.length > 0 ? `${openInquiries.length} open inquir${openInquiries.length > 1 ? 'ies' : 'y'}` : undefined,
      icon: Footprints,
      accent: 'text-[#1E3A8A]',
      onClick: () => navigate('customers', 'visits'),
    },
    {
      label: 'Sales',
      value: formatNPR(totalSalesAmount),
      icon: TrendingUp,
      accent: 'text-[#15803D]',
      onClick: () => navigate('sales'),
    },
    {
      label: 'SMS Sent',
      value: smsStats.totalSent.toLocaleString('en-IN'),
      icon: Send,
      accent: 'text-[#15803D]',
      onClick: () => navigate('sms', 'history'),
    },
    {
      label: 'SMS Failed',
      value: smsStats.failed.toLocaleString('en-IN'),
      icon: AlertCircle,
      accent: smsStats.failed > 0 ? 'text-[#B91C1C]' : 'text-slate-500',
      onClick: () => navigate('sms', 'history'),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Dashboard"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <DateRangeFilter
              startDate={startDate}
              endDate={endDate}
              onStartDateChange={setStartDate}
              onEndDateChange={setEndDate}
            />

            {currentPermissions.viewAllBranches && (
              <select
                aria-label="Filter dashboard by branch"
                value={effectiveBranchId}
                onChange={(e) => setSelectedBranchFilter(e.target.value)}
                className="h-8 px-2.5 text-[12.5px] bg-white border border-slate-300 rounded-[6px] text-[#0F172A] sm:hidden"
              >
                <option value="all">All Branches</option>
                {state.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        }
      />

      {/* 5 Compact Summary Statistics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">
        {summaryStats.map((stat) => {
          const Icon = stat.icon;
          return (
            <button
              key={stat.label}
              type="button"
              onClick={stat.onClick}
              className="text-left bg-white border border-slate-200 rounded-[6px] px-3.5 py-3 hover:border-slate-300 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-slate-600 truncate">
                  {stat.label}
                </span>
                <Icon className={`w-4 h-4 shrink-0 ${stat.accent}`} />
              </div>
              <div className="mt-1.5 text-[18px] font-semibold text-[#0F172A] tabular-nums tracking-tight truncate">
                {stat.value}
              </div>
              {stat.sub && (
                <div className="mt-0.5 text-[11px] font-medium text-[#1E3A8A] truncate">
                  {stat.sub}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Main Content Grid: Visits & Inquiries + Sales */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* A. Recent Visits & Inquiries */}
        <section className="bg-white border border-slate-200 rounded-[6px] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
            <h2 className="text-[14px] font-semibold text-[#0F172A]">
              Customer Visits &amp; Inquiries
            </h2>
            <button
              type="button"
              onClick={() => navigate('customers', 'visits')}
              className="text-[12px] font-medium text-[#1E3A8A] hover:underline inline-flex items-center gap-1"
            >
              <span>View all</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11.5px] font-medium text-slate-600">
                  <th className="py-2 px-3.5">Customer</th>
                  <th className="py-2 px-3">Type</th>
                  <th className="py-2 px-3">Time</th>
                  <th className="py-2 px-3">Branch</th>
                  <th className="py-2 px-3.5">Recorded by</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {recentVisits.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-500">
                      No visits or inquiries in selected dates.
                    </td>
                  </tr>
                ) : (
                  recentVisits.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3.5">
                        <button
                          type="button"
                          onClick={() => navigate('customers', 'list', v.customerId)}
                          className="font-medium text-[#0F172A] hover:text-[#1E3A8A] hover:underline text-left block truncate max-w-[160px]"
                        >
                          {v.customerName}
                        </button>
                        {v.purpose && (
                          <div className="text-[11px] text-slate-500 truncate max-w-[160px]">
                            {v.purpose}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span
                          className={`text-[11.5px] font-medium ${
                            v.entryType === 'Inquiry' ? 'text-[#1E3A8A]' : 'text-slate-600'
                          }`}
                        >
                          {v.entryType}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-slate-600 tabular-nums whitespace-nowrap">
                        {v.visitDateTime.slice(0, 10) === todayKey
                          ? formatTimeOnly(v.visitDateTime)
                          : formatDateShort(v.visitDateTime)}
                      </td>
                      <td className="py-2 px-3 text-slate-700 whitespace-nowrap">
                        {getBranchName(v.branchId)}
                      </td>
                      <td className="py-2 px-3.5 text-slate-600 truncate max-w-[115px]">
                        {v.recordedBy}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* B. Recent Sales */}
        <section className="bg-white border border-slate-200 rounded-[6px] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
            <h2 className="text-[14px] font-semibold text-[#0F172A]">Sales Records</h2>
            <button
              type="button"
              onClick={() => navigate('sales')}
              className="text-[12px] font-medium text-[#1E3A8A] hover:underline inline-flex items-center gap-1"
            >
              <span>View all</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11.5px] font-medium text-slate-600">
                  <th className="py-2 px-3.5">Reference</th>
                  <th className="py-2 px-3">Customer</th>
                  <th className="py-2 px-3 text-right">Amount</th>
                  <th className="py-2 px-3.5 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {recentSales.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-500">
                      No sales in selected dates.
                    </td>
                  </tr>
                ) : (
                  recentSales.map((sale) => (
                    <tr key={sale.id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3.5 font-mono-num text-slate-700 whitespace-nowrap">
                        {sale.referenceNumber}
                      </td>
                      <td className="py-2 px-3">
                        <div className="font-medium text-[#0F172A] truncate max-w-[190px]">
                          {sale.customerName}
                        </div>
                        <div className="text-[11.5px] text-slate-500">
                          {getBranchName(sale.branchId)}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right font-medium text-[#0F172A] tabular-nums whitespace-nowrap">
                        {formatNPR(sale.amount)}
                      </td>
                      <td className="py-2 px-3.5 text-right text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDateShort(sale.date)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Secondary Grid: SMS Activity + Employee Activity + Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* C. SMS Activity */}
        <section className="bg-white border border-slate-200 rounded-[6px] flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
            <h2 className="text-[14px] font-semibold text-[#0F172A]">SMS Activity</h2>
            <button
              type="button"
              onClick={() => navigate('sms', 'history')}
              className="text-[12px] font-medium text-[#1E3A8A] hover:underline"
            >
              History
            </button>
          </div>
          <div className="p-4 space-y-3 flex-1">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="border border-slate-200 rounded-[6px] p-2.5">
                <div className="text-[11.5px] text-slate-600">Total Sent</div>
                <div className="text-[18px] font-semibold text-[#0F172A] tabular-nums mt-0.5">
                  {smsStats.totalSent}
                </div>
              </div>
              <div className="border border-slate-200 rounded-[6px] p-2.5">
                <div className="text-[11.5px] text-slate-600">
                  {state.smsGateway.deliveryReportSupported ? 'Delivered (Demo)' : 'Sent (Demo)'}
                </div>
                <div className="text-[18px] font-semibold text-[#15803D] tabular-nums mt-0.5">
                  {state.smsGateway.deliveryReportSupported
                    ? smsStats.delivered
                    : smsStats.totalSent}
                </div>
              </div>
              <div className="border border-slate-200 rounded-[6px] p-2.5">
                <div className="text-[11.5px] text-slate-600">Failed</div>
                <div
                  className={`text-[18px] font-semibold tabular-nums mt-0.5 ${
                    smsStats.failed > 0 ? 'text-[#B91C1C]' : 'text-[#0F172A]'
                  }`}
                >
                  {smsStats.failed}
                </div>
              </div>
              <div className="border border-slate-200 rounded-[6px] p-2.5">
                <div className="text-[11.5px] text-slate-600">Pending</div>
                <div className="text-[18px] font-semibold text-[#B45309] tabular-nums mt-0.5">
                  {smsStats.pending}
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[12px]">
              <span className="text-slate-600">
                Active automation rules:{' '}
                <strong className="text-[#0F172A] tabular-nums">
                  {state.automations.filter((a) => a.enabled).length} / {state.automations.length}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => navigate('sms', 'automation')}
                className="text-[#1E3A8A] font-medium hover:underline"
              >
                Manage rules
              </button>
            </div>
          </div>
        </section>

        {/* D. Employee Activity */}
        <section className="bg-white border border-slate-200 rounded-[6px] flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
            <h2 className="text-[14px] font-semibold text-[#0F172A]">Employee Activity</h2>
            <button
              type="button"
              onClick={() => navigate('employees', 'daily')}
              className="text-[12px] font-medium text-[#1E3A8A] hover:underline"
            >
              All reports
            </button>
          </div>
          <div className="p-4 space-y-3.5 flex-1">
            <div className="flex items-center justify-between text-[12.5px] pb-2.5 border-b border-slate-100">
              <span className="text-slate-600">Pending compulsory reports today</span>
              {todayHoliday.isHoliday ? (
                <span className="text-[11.5px] font-medium text-slate-500">Holiday</span>
              ) : (
                <span
                  className={`font-semibold tabular-nums ${
                    missingDailyEmployees.length > 0 ? 'text-[#B45309]' : 'text-[#15803D]'
                  }`}
                >
                  {missingDailyEmployees.length}
                </span>
              )}
            </div>

            <div>
              <div className="text-[11.5px] font-medium text-slate-500 mb-1.5">
                Daily Reports ({recentDailyReports.length})
              </div>
              <div className="space-y-2">
                {recentDailyReports.length === 0 ? (
                  <p className="text-[12.5px] text-slate-500">No daily reports in selected dates.</p>
                ) : (
                  recentDailyReports.map((r) => (
                    <div key={r.id} className="text-[12.5px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[#0F172A] truncate">
                          {r.employeeName}
                        </span>
                        <span className="text-[11.5px] text-slate-500 tabular-nums shrink-0">
                          {formatDateShort(r.date)}
                        </span>
                      </div>
                      <p className="text-[12px] text-slate-600 truncate">{r.workCompleted}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <div className="text-[11.5px] font-medium text-slate-500 mb-1.5">
                Field Reports ({recentFieldReports.length})
              </div>
              <div className="space-y-2">
                {recentFieldReports.length === 0 ? (
                  <p className="text-[12.5px] text-slate-500">No field reports in selected dates.</p>
                ) : (
                  recentFieldReports.map((fr) => (
                    <div key={fr.id} className="text-[12.5px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[#0F172A] truncate">
                          {fr.customerOrOrg}
                        </span>
                        <span className="text-[11.5px] text-slate-500 shrink-0">
                          {fr.employeeName.split(' ')[0]}
                        </span>
                      </div>
                      <p className="text-[12px] text-slate-600 truncate">
                        {fr.location} · {fr.purpose}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>

        {/* E. Operational Alerts */}
        <section className="bg-white border border-slate-200 rounded-[6px] flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
            <h2 className="text-[14px] font-semibold text-[#0F172A]">Alerts</h2>
            <span className="text-[11.5px] text-slate-500">Action required</span>
          </div>
          <div className="p-4 space-y-3.5 flex-1">
            {/* Open Customer Inquiries Alert */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[12px] font-medium text-[#0F172A] inline-flex items-center gap-1.5">
                  <MessageSquareWarning className="w-3.5 h-3.5 text-[#1E3A8A]" />
                  <span>Open Inquiries ({openInquiries.length})</span>
                </span>
                {openInquiries.length > 0 && (
                  <button
                    type="button"
                    onClick={() => navigate('customers', 'visits')}
                    className="text-[11.5px] font-medium text-[#1E3A8A] hover:underline"
                  >
                    View all
                  </button>
                )}
              </div>
              {openInquiries.length === 0 ? (
                <p className="text-[12px] text-slate-500">No open inquiries pending follow-up.</p>
              ) : (
                <div className="space-y-1.5">
                  {openInquiries.slice(0, 2).map((inq) => (
                    <div
                      key={inq.id}
                      className="flex items-center justify-between gap-2 text-[12px] py-1 border-b border-slate-100 last:border-0"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-[#0F172A] truncate block">
                          {inq.customerName}
                        </span>
                        <span className="text-slate-500 text-[11.5px] truncate block">
                          {inq.purpose || 'Inquiry follow-up'}
                        </span>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => updateInquiryStatus(inq.id, 'Followed Up')}
                      >
                        Done
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Failed SMS Alert */}
            <div className="pt-2.5 border-t border-slate-100">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[12px] font-medium text-[#0F172A] inline-flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-[#B91C1C]" />
                  <span>Failed SMS ({failedSmsItems.length})</span>
                </span>
                {failedSmsItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => navigate('sms', 'history')}
                    className="text-[11.5px] font-medium text-[#1E3A8A] hover:underline"
                  >
                    Review
                  </button>
                )}
              </div>
              {failedSmsItems.length === 0 ? (
                <p className="text-[12px] text-slate-500">No failed messages.</p>
              ) : (
                <div className="space-y-1.5">
                  {failedSmsItems.slice(0, 2).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 text-[12px] py-1 border-b border-slate-100 last:border-0"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-[#0F172A] truncate block">
                          {item.recipientName}
                        </span>
                        <span className="text-slate-500 text-[11.5px]">{item.type}</span>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={<RefreshCw className="w-3 h-3" />}
                        onClick={() => retryFailedSms(item.id)}
                      >
                        Retry
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Upcoming Birthdays */}
            <div className="pt-2.5 border-t border-slate-100">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[12px] font-medium text-[#0F172A] inline-flex items-center gap-1.5">
                  <Cake className="w-3.5 h-3.5 text-[#1E3A8A]" />
                  <span>Birthdays</span>
                </span>
                <button
                  type="button"
                  onClick={() => navigate('employees', 'birthdays')}
                  className="text-[11.5px] font-medium text-[#1E3A8A] hover:underline"
                >
                  Open
                </button>
              </div>
              {upcomingBirthdays.length === 0 ? (
                <p className="text-[12px] text-slate-500">No birthdays in next 14 days.</p>
              ) : (
                <div className="space-y-1.5">
                  {upcomingBirthdays.slice(0, 2).map(({ employee, daysUntil, wishedToday }) => (
                    <div
                      key={employee.id}
                      className="flex items-center justify-between gap-2 text-[12px] py-0.5"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-[#0F172A] truncate block">
                          {employee.fullName}
                        </span>
                        <span className="text-[11.5px] text-slate-500">
                          {daysUntil === 0
                            ? 'Today'
                            : `${formatBirthdayDisplay(employee.dateOfBirth)} (in ${daysUntil}d)`}
                        </span>
                      </div>
                      {daysUntil === 0 ? (
                        wishedToday ? (
                          <StatusBadge status="Sent (Demo)" />
                        ) : (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => sendBirthdaySms(employee.id)}
                          >
                            Send Wish
                          </Button>
                        )
                      ) : (
                        <span className="text-[11.5px] text-slate-500">
                          {getBranchName(employee.branchId).split(' ')[0]}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Missing Compulsory Daily Reports (Holiday-Aware) */}
            {state.generalSettings.dailyReportDeadlineEnabled && (
              <div className="pt-2.5 border-t border-slate-100">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[12px] font-medium text-[#0F172A] inline-flex items-center gap-1.5">
                    {todayHoliday.isHoliday ? (
                      <CalendarOff className="w-3.5 h-3.5 text-slate-500" />
                    ) : (
                      <ClipboardList className="w-3.5 h-3.5 text-[#B45309]" />
                    )}
                    <span>
                      Missing Daily Reports ({todayHoliday.isHoliday ? 0 : missingDailyEmployees.length})
                    </span>
                  </span>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    Due {state.generalSettings.dailyReportDeadlineTime}
                  </span>
                </div>
                {todayHoliday.isHoliday ? (
                  <p className="text-[12px] text-slate-500">
                    {todayHoliday.reason} — no report alerts today.
                  </p>
                ) : missingDailyEmployees.length === 0 ? (
                  <p className="text-[12px] text-[#15803D]">
                    All compulsory daily reports submitted today.
                  </p>
                ) : (
                  <p className="text-[12px] text-slate-600 leading-snug">
                    {missingDailyEmployees
                      .slice(0, 4)
                      .map((e) => e.fullName)
                      .join(', ')}
                    {missingDailyEmployees.length > 4 &&
                      ` +${missingDailyEmployees.length - 4} more`}
                  </p>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
