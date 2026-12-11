import {SmsHistoryReport} from './SmsWorkflowPage';
import {ProjectReportsPage} from './ProjectReportsPage';
import {SiteVisitsPage} from './SiteVisitsPage';
import React, { useEffect, useMemo, useState } from 'react';
import { Download, Printer, RotateCcw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/ui/PageHeader';
import { Button } from '../components/ui/Button';
import { StatusBadge } from '../components/ui/StatusBadge';
import { EmptyState } from '../components/ui/EmptyState';
import { FilterCard, filterControlClass } from '../components/WorkspaceUI';
import { PaginationBar, usePagination } from '../components/ui/Pagination';
import { PrintHeader } from '../components/ui/PrintHeader';
import {
  exportToCsv,
  formatDateShort,
  formatDateTimeShort,
  formatNPR,
  isWithinDateRange,
  toDateKey,
} from '../utils/formatters';

type ReportKey = 'visits' | 'sales' | 'sms' | 'daily' | 'field' | 'branchwise' | 'projects' | 'site-visits';

const REPORT_LIST: { id: ReportKey; label: string }[] = [
  { id: 'visits', label: 'Visits & Inquiries' },
  { id: 'sales', label: 'Sales Report' },
  { id: 'sms', label: 'SMS Report' },
  { id: 'daily', label: 'Employee Daily Report' },
  { id: 'field', label: 'Employee Field Report' },
  { id: 'branchwise', label: 'Branch-wise Report' },
  { id: 'projects', label: 'Project Report' },
  { id: 'site-visits', label: 'Site Visit Report' },
];

export const ReportsPage: React.FC = () => {
  const { state, effectiveBranchId, currentPermissions, getBranchName, activeSubTab, navigate } = useApp();

  const todayKey = toDateKey();
  const activeReport: ReportKey = REPORT_LIST.some(report => report.id === activeSubTab) ? activeSubTab as ReportKey : 'visits';
  const setActiveReport = (report: ReportKey) => navigate('reports', report);
  const [fromDate, setFromDate] = useState(todayKey);
  const [toDate, setToDate] = useState(todayKey);
  const [branchFilter, setBranchFilter] = useState(effectiveBranchId);
  const [search, setSearch] = useState('');
  const [draftFrom, setDraftFrom] = useState(todayKey);
  const [draftTo, setDraftTo] = useState(todayKey);
  const [draftBranch, setDraftBranch] = useState(effectiveBranchId);
  const [draftSearch, setDraftSearch] = useState('');

  useEffect(() => {
    setBranchFilter(effectiveBranchId);
    setDraftBranch(effectiveBranchId);
  }, [effectiveBranchId]);

  const applyFilters = () => {
    setFromDate(draftFrom);
    setToDate(draftTo);
    setBranchFilter(draftBranch);
    setSearch(draftSearch);
  };

  const clearFilters = () => {
    setDraftFrom(todayKey);
    setDraftTo(todayKey);
    setDraftBranch(effectiveBranchId);
    setDraftSearch('');
    setFromDate(todayKey);
    setToDate(todayKey);
    setBranchFilter(effectiveBranchId);
    setSearch('');
  };

  const inBranch = (branchId: string) => {
    if (effectiveBranchId !== 'all' && branchId !== effectiveBranchId) return false;
    if (branchFilter !== 'all' && branchId !== branchFilter) return false;
    return true;
  };

  const q = search.trim().toLowerCase();

  // Filtered datasets
  const visitRows = useMemo(
    () =>
      state.visits
        .filter(
          (v) =>
            inBranch(v.branchId) &&
            isWithinDateRange(v.visitDateTime, fromDate, toDate) &&
            (!q ||
              v.customerName.toLowerCase().includes(q) ||
              v.customerMobile.includes(q) ||
              (v.purpose ?? '').toLowerCase().includes(q) ||
              (v.remarks ?? '').toLowerCase().includes(q) ||
              v.recordedBy.toLowerCase().includes(q))
        )
        .sort((a, b) => b.visitDateTime.localeCompare(a.visitDateTime)),
    [state.visits, effectiveBranchId, branchFilter, fromDate, toDate, q]
  );

  const salesRows = useMemo(
    () =>
      state.sales
        .filter(
          (s) =>
            inBranch(s.branchId) &&
            isWithinDateRange(s.date, fromDate, toDate) &&
            (!q ||
              s.customerName.toLowerCase().includes(q) ||
              s.referenceNumber.toLowerCase().includes(q) ||
              s.mobile.includes(q))
        )
        .sort((a, b) => b.date.localeCompare(a.date)),
    [state.sales, effectiveBranchId, branchFilter, fromDate, toDate, q]
  );

  const smsRows = useMemo(
    () =>
      state.smsLogs
        .filter(
          (l) =>
            inBranch(l.branchId) &&
            isWithinDateRange(l.sentAt, fromDate, toDate) &&
            (!q ||
              l.recipientName.toLowerCase().includes(q) ||
              l.mobile.includes(q) ||
              l.type.toLowerCase().includes(q))
        )
        .sort((a, b) => b.sentAt.localeCompare(a.sentAt)),
    [state.smsLogs, effectiveBranchId, branchFilter, fromDate, toDate, q]
  );

  const dailyRows = useMemo(
    () =>
      state.dailyReports
        .filter(
          (r) =>
            inBranch(r.branchId) &&
            isWithinDateRange(r.date, fromDate, toDate) &&
            (!q ||
              r.employeeName.toLowerCase().includes(q) ||
              r.workCompleted.toLowerCase().includes(q))
        )
        .sort((a, b) => b.date.localeCompare(a.date)),
    [state.dailyReports, effectiveBranchId, branchFilter, fromDate, toDate, q]
  );

  const fieldRows = useMemo(
    () =>
      state.fieldReports
        .filter(
          (f) =>
            inBranch(f.branchId) &&
            isWithinDateRange(f.date, fromDate, toDate) &&
            (!q ||
              f.employeeName.toLowerCase().includes(q) ||
              f.customerOrOrg.toLowerCase().includes(q) ||
              f.location.toLowerCase().includes(q))
        )
        .sort((a, b) => b.date.localeCompare(a.date)),
    [state.fieldReports, effectiveBranchId, branchFilter, fromDate, toDate, q]
  );

  const branchSummaryRows = useMemo(() => {
    return state.branches
      .filter((b) => inBranch(b.id))
      .map((b) => {
        const visitsList = state.visits.filter(
          (v) => v.branchId === b.id && isWithinDateRange(v.visitDateTime, fromDate, toDate)
        );
        const visits = visitsList.filter((v) => v.entryType !== 'Inquiry').length;
        const inquiries = visitsList.filter((v) => v.entryType === 'Inquiry').length;
        const sales = state.sales
          .filter((s) => s.branchId === b.id && isWithinDateRange(s.date, fromDate, toDate))
          .reduce((acc, s) => acc + s.amount, 0);
        const smsLogs = state.smsLogs.filter(
          (l) => l.branchId === b.id && isWithinDateRange(l.sentAt, fromDate, toDate)
        );
        const smsSent = smsLogs.filter((l) => l.status !== 'Failed (Demo)').length;
        const smsFailed = smsLogs.filter((l) => l.status === 'Failed (Demo)').length;
        const dailyCount = state.dailyReports.filter(
          (r) => r.branchId === b.id && isWithinDateRange(r.date, fromDate, toDate)
        ).length;
        const fieldCount = state.fieldReports.filter(
          (f) => f.branchId === b.id && isWithinDateRange(f.date, fromDate, toDate)
        ).length;
        return {
          branch: b,
          customers: state.customers.filter((c) => c.branchId === b.id).length,
          visits,
          inquiries,
          sales,
          smsSent,
          smsFailed,
          dailyCount,
          fieldCount,
        };
      });
  }, [state, effectiveBranchId, branchFilter, fromDate, toDate]);

  // 15-record pagination for every report table
  const visitPagination = usePagination(visitRows, 15);
  const salesPagination = usePagination(salesRows, 15);
  const smsPagination = usePagination(smsRows, 15);
  const dailyPagination = usePagination(dailyRows, 15);
  const fieldPagination = usePagination(fieldRows, 15);
  const branchPagination = usePagination(branchSummaryRows, 15);

  const handleExportExcel = () => {
    const suffix = `${fromDate || 'all'}_to_${toDate || 'all'}`;
    switch (activeReport) {
      case 'visits':
        exportToCsv(
          `visits-inquiries-report-${suffix}.csv`,
          [
            'Date & Time',
            'Type',
            'Customer',
            'Mobile',
            'Branch',
            'Purpose',
            'Remarks',
            'Inquiry Status',
            'Recorded By',
            'SMS Status',
          ],
          visitRows.map((v) => [
            formatDateTimeShort(v.visitDateTime),
            v.entryType,
            v.customerName,
            v.customerMobile,
            getBranchName(v.branchId),
            v.purpose ?? '',
            v.remarks ?? '',
            v.entryType === 'Inquiry' ? v.inquiryStatus ?? 'Open' : '',
            v.recordedBy,
            v.smsStatus ?? 'Skipped',
          ])
        );
        break;
      case 'sales':
        exportToCsv(
          `sales-report-${suffix}.csv`,
          ['Date', 'Reference No', 'Customer', 'Mobile', 'Amount (NPR)', 'Branch', 'Recorded By'],
          salesRows.map((s) => [
            s.date,
            s.referenceNumber,
            s.customerName,
            s.mobile,
            s.amount,
            getBranchName(s.branchId),
            s.recordedBy,
          ])
        );
        break;
      case 'sms':
        exportToCsv(
          `sms-report-${suffix}.csv`,
          ['Date & Time', 'Recipient', 'Mobile', 'Type', 'Branch', 'Status'],
          smsRows.map((l) => [
            formatDateTimeShort(l.sentAt),
            l.recipientName,
            l.mobile,
            l.type,
            getBranchName(l.branchId),
            l.status,
          ])
        );
        break;
      case 'daily':
        exportToCsv(
          `employee-daily-report-${suffix}.csv`,
          ['Date', 'Employee', 'Branch', 'Work Completed', 'Work Pending', 'Remarks'],
          dailyRows.map((r) => [
            r.date,
            r.employeeName,
            getBranchName(r.branchId),
            r.workCompleted,
            r.workPending,
            r.remarks ?? '',
          ])
        );
        break;
      case 'field':
        exportToCsv(
          `employee-field-report-${suffix}.csv`,
          [
            'Date',
            'Employee',
            'Branch',
            'Customer/Org',
            'Location',
            'Purpose',
            'Outcome',
            'Next Follow-up',
          ],
          fieldRows.map((f) => [
            f.date,
            f.employeeName,
            getBranchName(f.branchId),
            f.customerOrOrg,
            f.location,
            f.purpose,
            f.outcome,
            f.nextFollowUp ?? '',
          ])
        );
        break;
      case 'branchwise':
        exportToCsv(
          `branchwise-report-${suffix}.csv`,
          [
            'Branch',
            'Customers',
            'Visits',
            'Inquiries',
            'Sales (NPR)',
            'SMS Sent',
            'SMS Failed',
            'Daily Reports',
            'Field Reports',
          ],
          branchSummaryRows.map((b) => [
            b.branch.name,
            b.customers,
            b.visits,
            b.inquiries,
            b.sales,
            b.smsSent,
            b.smsFailed,
            b.dailyCount,
            b.fieldCount,
          ])
        );
        break;
    }
  };

  const currentReportLabel =
    REPORT_LIST.find((r) => r.id === activeReport)?.label ?? 'Report';

  if(activeReport==='sms')return <div className="space-y-4"><PageHeader title="SMS report" description="Saved scheduled messages and provider submission results." actions={<Button onClick={()=>navigate('reports')}>Back to reports</Button>}/><SmsHistoryReport/></div>;

  return (
    <div className="space-y-4">
      <PrintHeader
        title={currentReportLabel}
        subtitle={`${formatDateShort(fromDate)} to ${formatDateShort(toDate)} · ${getBranchName(branchFilter)}`}
      />

      <PageHeader
        title="Reports"
        description="Centralized operational summaries with Excel and print-ready PDF export."
      />

      {/* Select Report Category */}
      <div className="flex justify-center no-print">
        <select
          aria-label="Select Report Category"
          value={activeReport}
          onChange={(e) => {
            setActiveReport(e.target.value as ReportKey);
            setSearch('');
            setDraftSearch('');
          }}
          className="h-10 w-full max-w-md rounded-[5px] border-2 border-[#0e6b6e] bg-white px-3.5 text-[13.5px] font-medium text-[#0F172A] shadow-xs focus:outline-none focus:ring-2 focus:ring-[#0e6b6e]/25"
        >
          <option value="" disabled>Select Report Category</option>
          {REPORT_LIST.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </select>
      </div>

      {activeReport === 'projects' && <ProjectReportsPage embedded />}
      {activeReport === 'site-visits' && <SiteVisitsPage embedded />}

      {activeReport !== 'projects' && activeReport !== 'site-visits' && (
        <>
          {/* Filters */}
          <div className="no-print">
            <FilterCard>
              <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
                <span className="whitespace-nowrap font-medium text-slate-600">From date:</span>
                <input
                  aria-label="From date"
                  type="date"
                  className={filterControlClass}
                  value={draftFrom}
                  onChange={(e) => setDraftFrom(e.target.value)}
                />
              </label>
              <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
                <span className="whitespace-nowrap font-medium text-slate-600">To date:</span>
                <input
                  aria-label="To date"
                  type="date"
                  className={filterControlClass}
                  value={draftTo}
                  onChange={(e) => setDraftTo(e.target.value)}
                />
              </label>
              {currentPermissions.viewAllBranches && (
                <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
                  <span className="whitespace-nowrap font-medium text-slate-600">Branch:</span>
                  <select
                    aria-label="Filter report by branch"
                    value={draftBranch}
                    onChange={(e) => setDraftBranch(e.target.value)}
                    className={filterControlClass}
                  >
                    <option value="all">All Branches</option>
                    {state.branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {activeReport !== 'branchwise' && (
                <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
                  <span className="whitespace-nowrap font-medium text-slate-600">Search:</span>
                  <input
                    aria-label="Search records"
                    type="search"
                    className={filterControlClass}
                    placeholder="Search records..."
                    value={draftSearch}
                    onChange={(e) => setDraftSearch(e.target.value)}
                  />
                </label>
              )}
              <div className="inline-flex flex-wrap items-center gap-2 ml-auto">
                <Button
                  size="sm"
                  onClick={applyFilters}
                  className="!bg-[#0e6b6e] !text-white !border-[#0e6b6e] hover:!bg-[#0a5457]"
                >
                  Apply
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<RotateCcw className="w-3.5 h-3.5" />}
                  onClick={clearFilters}
                  className="!bg-slate-600 !text-white !border-slate-600 hover:!bg-slate-700"
                >
                  Clear
                </Button>
                <Button
                  size="sm"
                  icon={<Download className="w-3.5 h-3.5" />}
                  onClick={handleExportExcel}
                  className="!bg-[#16a34a] !text-white !border-[#16a34a] hover:!bg-[#15803d]"
                >
                  Export Excel
                </Button>
                <Button
                  size="sm"
                  icon={<Printer className="w-3.5 h-3.5" />}
                  onClick={() => window.print()}
                  className="!bg-[#0e6b6e] !text-white !border-[#0e6b6e] hover:!bg-[#0a5457]"
                >
                  Print / PDF
                </Button>
              </div>
            </FilterCard>
          </div>
        </>
      )}

      {/* REPORT 1: CUSTOMER VISITS & INQUIRIES */}
      {activeReport === 'visits' && (
        <div className="space-y-3 print-container">
          <div className="bg-white border border-slate-200 rounded-[6px] px-4 py-2.5 flex flex-wrap gap-x-6 gap-y-1 text-[13px]">
            <span className="text-slate-600">
              Total Records: <strong className="text-[#0F172A] tabular-nums">{visitRows.length}</strong>
            </span>
            <span className="text-slate-600">
              Visits:{' '}
              <strong className="text-[#0F172A] tabular-nums">
                {visitRows.filter((v) => v.entryType !== 'Inquiry').length}
              </strong>
            </span>
            <span className="text-slate-600">
              Inquiries:{' '}
              <strong className="text-[#B45309] tabular-nums">
                {visitRows.filter((v) => v.entryType === 'Inquiry').length}
              </strong>
            </span>
            <span className="text-slate-600">
              SMS Sent:{' '}
              <strong className="text-[#15803D] tabular-nums">
                {
                  visitRows.filter(
                    (v) => v.smsStatus && v.smsStatus !== 'Failed (Demo)' && v.smsStatus !== 'Skipped'
                  ).length
                }
              </strong>
            </span>
          </div>

          <div className="bg-white border border-slate-200 rounded-[6px] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#0e6b6e] text-white">
                  <tr className="divide-x divide-[#0a5457] text-[12.5px] font-medium">
                    <th className="py-2.5 px-3.5">Date &amp; Time</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Customer</th>
                    <th className="py-2.5 px-3">Mobile</th>
                    <th className="py-2.5 px-3">Branch</th>
                    <th className="py-2.5 px-3">Purpose / Remarks</th>
                    <th className="py-2.5 px-3.5">SMS Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13px]">
                  {visitPagination.paginatedItems.length === 0 ? (
                    <tr>
                      <td colSpan={7}>
                        <EmptyState title="No visits or inquiries in selected date range" />
                      </td>
                    </tr>
                  ) : (
                    visitPagination.paginatedItems.map((v) => (
                      <tr key={v.id}>
                        <td className="py-2 px-3.5 tabular-nums whitespace-nowrap text-slate-600">
                          {formatDateTimeShort(v.visitDateTime)}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          {v.entryType === 'Inquiry' ? (
                            <StatusBadge status={v.inquiryStatus ?? 'Open'} />
                          ) : (
                            <span className="text-[12px] text-slate-600">Visit</span>
                          )}
                        </td>
                        <td className="py-2 px-3 font-medium">{v.customerName}</td>
                        <td className="py-2 px-3 font-mono-num text-slate-700">{v.customerMobile}</td>
                        <td className="py-2 px-3">{getBranchName(v.branchId)}</td>
                        <td className="py-2 px-3 text-slate-700 max-w-[260px]">
                          <div>{v.purpose || '—'}</div>
                          {v.remarks && (
                            <div className="text-[11.5px] text-slate-500">{v.remarks}</div>
                          )}
                        </td>
                        <td className="py-2 px-3.5">
                          <StatusBadge status={v.smsStatus ?? 'Skipped'} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={visitPagination.page}
              totalPages={visitPagination.totalPages}
              totalItems={visitPagination.totalItems}
              offset={visitPagination.offset}
              onPageChange={visitPagination.setPage}
            />
          </div>
        </div>
      )}

      {/* REPORT 2: SALES REPORT */}
      {activeReport === 'sales' && (
        <div className="space-y-3 print-container">
          <div className="bg-white border border-slate-200 rounded-[6px] px-4 py-2.5 flex flex-wrap gap-x-6 gap-y-1 text-[13px]">
            <span className="text-slate-600">
              Transactions: <strong className="text-[#0F172A] tabular-nums">{salesRows.length}</strong>
            </span>
            <span className="text-slate-600">
              Total Sales:{' '}
              <strong className="text-[#15803D] tabular-nums">
                {formatNPR(salesRows.reduce((a, s) => a + s.amount, 0))}
              </strong>
            </span>
          </div>

          <div className="bg-white border border-slate-200 rounded-[6px] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#0e6b6e] text-white">
                  <tr className="divide-x divide-[#0a5457] text-[12.5px] font-medium">
                    <th className="py-2.5 px-3.5">Date</th>
                    <th className="py-2.5 px-3">Reference No.</th>
                    <th className="py-2.5 px-3">Customer</th>
                    <th className="py-2.5 px-3">Mobile</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                    <th className="py-2.5 px-3">Branch</th>
                    <th className="py-2.5 px-3.5">Recorded By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13px]">
                  {salesPagination.paginatedItems.length === 0 ? (
                    <tr>
                      <td colSpan={7}>
                        <EmptyState title="No sales in selected date range" />
                      </td>
                    </tr>
                  ) : (
                    salesPagination.paginatedItems.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2 px-3.5 tabular-nums whitespace-nowrap text-slate-600">
                          {formatDateShort(s.date)}
                        </td>
                        <td className="py-2 px-3 font-mono-num">{s.referenceNumber}</td>
                        <td className="py-2 px-3 font-medium">{s.customerName}</td>
                        <td className="py-2 px-3 font-mono-num text-slate-700">{s.mobile || '—'}</td>
                        <td className="py-2 px-3 text-right font-semibold tabular-nums">
                          {formatNPR(s.amount)}
                        </td>
                        <td className="py-2 px-3">{getBranchName(s.branchId)}</td>
                        <td className="py-2 px-3.5 text-slate-600">{s.recordedBy}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={salesPagination.page}
              totalPages={salesPagination.totalPages}
              totalItems={salesPagination.totalItems}
              offset={salesPagination.offset}
              onPageChange={salesPagination.setPage}
            />
          </div>
        </div>
      )}

      {/* REPORT 4: EMPLOYEE DAILY REPORT */}
      {activeReport === 'daily' && (
        <div className="space-y-3 print-container">
          <div className="bg-white border border-slate-200 rounded-[6px] px-4 py-2.5 flex flex-wrap gap-x-6 gap-y-1 text-[13px]">
            <span className="text-slate-600">
              Submitted Reports:{' '}
              <strong className="text-[#0F172A] tabular-nums">{dailyRows.length}</strong>
            </span>
            <span className="text-slate-600">
              Reporting Employees:{' '}
              <strong className="text-[#0F172A] tabular-nums">
                {new Set(dailyRows.map((r) => r.employeeId)).size}
              </strong>
            </span>
          </div>

          <div className="bg-white border border-slate-200 rounded-[6px] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#0e6b6e] text-white">
                  <tr className="divide-x divide-[#0a5457] text-[12.5px] font-medium">
                    <th className="py-2.5 px-3.5">Date</th>
                    <th className="py-2.5 px-3">Employee</th>
                    <th className="py-2.5 px-3">Branch</th>
                    <th className="py-2.5 px-3">Work Completed</th>
                    <th className="py-2.5 px-3.5">Work Pending</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13px]">
                  {dailyPagination.paginatedItems.length === 0 ? (
                    <tr>
                      <td colSpan={5}>
                        <EmptyState title="No daily reports in selected date range" />
                      </td>
                    </tr>
                  ) : (
                    dailyPagination.paginatedItems.map((r) => (
                      <tr key={r.id} className="align-top">
                        <td className="py-2 px-3.5 tabular-nums whitespace-nowrap text-slate-600">
                          {formatDateShort(r.date)}
                        </td>
                        <td className="py-2 px-3 font-medium whitespace-nowrap">{r.employeeName}</td>
                        <td className="py-2 px-3 whitespace-nowrap">{getBranchName(r.branchId)}</td>
                        <td className="py-2 px-3 text-slate-800">{r.workCompleted}</td>
                        <td className="py-2 px-3.5 text-slate-600">{r.workPending || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={dailyPagination.page}
              totalPages={dailyPagination.totalPages}
              totalItems={dailyPagination.totalItems}
              offset={dailyPagination.offset}
              onPageChange={dailyPagination.setPage}
            />
          </div>
        </div>
      )}

      {/* REPORT 5: EMPLOYEE FIELD REPORT */}
      {activeReport === 'field' && (
        <div className="space-y-3 print-container">
          <div className="bg-white border border-slate-200 rounded-[6px] px-4 py-2.5 flex flex-wrap gap-x-6 gap-y-1 text-[13px]">
            <span className="text-slate-600">
              Field Reports:{' '}
              <strong className="text-[#0F172A] tabular-nums">{fieldRows.length}</strong>
            </span>
            <span className="text-slate-600">
              Active Field Staff:{' '}
              <strong className="text-[#0F172A] tabular-nums">
                {new Set(fieldRows.map((f) => f.employeeId)).size}
              </strong>
            </span>
          </div>

          <div className="bg-white border border-slate-200 rounded-[6px] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#0e6b6e] text-white">
                  <tr className="divide-x divide-[#0a5457] text-[12.5px] font-medium">
                    <th className="py-2.5 px-3.5">Date</th>
                    <th className="py-2.5 px-3">Employee</th>
                    <th className="py-2.5 px-3">Customer / Org</th>
                    <th className="py-2.5 px-3">Location</th>
                    <th className="py-2.5 px-3">Purpose</th>
                    <th className="py-2.5 px-3">Outcome</th>
                    <th className="py-2.5 px-3.5">Follow-up</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13px]">
                  {fieldPagination.paginatedItems.length === 0 ? (
                    <tr>
                      <td colSpan={7}>
                        <EmptyState title="No field reports in selected date range" />
                      </td>
                    </tr>
                  ) : (
                    fieldPagination.paginatedItems.map((f) => (
                      <tr key={f.id}>
                        <td className="py-2 px-3.5 tabular-nums whitespace-nowrap text-slate-600">
                          {formatDateShort(f.date)}
                        </td>
                        <td className="py-2 px-3 font-medium whitespace-nowrap">{f.employeeName}</td>
                        <td className="py-2 px-3 font-medium">{f.customerOrOrg}</td>
                        <td className="py-2 px-3">{f.location}</td>
                        <td className="py-2 px-3 text-slate-700">{f.purpose}</td>
                        <td className="py-2 px-3 text-slate-700">{f.outcome}</td>
                        <td className="py-2 px-3.5 tabular-nums text-slate-600 whitespace-nowrap">
                          {f.nextFollowUp ? formatDateShort(f.nextFollowUp) : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={fieldPagination.page}
              totalPages={fieldPagination.totalPages}
              totalItems={fieldPagination.totalItems}
              offset={fieldPagination.offset}
              onPageChange={fieldPagination.setPage}
            />
          </div>
        </div>
      )}

      {/* REPORT 6: BRANCH-WISE REPORT */}
      {activeReport === 'branchwise' && (
        <div className="space-y-3 print-container">
          <div className="bg-white border border-slate-200 rounded-[6px] px-4 py-2.5 flex flex-wrap gap-x-6 gap-y-1 text-[13px]">
            <span className="text-slate-600">
              Branches:{' '}
              <strong className="text-[#0F172A] tabular-nums">{branchSummaryRows.length}</strong>
            </span>
            <span className="text-slate-600">
              Combined Sales:{' '}
              <strong className="text-[#15803D] tabular-nums">
                {formatNPR(branchSummaryRows.reduce((a, r) => a + r.sales, 0))}
              </strong>
            </span>
          </div>

          <div className="bg-white border border-slate-200 rounded-[6px] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#0e6b6e] text-white">
                  <tr className="divide-x divide-[#0a5457] text-[12.5px] font-medium">
                    <th className="py-2.5 px-3.5">Branch</th>
                    <th className="py-2.5 px-3 text-right">Customers</th>
                    <th className="py-2.5 px-3 text-right">Visits</th>
                    <th className="py-2.5 px-3 text-right">Inquiries</th>
                    <th className="py-2.5 px-3 text-right">Sales</th>
                    <th className="py-2.5 px-3 text-right">SMS Sent</th>
                    <th className="py-2.5 px-3 text-right">SMS Failed</th>
                    <th className="py-2.5 px-3.5 text-right">Staff Reports</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13px]">
                  {branchPagination.paginatedItems.map((row) => (
                    <tr key={row.branch.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3.5 font-medium text-[#0F172A]">
                        {row.branch.name}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{row.customers}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{row.visits}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{row.inquiries}</td>
                      <td className="py-2.5 px-3 text-right font-medium text-[#15803D] tabular-nums whitespace-nowrap">
                        {formatNPR(row.sales)}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{row.smsSent}</td>
                      <td
                        className={`py-2.5 px-3 text-right tabular-nums ${
                          row.smsFailed > 0 ? 'text-[#B91C1C] font-medium' : 'text-slate-600'
                        }`}
                      >
                        {row.smsFailed}
                      </td>
                      <td className="py-2.5 px-3.5 text-right tabular-nums text-slate-700">
                        {row.dailyCount + row.fieldCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={branchPagination.page}
              totalPages={branchPagination.totalPages}
              totalItems={branchPagination.totalItems}
              offset={branchPagination.offset}
              onPageChange={branchPagination.setPage}
            />
          </div>
        </div>
      )}
    </div>
  );
};
