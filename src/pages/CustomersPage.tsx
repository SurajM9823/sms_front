import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Eye,
  Pencil,
  Trash2,
  ArrowLeft,
  Footprints,
  MapPin,
  Phone,
  Building2,
  Download,
  Printer,
  MessageSquareWarning,
  CheckCircle2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/ui/PageHeader';
import { Tabs } from '../components/ui/Tabs';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { Drawer } from '../components/ui/Drawer';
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
import { Customer, VisitEntryType } from '../types';
import {
  exportToCsv,
  formatDateShort,
  formatDateTimeShort,
  formatNPR,
  isWithinDateRange,
  toDateKey,
  validateNepalMobile,
} from '../utils/formatters';

function getCurrentLocalDateTimeInput(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}

export const CustomersPage: React.FC = () => {
  const {
    state,
    activeSubTab,
    selectedCustomerId,
    setSelectedCustomerId,
    effectiveBranchId,
    currentUser,
    currentPermissions,
    getBranchName,
    addCustomer,
    updateCustomer,
    deleteCustomer,
    addVisit,
    updateInquiryStatus,
    deleteVisit,
  } = useApp();

  const todayKey = toDateKey();
  const [tab, setTab] = useState<'list' | 'visits'>('list');
  const [profileTab, setProfileTab] = useState<'overview' | 'visits' | 'sales' | 'sms'>('overview');

  useEffect(() => {
    if (activeSubTab === 'visits') setTab('visits');
    else if (activeSubTab === 'list') setTab('list');
  }, [activeSubTab]);

  // Filters (Start & End date defaulting to today)
  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState(effectiveBranchId);
  const [visitSearch, setVisitSearch] = useState('');
  const [visitFrom, setVisitFrom] = useState(todayKey);
  const [visitTo, setVisitTo] = useState(todayKey);
  const [visitBranchFilter, setVisitBranchFilter] = useState(effectiveBranchId);
  const [visitTypeFilter, setVisitTypeFilter] = useState<'all' | VisitEntryType>('all');

  useEffect(() => {
    setBranchFilter(effectiveBranchId);
    setVisitBranchFilter(effectiveBranchId);
  }, [effectiveBranchId]);

  const defaultBranchForEntry =
    effectiveBranchId !== 'all'
      ? effectiveBranchId
      : currentUser.branchId !== 'all'
        ? currentUser.branchId
        : state.branches[0]?.id ?? 'br-ktm';

  // Customer Modal state
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [cName, setCName] = useState('');
  const [cMobile, setCMobile] = useState('');
  const [cAddress, setCAddress] = useState('');
  const [cBranch, setCBranch] = useState(defaultBranchForEntry);
  const [cRemarks, setCRemarks] = useState('');
  const [cError, setCError] = useState('');

  // Delete confirmation state
  const [deletingCustomer, setDeletingCustomer] = useState<Customer | null>(null);
  const [deletingVisitId, setDeletingVisitId] = useState<string | null>(null);

  // Unified Visit / Inquiry Drawer state
  const [visitDrawerOpen, setVisitDrawerOpen] = useState(false);
  const [vEntryType, setVEntryType] = useState<VisitEntryType>('Visit');
  const [vCustomerId, setVCustomerId] = useState('');
  const [vDateTime, setVDateTime] = useState(getCurrentLocalDateTimeInput);
  const [vBranch, setVBranch] = useState(defaultBranchForEntry);
  const [vPurpose, setVPurpose] = useState('');
  const [vRemarks, setVRemarks] = useState('');
  const [vFollowUpDate, setVFollowUpDate] = useState('');
  const [vRecordedBy, setVRecordedBy] = useState(currentUser.name);
  const [vSimulateFail, setVSimulateFail] = useState(false);
  const [vError, setVError] = useState('');

  const scopedCustomersForPicker = useMemo(
    () =>
      state.customers.filter(
        (c) => effectiveBranchId === 'all' || c.branchId === effectiveBranchId
      ),
    [state.customers, effectiveBranchId]
  );

  const openAddCustomer = () => {
    setEditingCustomer(null);
    setCName('');
    setCMobile('');
    setCAddress('');
    setCBranch(defaultBranchForEntry);
    setCRemarks('');
    setCError('');
    setCustomerModalOpen(true);
  };

  const openEditCustomer = (c: Customer) => {
    setEditingCustomer(c);
    setCName(c.name);
    setCMobile(c.mobile);
    setCAddress(c.address);
    setCBranch(c.branchId);
    setCRemarks(c.remarks ?? '');
    setCError('');
    setCustomerModalOpen(true);
  };

  const handleSaveCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim()) {
      setCError('Customer name is required.');
      return;
    }
    const phoneCheck = validateNepalMobile(cMobile, { required: true });
    if (!phoneCheck.valid) {
      setCError(phoneCheck.error ?? 'Invalid 10-digit Nepal mobile number.');
      return;
    }
    if (editingCustomer) {
      updateCustomer(editingCustomer.id, {
        name: cName.trim(),
        mobile: phoneCheck.normalized,
        address: cAddress.trim(),
        branchId: cBranch,
        remarks: cRemarks.trim(),
      });
    } else {
      addCustomer({
        name: cName.trim(),
        mobile: phoneCheck.normalized,
        address: cAddress.trim(),
        branchId: cBranch,
        remarks: cRemarks.trim(),
      });
    }
    setCustomerModalOpen(false);
  };

  const openAddEntry = (entryType: VisitEntryType = 'Visit', preselectedCustomerId?: string) => {
    const cust = preselectedCustomerId
      ? state.customers.find((c) => c.id === preselectedCustomerId)
      : undefined;
    setVEntryType(entryType);
    setVCustomerId(cust?.id ?? '');
    setVDateTime(getCurrentLocalDateTimeInput());
    setVBranch(cust?.branchId ?? defaultBranchForEntry);
    setVPurpose('');
    setVRemarks('');
    setVFollowUpDate(entryType === 'Inquiry' ? todayKey : '');
    setVRecordedBy(currentUser.name);
    setVSimulateFail(false);
    setVError('');
    setVisitDrawerOpen(true);
  };

  const handleSaveVisit = (e: React.FormEvent) => {
    e.preventDefault();
    const customer = state.customers.find((c) => c.id === vCustomerId);
    if (!customer) {
      setVError('Please select or quick-add a customer.');
      return;
    }
    if (vEntryType === 'Inquiry' && !vPurpose.trim() && !vRemarks.trim()) {
      setVError('Please enter inquiry purpose or remarks.');
      return;
    }
    const isoDate = vDateTime ? new Date(vDateTime).toISOString() : new Date().toISOString();
    addVisit(
      {
        entryType: vEntryType,
        customerId: customer.id,
        customerName: customer.name,
        customerMobile: customer.mobile,
        visitDateTime: isoDate,
        branchId: vBranch,
        purpose: vPurpose.trim() || undefined,
        remarks: vRemarks.trim() || undefined,
        inquiryStatus: vEntryType === 'Inquiry' ? 'Open' : undefined,
        followUpDate: vEntryType === 'Inquiry' && vFollowUpDate ? vFollowUpDate : undefined,
        recordedBy: vRecordedBy.trim() || currentUser.name,
      },
      vSimulateFail
    );
    setVisitDrawerOpen(false);
  };

  // Precompute visit stats per customer
  const visitStatsByCustomer = useMemo(() => {
    const map: Record<string, { count: number; lastVisit?: string }> = {};
    for (const v of state.visits) {
      const existing = map[v.customerId];
      if (!existing) {
        map[v.customerId] = { count: 1, lastVisit: v.visitDateTime };
      } else {
        existing.count += 1;
        if (!existing.lastVisit || v.visitDateTime > existing.lastVisit) {
          existing.lastVisit = v.visitDateTime;
        }
      }
    }
    return map;
  }, [state.visits]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.customers.filter((c) => {
      if (effectiveBranchId !== 'all' && c.branchId !== effectiveBranchId) return false;
      if (branchFilter !== 'all' && c.branchId !== branchFilter) return false;
      if (
        q &&
        !c.name.toLowerCase().includes(q) &&
        !c.mobile.includes(q) &&
        !c.address.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [state.customers, effectiveBranchId, branchFilter, search]);

  const filteredVisits = useMemo(() => {
    const q = visitSearch.trim().toLowerCase();
    return state.visits
      .filter((v) => {
        if (effectiveBranchId !== 'all' && v.branchId !== effectiveBranchId) return false;
        if (visitBranchFilter !== 'all' && v.branchId !== visitBranchFilter) return false;
        if (visitTypeFilter !== 'all' && v.entryType !== visitTypeFilter) return false;
        if ((visitFrom || visitTo) && !isWithinDateRange(v.visitDateTime, visitFrom, visitTo)) {
          return false;
        }
        if (
          q &&
          !v.customerName.toLowerCase().includes(q) &&
          !v.customerMobile.includes(q) &&
          !(v.purpose ?? '').toLowerCase().includes(q) &&
          !(v.remarks ?? '').toLowerCase().includes(q) &&
          !v.recordedBy.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.visitDateTime.localeCompare(a.visitDateTime));
  }, [
    state.visits,
    effectiveBranchId,
    visitBranchFilter,
    visitTypeFilter,
    visitFrom,
    visitTo,
    visitSearch,
  ]);

  const customerPagination = usePagination(filteredCustomers, 15);
  const visitPagination = usePagination(filteredVisits, 15);

  const visitRuleEnabled = state.automations.find((a) => a.key === 'visit_thankyou')?.enabled;
  const inquiryRuleEnabled = state.automations.find((a) => a.key === 'inquiry_ack')?.enabled;

  const handleExportCustomersCsv = () => {
    exportToCsv(
      `customers-${todayKey}.csv`,
      ['Customer Name', 'Mobile', 'Address', 'Branch', 'Total Visits', 'Remarks'],
      filteredCustomers.map((c) => [
        c.name,
        c.mobile,
        c.address,
        getBranchName(c.branchId),
        visitStatsByCustomer[c.id]?.count ?? 0,
        c.remarks ?? '',
      ])
    );
  };

  const handleExportVisitsCsv = () => {
    exportToCsv(
      `customer-visits-inquiries-${visitFrom}_to_${visitTo}.csv`,
      [
        'Date & Time',
        'Type',
        'Customer',
        'Mobile',
        'Branch',
        'Purpose',
        'Remarks',
        'Inquiry Status',
        'Follow-up Date',
        'Recorded By',
        'SMS Status',
      ],
      filteredVisits.map((v) => [
        formatDateTimeShort(v.visitDateTime),
        v.entryType,
        v.customerName,
        v.customerMobile,
        getBranchName(v.branchId),
        v.purpose ?? '',
        v.remarks ?? '',
        v.entryType === 'Inquiry' ? v.inquiryStatus ?? 'Open' : '',
        v.followUpDate ?? '',
        v.recordedBy,
        v.smsStatus ?? 'Skipped',
      ])
    );
  };

  // --- Shared Modals / Drawers JSX ---
  const renderCustomerModal = () => (
    <Modal
      open={customerModalOpen}
      onClose={() => setCustomerModalOpen(false)}
      title={editingCustomer ? 'Edit Customer' : 'Add Customer'}
      footer={
        <>
          <Button size="sm" variant="secondary" onClick={() => setCustomerModalOpen(false)}>
            Cancel
          </Button>
          <Button size="sm" variant="primary" onClick={handleSaveCustomer}>
            {editingCustomer ? 'Save Changes' : 'Add Customer'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSaveCustomer} className="space-y-3">
        {cError && <p className="text-[12.5px] text-[#B91C1C]">{cError}</p>}
        <Field label="Customer Name" required>
          <input
            type="text"
            value={cName}
            onChange={(e) => setCName(e.target.value)}
            className={inputBaseClass}
          />
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Mobile Number (10 digits)" required>
            <input
              type="tel"
              maxLength={10}
              value={cMobile}
              onChange={(e) => setCMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder="98XXXXXXXX"
              className={`${inputBaseClass} font-mono-num`}
            />
          </Field>
          <Field label="Branch" required>
            <select
              value={cBranch}
              disabled={!currentPermissions.viewAllBranches}
              onChange={(e) => setCBranch(e.target.value)}
              className={inputBaseClass}
            >
              {state.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Address">
          <input
            type="text"
            value={cAddress}
            onChange={(e) => setCAddress(e.target.value)}
            placeholder="e.g., New Road, Kathmandu"
            className={inputBaseClass}
          />
        </Field>
        <Field label="Remarks (optional)">
          <textarea
            rows={2}
            value={cRemarks}
            onChange={(e) => setCRemarks(e.target.value)}
            className={textareaBaseClass}
          />
        </Field>
      </form>
    </Modal>
  );

  const renderVisitInquiryDrawer = () => (
    <Drawer
      open={visitDrawerOpen}
      onClose={() => setVisitDrawerOpen(false)}
      title={vEntryType === 'Inquiry' ? 'Record Customer Inquiry' : 'Record Customer Visit'}
      subtitle={
        vEntryType === 'Inquiry'
          ? inquiryRuleEnabled
            ? 'Creates an active Inquiry Alert and triggers Inquiry SMS (Demo).'
            : 'Creates an active Inquiry Alert on Dashboard & Notifications.'
          : visitRuleEnabled
            ? 'Thank-you SMS will trigger automatically on save (Demo).'
            : 'Thank-you SMS automation is disabled.'
      }
      footer={
        <>
          <Button size="sm" variant="secondary" onClick={() => setVisitDrawerOpen(false)}>
            Cancel
          </Button>
          <Button size="sm" variant="primary" onClick={handleSaveVisit}>
            {vEntryType === 'Inquiry' ? 'Save Inquiry & Alert' : 'Save Visit'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSaveVisit} className="space-y-3.5">
        {vError && <p className="text-[12.5px] text-[#B91C1C]">{vError}</p>}

        {/* Entry Type Toggle: Visit vs Inquiry */}
        <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 rounded-[6px]">
          <button
            type="button"
            onClick={() => setVEntryType('Visit')}
            className={`h-8 text-[12.5px] font-medium rounded-[4px] transition-colors ${
              vEntryType === 'Visit'
                ? 'bg-white text-[#0F172A] shadow-xs'
                : 'text-slate-600 hover:text-[#0F172A]'
            }`}
          >
            Customer Visit
          </button>
          <button
            type="button"
            onClick={() => {
              setVEntryType('Inquiry');
              if (!vFollowUpDate) setVFollowUpDate(todayKey);
            }}
            className={`h-8 text-[12.5px] font-medium rounded-[4px] transition-colors ${
              vEntryType === 'Inquiry'
                ? 'bg-white text-[#1E3A8A] shadow-xs'
                : 'text-slate-600 hover:text-[#0F172A]'
            }`}
          >
            Inquiry (Send Alert)
          </button>
        </div>

        <Field label="Customer" required>
          <CustomerSearchSelect
            customers={scopedCustomersForPicker}
            selectedCustomerId={vCustomerId}
            branchId={vBranch}
            getBranchName={getBranchName}
            onSelect={(cust) => {
              setVCustomerId(cust?.id ?? '');
              if (cust && currentPermissions.viewAllBranches) {
                setVBranch(cust.branchId);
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Date and Time" required>
            <input
              type="datetime-local"
              value={vDateTime}
              onChange={(e) => setVDateTime(e.target.value)}
              className={inputBaseClass}
            />
          </Field>
          <Field label="Branch" required>
            <select
              value={vBranch}
              disabled={!currentPermissions.viewAllBranches}
              onChange={(e) => setVBranch(e.target.value)}
              className={inputBaseClass}
            >
              {state.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field
          label={vEntryType === 'Inquiry' ? 'Inquiry Subject / Purpose' : 'Visit Purpose'}
          required={vEntryType === 'Inquiry'}
        >
          <input
            type="text"
            value={vPurpose}
            onChange={(e) => setVPurpose(e.target.value)}
            placeholder={
              vEntryType === 'Inquiry'
                ? 'e.g., Bulk quotation, dealership, warranty'
                : 'e.g., Order pickup, sample check, payment'
            }
            className={inputBaseClass}
          />
        </Field>

        <Field label="Remarks / Purpose Details">
          <textarea
            rows={3}
            value={vRemarks}
            onChange={(e) => setVRemarks(e.target.value)}
            placeholder="Write purpose details, customer request, or follow-up notes"
            className={textareaBaseClass}
          />
        </Field>

        {vEntryType === 'Inquiry' && (
          <Field label="Follow-up Date">
            <input
              type="date"
              value={vFollowUpDate}
              onChange={(e) => setVFollowUpDate(e.target.value)}
              className={inputBaseClass}
            />
          </Field>
        )}

        <Field label="Recorded By">
          <input
            type="text"
            value={vRecordedBy}
            onChange={(e) => setVRecordedBy(e.target.value)}
            className={inputBaseClass}
          />
        </Field>

        {((vEntryType === 'Visit' && visitRuleEnabled) ||
          (vEntryType === 'Inquiry' && inquiryRuleEnabled)) && (
          <label className="flex items-center gap-2 pt-1 text-[12px] text-slate-600">
            <input
              type="checkbox"
              checked={vSimulateFail}
              onChange={(e) => setVSimulateFail(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Simulate SMS failure (record stays saved)</span>
          </label>
        )}
      </form>
    </Drawer>
  );

  // --- CUSTOMER PROFILE VIEW ---
  const activeCustomer = selectedCustomerId
    ? state.customers.find((c) => c.id === selectedCustomerId)
    : undefined;

  if (activeCustomer) {
    const custVisits = state.visits
      .filter((v) => v.customerId === activeCustomer.id)
      .sort((a, b) => b.visitDateTime.localeCompare(a.visitDateTime));
    const custSales = state.sales
      .filter(
        (s) => s.customerId === activeCustomer.id || s.mobile === activeCustomer.mobile
      )
      .sort((a, b) => b.date.localeCompare(a.date));
    const custSms = state.smsLogs
      .filter(
        (l) => l.recipientId === activeCustomer.id || l.mobile === activeCustomer.mobile
      )
      .sort((a, b) => b.sentAt.localeCompare(a.sentAt));
    const totalSalesValue = custSales.reduce((acc, s) => acc + s.amount, 0);

    return (
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Button
              size="sm"
              variant="secondary"
              icon={<ArrowLeft className="w-3.5 h-3.5" />}
              onClick={() => setSelectedCustomerId(null)}
            >
              Back
            </Button>
            <div>
              <h1 className="text-[19px] font-semibold text-[#0F172A] leading-tight">
                {activeCustomer.name}
              </h1>
              <div className="text-[12.5px] text-slate-600 flex flex-wrap items-center gap-x-2">
                <span className="font-mono-num">{activeCustomer.mobile}</span>
                <span>·</span>
                <span>{getBranchName(activeCustomer.branchId)}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={<Pencil className="w-3.5 h-3.5" />}
              onClick={() => openEditCustomer(activeCustomer)}
            >
              Edit
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={<MessageSquareWarning className="w-3.5 h-3.5" />}
              onClick={() => openAddEntry('Inquiry', activeCustomer.id)}
            >
              Record Inquiry
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={<Footprints className="w-3.5 h-3.5" />}
              onClick={() => openAddEntry('Visit', activeCustomer.id)}
            >
              Add Visit
            </Button>
          </div>
        </div>

        <Tabs
          activeTab={profileTab}
          onChange={(id) => setProfileTab(id as typeof profileTab)}
          tabs={[
            { id: 'overview', label: 'Overview' },
            { id: 'visits', label: 'Visits & Inquiries', count: custVisits.length },
            { id: 'sales', label: 'Sales History', count: custSales.length },
            { id: 'sms', label: 'SMS History', count: custSms.length },
          ]}
        />

        {profileTab === 'overview' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white border border-slate-200 rounded-[6px] p-3.5">
                <div className="text-[12px] text-slate-600">Visits &amp; Inquiries</div>
                <div className="text-[18px] font-semibold text-[#0F172A] tabular-nums mt-1">
                  {custVisits.length}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-[6px] p-3.5">
                <div className="text-[12px] text-slate-600">Last Interaction</div>
                <div className="text-[15px] font-semibold text-[#0F172A] tabular-nums mt-1.5">
                  {custVisits[0] ? formatDateShort(custVisits[0].visitDateTime) : 'None yet'}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-[6px] p-3.5">
                <div className="text-[12px] text-slate-600">Total Sales</div>
                <div className="text-[18px] font-semibold text-[#0F172A] tabular-nums mt-1">
                  {formatNPR(totalSalesValue)}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-[6px] p-3.5">
                <div className="text-[12px] text-slate-600">SMS Messages</div>
                <div className="text-[18px] font-semibold text-[#0F172A] tabular-nums mt-1">
                  {custSms.length}
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-[6px] p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px]">
              <div className="flex items-start gap-2.5">
                <Phone className="w-4 h-4 text-slate-400 mt-0.5" />
                <div>
                  <div className="text-[11.5px] text-slate-500">Mobile Number</div>
                  <div className="font-mono-num text-[#0F172A] font-medium">
                    {activeCustomer.mobile}
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Building2 className="w-4 h-4 text-slate-400 mt-0.5" />
                <div>
                  <div className="text-[11.5px] text-slate-500">Branch</div>
                  <div className="text-[#0F172A] font-medium">
                    {getBranchName(activeCustomer.branchId)}
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-slate-400 mt-0.5" />
                <div>
                  <div className="text-[11.5px] text-slate-500">Address</div>
                  <div className="text-[#0F172A]">{activeCustomer.address || '—'}</div>
                </div>
              </div>
              <div>
                <div className="text-[11.5px] text-slate-500">Remarks</div>
                <div className="text-[#0F172A]">{activeCustomer.remarks || '—'}</div>
              </div>
            </div>
          </div>
        )}

        {profileTab === 'visits' && (
          <div className="bg-white border border-slate-200 rounded-[6px] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[12px] font-medium text-slate-600">
                    <th className="py-2.5 px-3.5">Date &amp; Time</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Branch</th>
                    <th className="py-2.5 px-3">Purpose &amp; Remarks</th>
                    <th className="py-2.5 px-3">Recorded By</th>
                    <th className="py-2.5 px-3.5">SMS Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13px]">
                  {custVisits.length === 0 ? (
                    <tr>
                      <td colSpan={6}>
                        <EmptyState title="No visits or inquiries recorded for this customer" />
                      </td>
                    </tr>
                  ) : (
                    custVisits.map((v) => (
                      <tr key={v.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3.5 tabular-nums whitespace-nowrap">
                          {formatDateTimeShort(v.visitDateTime)}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="font-medium text-[#0F172A]">{v.entryType}</span>
                          {v.entryType === 'Inquiry' && (
                            <div className="mt-0.5">
                              <StatusBadge status={v.inquiryStatus ?? 'Open'} />
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3">{getBranchName(v.branchId)}</td>
                        <td className="py-2.5 px-3 text-slate-700">
                          <div className="font-medium text-[#0F172A]">{v.purpose || '—'}</div>
                          {v.remarks && (
                            <div className="text-[12px] text-slate-500">{v.remarks}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">{v.recordedBy}</td>
                        <td className="py-2.5 px-3.5">
                          <StatusBadge status={v.smsStatus ?? 'Skipped'} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {profileTab === 'sales' && (
          <div className="bg-white border border-slate-200 rounded-[6px] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[12px] font-medium text-slate-600">
                    <th className="py-2.5 px-3.5">Date</th>
                    <th className="py-2.5 px-3">Reference No.</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                    <th className="py-2.5 px-3">Branch</th>
                    <th className="py-2.5 px-3.5">Recorded By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13px]">
                  {custSales.length === 0 ? (
                    <tr>
                      <td colSpan={5}>
                        <EmptyState title="No sales recorded for this customer" />
                      </td>
                    </tr>
                  ) : (
                    custSales.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3.5 tabular-nums whitespace-nowrap">
                          {formatDateShort(s.date)}
                        </td>
                        <td className="py-2.5 px-3 font-mono-num">{s.referenceNumber}</td>
                        <td className="py-2.5 px-3 text-right font-medium tabular-nums">
                          {formatNPR(s.amount)}
                        </td>
                        <td className="py-2.5 px-3">{getBranchName(s.branchId)}</td>
                        <td className="py-2.5 px-3.5 text-slate-600">{s.recordedBy}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {profileTab === 'sms' && (
          <div className="bg-white border border-slate-200 rounded-[6px] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[12px] font-medium text-slate-600">
                    <th className="py-2.5 px-3.5">Date &amp; Time</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Message</th>
                    <th className="py-2.5 px-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13px]">
                  {custSms.length === 0 ? (
                    <tr>
                      <td colSpan={4}>
                        <EmptyState title="No SMS history for this customer" />
                      </td>
                    </tr>
                  ) : (
                    custSms.map((l) => (
                      <tr key={l.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3.5 tabular-nums whitespace-nowrap text-slate-600">
                          {formatDateTimeShort(l.sentAt)}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">{l.type}</td>
                        <td className="py-2.5 px-3 text-slate-700 max-w-[380px]">{l.message}</td>
                        <td className="py-2.5 px-3.5 whitespace-nowrap">
                          <StatusBadge status={l.status} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {renderCustomerModal()}
        {renderVisitInquiryDrawer()}
      </div>
    );
  }

  // --- MAIN CUSTOMERS & VISITS/INQUIRIES VIEW ---
  return (
    <div className="space-y-4">
      <PageHeader
        title="Customers"
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              icon={<Download className="w-3.5 h-3.5" />}
              onClick={tab === 'list' ? handleExportCustomersCsv : handleExportVisitsCsv}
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
            <Button
              variant="secondary"
              size="sm"
              icon={<MessageSquareWarning className="w-3.5 h-3.5" />}
              onClick={() => openAddEntry('Inquiry')}
            >
              Record Inquiry
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={<Footprints className="w-3.5 h-3.5" />}
              onClick={() => openAddEntry('Visit')}
            >
              Add Visit
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={<Plus className="w-4 h-4" />}
              onClick={openAddCustomer}
            >
              Add Customer
            </Button>
          </>
        }
      />

      <Tabs
        activeTab={tab}
        onChange={(id) => setTab(id as 'list' | 'visits')}
        tabs={[
          { id: 'list', label: 'Customer List', count: filteredCustomers.length },
          { id: 'visits', label: 'Visits & Inquiries', count: filteredVisits.length },
        ]}
      />

      {/* TAB 1: CUSTOMER LIST */}
      {tab === 'list' && (
        <div className="space-y-3 print-container">
          <PrintHeader
            title="Customer Directory"
            subtitle={`${getBranchName(branchFilter)} · ${filteredCustomers.length} customers`}
          />

          <div className="bg-white border border-slate-200 rounded-[6px] p-3 flex flex-wrap items-center gap-2 no-print">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search name, mobile, address"
              className="w-full sm:w-[250px]"
            />
            {currentPermissions.viewAllBranches && (
              <select
                aria-label="Filter customers by branch"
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

          <div className="bg-white border border-slate-200 rounded-[6px] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[12px] font-medium text-slate-600">
                    <th className="py-2.5 px-3.5">Customer</th>
                    <th className="py-2.5 px-3">Mobile Number</th>
                    <th className="py-2.5 px-3 text-right">Total Visits</th>
                    <th className="py-2.5 px-3">Last Visit</th>
                    <th className="py-2.5 px-3">Branch</th>
                    <th className="py-2.5 px-3.5 text-right no-print">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13px]">
                  {customerPagination.paginatedItems.length === 0 ? (
                    <tr>
                      <td colSpan={6}>
                        <EmptyState
                          title="No customers found"
                          action={
                            <Button size="sm" variant="primary" onClick={openAddCustomer}>
                              Add Customer
                            </Button>
                          }
                        />
                      </td>
                    </tr>
                  ) : (
                    customerPagination.paginatedItems.map((c) => {
                      const stats = visitStatsByCustomer[c.id];
                      return (
                        <tr key={c.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3.5">
                            <button
                              type="button"
                              onClick={() => {
                                setProfileTab('overview');
                                setSelectedCustomerId(c.id);
                              }}
                              className="font-medium text-[#0F172A] hover:text-[#1E3A8A] hover:underline text-left"
                            >
                              {c.name}
                            </button>
                            {c.address && (
                              <div className="text-[11.5px] text-slate-500 truncate max-w-[220px]">
                                {c.address}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono-num text-slate-700 whitespace-nowrap">
                            {c.mobile}
                          </td>
                          <td className="py-2.5 px-3 text-right font-medium text-[#0F172A] tabular-nums">
                            {stats?.count ?? 0}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 tabular-nums whitespace-nowrap">
                            {stats?.lastVisit ? formatDateShort(stats.lastVisit) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                            {getBranchName(c.branchId)}
                          </td>
                          <td className="py-2.5 px-3.5 text-right whitespace-nowrap no-print">
                            <div className="inline-flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                icon={<Eye className="w-3.5 h-3.5" />}
                                onClick={() => {
                                  setProfileTab('overview');
                                  setSelectedCustomerId(c.id);
                                }}
                              >
                                View
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                icon={<Pencil className="w-3.5 h-3.5" />}
                                onClick={() => openEditCustomer(c)}
                              >
                                Edit
                              </Button>
                              {currentPermissions.deleteRecords && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  aria-label={`Delete ${c.name}`}
                                  icon={<Trash2 className="w-3.5 h-3.5 text-[#B91C1C]" />}
                                  onClick={() => setDeletingCustomer(c)}
                                />
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={customerPagination.page}
              totalPages={customerPagination.totalPages}
              totalItems={customerPagination.totalItems}
              pageSize={customerPagination.pageSize}
              offset={customerPagination.offset}
              onPageChange={customerPagination.setPage}
            />
          </div>
        </div>
      )}

      {/* TAB 2: VISITS & INQUIRIES */}
      {tab === 'visits' && (
        <div className="space-y-3 print-container">
          <PrintHeader
            title="Customer Visits & Inquiries"
            subtitle={`${formatDateShort(visitFrom)} to ${formatDateShort(visitTo)} · ${getBranchName(visitBranchFilter)}`}
          />

          <div className="bg-white border border-slate-200 rounded-[6px] p-3 flex flex-wrap items-center gap-2 no-print">
            <SearchInput
              value={visitSearch}
              onChange={setVisitSearch}
              placeholder="Search customer, purpose, remarks"
              className="w-full sm:w-[220px]"
            />
            <DateRangeFilter
              startDate={visitFrom}
              endDate={visitTo}
              onStartDateChange={setVisitFrom}
              onEndDateChange={setVisitTo}
            />
            <select
              aria-label="Filter by entry type"
              value={visitTypeFilter}
              onChange={(e) => setVisitTypeFilter(e.target.value as 'all' | VisitEntryType)}
              className="h-8 px-2.5 text-[12.5px] bg-white border border-slate-300 rounded-[6px] text-[#0F172A]"
            >
              <option value="all">All (Visits &amp; Inquiries)</option>
              <option value="Visit">Visits only</option>
              <option value="Inquiry">Inquiries only</option>
            </select>
            {currentPermissions.viewAllBranches && (
              <select
                aria-label="Filter visits by branch"
                value={visitBranchFilter}
                onChange={(e) => setVisitBranchFilter(e.target.value)}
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

          <div className="bg-white border border-slate-200 rounded-[6px] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[12px] font-medium text-slate-600">
                    <th className="py-2.5 px-3.5">Date &amp; Time</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Customer</th>
                    <th className="py-2.5 px-3">Branch</th>
                    <th className="py-2.5 px-3">Purpose &amp; Remarks</th>
                    <th className="py-2.5 px-3">Recorded By</th>
                    <th className="py-2.5 px-3">SMS</th>
                    <th className="py-2.5 px-3.5 text-right no-print">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13px]">
                  {visitPagination.paginatedItems.length === 0 ? (
                    <tr>
                      <td colSpan={8}>
                        <EmptyState
                          title="No visits or inquiries match your filters"
                          action={
                            <div className="inline-flex items-center gap-2">
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => openAddEntry('Inquiry')}
                              >
                                Record Inquiry
                              </Button>
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() => openAddEntry('Visit')}
                              >
                                Add Visit
                              </Button>
                            </div>
                          }
                        />
                      </td>
                    </tr>
                  ) : (
                    visitPagination.paginatedItems.map((v) => (
                      <tr key={v.id} className="hover:bg-slate-50/70 align-top">
                        <td className="py-2.5 px-3.5 text-slate-600 tabular-nums whitespace-nowrap">
                          {formatDateTimeShort(v.visitDateTime)}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div
                            className={`text-[12px] font-semibold ${
                              v.entryType === 'Inquiry' ? 'text-[#1E3A8A]' : 'text-slate-700'
                            }`}
                          >
                            {v.entryType}
                          </div>
                          {v.entryType === 'Inquiry' && (
                            <div className="mt-0.5">
                              <StatusBadge status={v.inquiryStatus ?? 'Open'} />
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <button
                            type="button"
                            onClick={() => setSelectedCustomerId(v.customerId)}
                            className="font-medium text-[#0F172A] hover:text-[#1E3A8A] hover:underline text-left"
                          >
                            {v.customerName}
                          </button>
                          <div className="text-[11.5px] text-slate-500 font-mono-num">
                            {v.customerMobile}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                          {getBranchName(v.branchId)}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 max-w-[260px]">
                          <div className="font-medium text-[#0F172A]">{v.purpose || '—'}</div>
                          {v.remarks && (
                            <div className="text-[12px] text-slate-500 line-clamp-2">
                              {v.remarks}
                            </div>
                          )}
                          {v.followUpDate && (
                            <div className="text-[11px] text-[#1E3A8A] mt-0.5 tabular-nums">
                              Follow-up: {formatDateShort(v.followUpDate)}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                          {v.recordedBy}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <StatusBadge status={v.smsStatus ?? 'Skipped'} />
                        </td>
                        <td className="py-2.5 px-3.5 text-right whitespace-nowrap no-print">
                          <div className="inline-flex items-center gap-1">
                            {v.entryType === 'Inquiry' && v.inquiryStatus === 'Open' && (
                              <Button
                                size="sm"
                                variant="secondary"
                                icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                                onClick={() => updateInquiryStatus(v.id, 'Followed Up')}
                              >
                                Resolve
                              </Button>
                            )}
                            {currentPermissions.deleteRecords && (
                              <Button
                                size="sm"
                                variant="ghost"
                                aria-label="Delete record"
                                icon={<Trash2 className="w-3.5 h-3.5 text-[#B91C1C]" />}
                                onClick={() => setDeletingVisitId(v.id)}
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
              page={visitPagination.page}
              totalPages={visitPagination.totalPages}
              totalItems={visitPagination.totalItems}
              pageSize={visitPagination.pageSize}
              offset={visitPagination.offset}
              onPageChange={visitPagination.setPage}
            />
          </div>
        </div>
      )}

      {renderCustomerModal()}
      {renderVisitInquiryDrawer()}

      {/* Delete Customer Confirm */}
      <ConfirmDialog
        open={Boolean(deletingCustomer)}
        title="Delete Customer"
        message={
          deletingCustomer
            ? `Delete customer "${deletingCustomer.name}" (${deletingCustomer.mobile})?`
            : ''
        }
        confirmLabel="Delete"
        onConfirm={() => {
          if (deletingCustomer) deleteCustomer(deletingCustomer.id);
          setDeletingCustomer(null);
        }}
        onCancel={() => setDeletingCustomer(null)}
      />

      {/* Delete Visit/Inquiry Confirm */}
      <ConfirmDialog
        open={Boolean(deletingVisitId)}
        title="Delete Record"
        message="Remove this visit/inquiry record from history?"
        confirmLabel="Delete"
        onConfirm={() => {
          if (deletingVisitId) deleteVisit(deletingVisitId);
          setDeletingVisitId(null);
        }}
        onCancel={() => setDeletingVisitId(null)}
      />
    </div>
  );
};
