import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Download, Printer, Eye, Pencil, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/ui/PageHeader';
import { Button } from '../components/ui/Button';
import { Drawer } from '../components/ui/Drawer';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { StatusBadge } from '../components/ui/StatusBadge';
import { EmptyState } from '../components/ui/EmptyState';
import { DateRangeFilter } from '../components/ui/DateRangeFilter';
import { PaginationBar, usePagination } from '../components/ui/Pagination';
import { CustomerSearchSelect } from '../components/ui/CustomerSearchSelect';
import { PrintHeader } from '../components/ui/PrintHeader';
import {
  Field,
  SearchInput,
  inputBaseClass,
  textareaBaseClass,
} from '../components/ui/FormControls';
import { SaleRecord } from '../types';
import {
  exportToCsv,
  formatDateShort,
  formatNPR,
  isWithinDateRange,
  toDateKey,
  validateNepalMobile,
} from '../utils/formatters';

export const SalesPage: React.FC = () => {
  const {
    state,
    effectiveBranchId,
    currentUser,
    currentPermissions,
    getBranchName,
    addCustomer,
    addSale,
    updateSale,
    deleteSale,
  } = useApp();

  const todayKey = toDateKey();
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState(todayKey);
  const [toDate, setToDate] = useState(todayKey);
  const [branchFilter, setBranchFilter] = useState(effectiveBranchId);

  useEffect(() => {
    setBranchFilter(effectiveBranchId);
  }, [effectiveBranchId]);

  const defaultBranch =
    effectiveBranchId !== 'all'
      ? effectiveBranchId
      : currentUser.branchId !== 'all'
        ? currentUser.branchId
        : state.branches[0]?.id ?? 'br-ktm';

  const [saleDrawerOpen, setSaleDrawerOpen] = useState(false);
  const [editingSale, setEditingSale] = useState<SaleRecord | null>(null);
  const [viewingSale, setViewingSale] = useState<SaleRecord | null>(null);
  const [deletingSale, setDeletingSale] = useState<SaleRecord | null>(null);

  const [sDate, setSDate] = useState(todayKey);
  const [sCustomerId, setSCustomerId] = useState('');
  const [sCustomerName, setSCustomerName] = useState('');
  const [sMobile, setSMobile] = useState('');
  const [sRef, setSRef] = useState('');
  const [sAmount, setSAmount] = useState('');
  const [sBranch, setSBranch] = useState(defaultBranch);
  const [sRemarks, setSRemarks] = useState('');
  const [sError, setSError] = useState('');

  const scopedCustomersForPicker = useMemo(
    () =>
      state.customers.filter(
        (c) => effectiveBranchId === 'all' || c.branchId === effectiveBranchId
      ),
    [state.customers, effectiveBranchId]
  );

  const filteredSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.sales
      .filter((s) => {
        if (effectiveBranchId !== 'all' && s.branchId !== effectiveBranchId) return false;
        if (branchFilter !== 'all' && s.branchId !== branchFilter) return false;
        if ((fromDate || toDate) && !isWithinDateRange(s.date, fromDate, toDate)) return false;
        if (
          q &&
          !s.customerName.toLowerCase().includes(q) &&
          !s.referenceNumber.toLowerCase().includes(q) &&
          !s.mobile.includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [state.sales, effectiveBranchId, branchFilter, fromDate, toDate, search]);

  const salesPagination = usePagination(filteredSales, 15);
  const totalSalesAmount = filteredSales.reduce((acc, s) => acc + s.amount, 0);

  const openAddSale = () => {
    setEditingSale(null);
    setSDate(todayKey);
    setSCustomerId('');
    setSCustomerName('');
    setSMobile('');
    setSRef(
      `SL-${new Date().getFullYear()}-${String(state.sales.length + 416).padStart(4, '0')}`
    );
    setSAmount('');
    setSBranch(defaultBranch);
    setSRemarks('');
    setSError('');
    setSaleDrawerOpen(true);
  };

  const openEditSale = (sale: SaleRecord) => {
    setEditingSale(sale);
    setSDate(sale.date);
    setSCustomerId(sale.customerId ?? '');
    setSCustomerName(sale.customerName);
    setSMobile(sale.mobile);
    setSRef(sale.referenceNumber);
    setSAmount(String(sale.amount));
    setSBranch(sale.branchId);
    setSRemarks(sale.remarks ?? '');
    setSError('');
    setSaleDrawerOpen(true);
  };

  const handleSaveSale = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(sAmount);
    const selectedCustomer = state.customers.find((c) => c.id === sCustomerId);
    const resolvedName = selectedCustomer?.name ?? sCustomerName.trim();

    if (!sDate || !resolvedName || !sRef.trim() || !numericAmount || numericAmount <= 0) {
      setSError('Date, customer, reference number, and valid amount are required.');
      return;
    }

    const phoneCheck = validateNepalMobile(sMobile, { required: true });
    if (!phoneCheck.valid) {
      setSError(phoneCheck.error ?? 'Enter a valid 10-digit Nepal mobile number.');
      return;
    }

    if (editingSale) {
      updateSale(editingSale.id, {
        date: sDate,
        customerId: selectedCustomer?.id,
        customerName: resolvedName,
        mobile: phoneCheck.normalized,
        referenceNumber: sRef.trim(),
        amount: numericAmount,
        branchId: sBranch,
        remarks: sRemarks.trim(),
      });
    } else {
      addSale({
        date: sDate,
        customerId: selectedCustomer?.id,
        customerName: resolvedName,
        mobile: phoneCheck.normalized,
        referenceNumber: sRef.trim(),
        amount: numericAmount,
        branchId: sBranch,
        remarks: sRemarks.trim(),
        recordedBy: currentUser.name,
      });
    }
    setSaleDrawerOpen(false);
  };

  const handleExportCsv = () => {
    exportToCsv(
      `sales-records-${fromDate}_to_${toDate}.csv`,
      [
        'Date',
        'Reference Number',
        'Customer',
        'Mobile',
        'Amount (NPR)',
        'Branch',
        'Recorded By',
        'Remarks',
      ],
      filteredSales.map((s) => [
        s.date,
        s.referenceNumber,
        s.customerName,
        s.mobile,
        s.amount,
        getBranchName(s.branchId),
        s.recordedBy,
        s.remarks ?? '',
      ])
    );
  };

  const salesRuleEnabled = state.automations.find((a) => a.key === 'sales_sms')?.enabled;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Sales"
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              icon={<Download className="w-3.5 h-3.5" />}
              onClick={handleExportCsv}
            >
              Export Excel
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={<Printer className="w-3.5 h-3.5" />}
              onClick={() => window.print()}
            >
              Print / PDF
            </Button>
            <Button variant="primary" size="sm" icon={<Plus className="w-4 h-4" />} onClick={openAddSale}>
              Add Sale
            </Button>
          </>
        }
      />

      <PrintHeader
        title="Sales Records"
        subtitle={`${formatDateShort(fromDate)} to ${formatDateShort(toDate)} · ${getBranchName(branchFilter)}`}
      />

      {/* Summary Totals Strip */}
      <div className="bg-white border border-slate-200 rounded-[6px] px-4 py-2.5 flex flex-wrap items-center gap-x-6 gap-y-1 text-[13px]">
        <span className="text-slate-600">
          Total Sales:{' '}
          <strong className="text-[#0F172A] tabular-nums">{formatNPR(totalSalesAmount)}</strong>
        </span>
        <span className="text-slate-600">
          Records:{' '}
          <strong className="text-[#0F172A] tabular-nums">{filteredSales.length}</strong>
        </span>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-[6px] p-3 flex flex-wrap items-center gap-2 no-print">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search customer, ref, mobile"
          className="w-full sm:w-[230px]"
        />
        <DateRangeFilter
          startDate={fromDate}
          endDate={toDate}
          onStartDateChange={setFromDate}
          onEndDateChange={setToDate}
        />
        {currentPermissions.viewAllBranches && (
          <select
            aria-label="Filter sales by branch"
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="h-8 px-2.5 text-[12.5px] bg-white border border-slate-300 rounded-[6px] text-[#0F172A]"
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

      {/* SALES TABLE */}
      <div className="bg-white border border-slate-200 rounded-[6px] overflow-hidden print-container">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[12px] font-medium text-slate-600">
                <th className="py-2.5 px-3.5">Date</th>
                <th className="py-2.5 px-3">Reference Number</th>
                <th className="py-2.5 px-3">Customer</th>
                <th className="py-2.5 px-3">Mobile Number</th>
                <th className="py-2.5 px-3 text-right">Amount</th>
                <th className="py-2.5 px-3">Branch</th>
                <th className="py-2.5 px-3">Recorded By</th>
                <th className="py-2.5 px-3.5 text-right no-print">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[13px]">
              {salesPagination.paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <EmptyState
                      title="No sales records match your filters"
                      action={
                        <Button size="sm" variant="primary" onClick={openAddSale}>
                          Add Sale
                        </Button>
                      }
                    />
                  </td>
                </tr>
              ) : (
                salesPagination.paginatedItems.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3.5 text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDateShort(s.date)}
                    </td>
                    <td className="py-2.5 px-3 font-mono-num text-[#0F172A] whitespace-nowrap">
                      {s.referenceNumber}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-[#0F172A]">{s.customerName}</td>
                    <td className="py-2.5 px-3 font-mono-num text-slate-700 whitespace-nowrap">
                      {s.mobile || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">
                      {formatNPR(s.amount)}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                      {getBranchName(s.branchId)}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                      {s.recordedBy}
                    </td>
                    <td className="py-2.5 px-3.5 text-right whitespace-nowrap no-print">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label="View sale"
                          icon={<Eye className="w-3.5 h-3.5" />}
                          onClick={() => setViewingSale(s)}
                        />
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label="Edit sale"
                          icon={<Pencil className="w-3.5 h-3.5" />}
                          onClick={() => openEditSale(s)}
                        />
                        {currentPermissions.deleteRecords && (
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label="Delete sale"
                            icon={<Trash2 className="w-3.5 h-3.5 text-[#B91C1C]" />}
                            onClick={() => setDeletingSale(s)}
                          />
                        )}
                      </div>
                    </td>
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
          pageSize={salesPagination.pageSize}
          offset={salesPagination.offset}
          onPageChange={salesPagination.setPage}
        />
      </div>

      {/* Sale Entry Drawer */}
      <Drawer
        open={saleDrawerOpen}
        onClose={() => setSaleDrawerOpen(false)}
        title={editingSale ? 'Edit Sale Record' : 'Add Sale'}
        subtitle={
          !editingSale
            ? salesRuleEnabled
              ? 'Sales confirmation SMS will trigger automatically (Demo).'
              : 'Sales SMS automation is disabled.'
            : undefined
        }
        footer={
          <>
            <Button size="sm" variant="secondary" onClick={() => setSaleDrawerOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" onClick={handleSaveSale}>
              {editingSale ? 'Save Changes' : 'Save Sale'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSaveSale} className="space-y-3.5">
          {sError && <p className="text-[12.5px] text-[#B91C1C]">{sError}</p>}

          <div className="grid grid-cols-2 gap-3">
            <Field label="Date" required>
              <input
                type="date"
                value={sDate}
                onChange={(e) => setSDate(e.target.value)}
                className={inputBaseClass}
              />
            </Field>
            <Field label="Reference Number" required>
              <input
                type="text"
                value={sRef}
                onChange={(e) => setSRef(e.target.value)}
                className={`${inputBaseClass} font-mono-num`}
              />
            </Field>
          </div>

          <Field label="Customer" required>
            <CustomerSearchSelect
              customers={scopedCustomersForPicker}
              selectedCustomerId={sCustomerId}
              branchId={sBranch}
              getBranchName={getBranchName}
              onSelect={(cust) => {
                setSCustomerId(cust?.id ?? '');
                setSCustomerName(cust?.name ?? '');
                if (cust) {
                  setSMobile(cust.mobile);
                  if (currentPermissions.viewAllBranches) {
                    setSBranch(cust.branchId);
                  }
                } else {
                  setSMobile('');
                }
              }}
              onQuickCreateCustomer={(data) =>
                addCustomer({
                  name: data.name,
                  mobile: data.mobile,
                  address: data.address,
                  branchId: data.branchId,
                })
              }
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Mobile Number (10 digits)" required>
              <input
                type="tel"
                maxLength={10}
                value={sMobile}
                onChange={(e) => setSMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="98XXXXXXXX"
                className={`${inputBaseClass} font-mono-num`}
              />
            </Field>
            <Field label="Amount (NPR)" required>
              <input
                type="number"
                min="1"
                step="any"
                value={sAmount}
                onChange={(e) => setSAmount(e.target.value)}
                placeholder="0"
                className={`${inputBaseClass} tabular-nums`}
              />
            </Field>
          </div>

          <Field label="Branch" required>
            <select
              value={sBranch}
              disabled={!currentPermissions.viewAllBranches}
              onChange={(e) => setSBranch(e.target.value)}
              className={inputBaseClass}
            >
              {state.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Remarks (optional)">
            <textarea
              rows={2}
              value={sRemarks}
              onChange={(e) => setSRemarks(e.target.value)}
              className={textareaBaseClass}
            />
          </Field>
        </form>
      </Drawer>

      {/* View Sale Modal */}
      <Modal
        open={Boolean(viewingSale)}
        onClose={() => setViewingSale(null)}
        title="Sale Record Details"
        footer={
          <Button size="sm" variant="secondary" onClick={() => setViewingSale(null)}>
            Close
          </Button>
        }
      >
        {viewingSale && (
          <div className="grid grid-cols-2 gap-3 text-[13px]">
            <div>
              <div className="text-[11.5px] text-slate-500">Reference Number</div>
              <div className="font-mono-num font-medium">{viewingSale.referenceNumber}</div>
            </div>
            <div>
              <div className="text-[11.5px] text-slate-500">Date</div>
              <div className="tabular-nums">{formatDateShort(viewingSale.date)}</div>
            </div>
            <div>
              <div className="text-[11.5px] text-slate-500">Customer</div>
              <div className="font-medium">{viewingSale.customerName}</div>
            </div>
            <div>
              <div className="text-[11.5px] text-slate-500">Mobile Number</div>
              <div className="font-mono-num">{viewingSale.mobile || '—'}</div>
            </div>
            <div>
              <div className="text-[11.5px] text-slate-500">Amount</div>
              <div className="font-semibold tabular-nums">{formatNPR(viewingSale.amount)}</div>
            </div>
            <div>
              <div className="text-[11.5px] text-slate-500">Branch</div>
              <div>{getBranchName(viewingSale.branchId)}</div>
            </div>
            <div>
              <div className="text-[11.5px] text-slate-500">Recorded By</div>
              <div>{viewingSale.recordedBy}</div>
            </div>
            <div>
              <div className="text-[11.5px] text-slate-500">Sales SMS</div>
              <div className="mt-0.5">
                <StatusBadge status={viewingSale.smsStatus ?? 'Skipped'} />
              </div>
            </div>
            <div className="col-span-2">
              <div className="text-[11.5px] text-slate-500">Remarks</div>
              <div>{viewingSale.remarks || '—'}</div>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Confirm Dialog */}
      <ConfirmDialog
        open={Boolean(deletingSale)}
        title="Delete Sale Record"
        message={
          deletingSale
            ? `Delete sale ${deletingSale.referenceNumber} (${formatNPR(deletingSale.amount)})?`
            : ''
        }
        confirmLabel="Delete"
        onConfirm={() => {
          if (deletingSale) deleteSale(deletingSale.id);
          setDeletingSale(null);
        }}
        onCancel={() => setDeletingSale(null)}
      />
    </div>
  );
};
