import React, { useMemo, useState } from 'react';
import { Plus, Eye, Pencil, Power, UserPlus, Download, Printer, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/ui/PageHeader';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { Drawer } from '../components/ui/Drawer';
import { StatusBadge } from '../components/ui/StatusBadge';
import { EmptyState } from '../components/ui/EmptyState';
import { PaginationBar, usePagination } from '../components/ui/Pagination';
import { PrintHeader } from '../components/ui/PrintHeader';
import { Field, SearchInput, inputBaseClass } from '../components/ui/FormControls';
import { Branch, RecordStatus } from '../types';
import {
  exportToCsv,
  formatNPR,
  toDateKey,
  validateNepalContact,
  validateNepalMobile,
} from '../utils/formatters';

export const BranchesPage: React.FC = () => {
  const {
    state,
    currentPermissions,
    effectiveBranchId,
    addBranch,
    updateBranch,
    createBranchAdminForBranch,
    toggleBranchStatus,
  } = useApp();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | RecordStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [viewingBranch, setViewingBranch] = useState<Branch | null>(null);

  // Branch form fields
  const [bName, setBName] = useState('');
  const [bAddress, setBAddress] = useState('');
  const [bContact, setBContact] = useState('');
  const [bManager, setBManager] = useState('');
  const [bStatus, setBStatus] = useState<RecordStatus>('Active');
  const [createAdminInline, setCreateAdminInline] = useState(true);
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminMobile, setAdminMobile] = useState('');
  const [bError, setBError] = useState('');

  // Standalone Create Branch Admin modal
  const [adminModalBranch, setAdminModalBranch] = useState<Branch | null>(null);
  const [baName, setBaName] = useState('');
  const [baEmail, setBaEmail] = useState('');
  const [baMobile, setBaMobile] = useState('');
  const [baError, setBaError] = useState('');

  const filteredBranches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.branches.filter((b) => {
      if (
        !currentPermissions.viewAllBranches &&
        effectiveBranchId !== 'all' &&
        b.id !== effectiveBranchId
      ) {
        return false;
      }
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (
        q &&
        !b.name.toLowerCase().includes(q) &&
        !b.address.toLowerCase().includes(q) &&
        !b.managerName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [state.branches, currentPermissions.viewAllBranches, effectiveBranchId, statusFilter, search]);

  const branchPagination = usePagination(filteredBranches, 15);

  const getBranchAdminUser = (branch: Branch) => {
    return (
      state.users.find((u) => u.id === branch.adminUserId) ??
      state.users.find((u) => u.role === 'Branch Admin' && u.branchId === branch.id)
    );
  };

  const openAddBranch = () => {
    setEditingBranch(null);
    setBName('');
    setBAddress('');
    setBContact('');
    setBManager('');
    setBStatus('Active');
    setCreateAdminInline(true);
    setAdminName('');
    setAdminEmail('');
    setAdminMobile('');
    setBError('');
    setModalOpen(true);
  };

  const openEditBranch = (branch: Branch) => {
    setEditingBranch(branch);
    setBName(branch.name);
    setBAddress(branch.address);
    setBContact(branch.contactNumber);
    setBManager(branch.managerName);
    setBStatus(branch.status);
    setCreateAdminInline(false);
    setBError('');
    setModalOpen(true);
  };

  const handleSaveBranch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bName.trim() || !bAddress.trim() || !bContact.trim()) {
      setBError('Branch name, address, and contact number are required.');
      return;
    }
    const contactCheck = validateNepalContact(bContact, { required: true });
    if (!contactCheck.valid) {
      setBError(contactCheck.error ?? 'Invalid Nepal phone number.');
      return;
    }

    if (!editingBranch && createAdminInline) {
      if (!adminName.trim() || !adminEmail.trim()) {
        setBError('Branch Admin name and email are required when creating a Branch Admin account.');
        return;
      }
      const mobileCheck = validateNepalMobile(adminMobile, { required: true });
      if (!mobileCheck.valid) {
        setBError(mobileCheck.error ?? 'Branch Admin mobile must be a valid 10-digit Nepal number.');
        return;
      }
      addBranch(
        {
          name: bName.trim(),
          address: bAddress.trim(),
          contactNumber: contactCheck.normalized,
          managerName: adminName.trim(),
          status: bStatus,
        },
        {
          name: adminName.trim(),
          email: adminEmail.trim(),
          mobile: mobileCheck.normalized,
        }
      );
      setModalOpen(false);
      return;
    }

    if (editingBranch) {
      updateBranch(editingBranch.id, {
        name: bName.trim(),
        address: bAddress.trim(),
        contactNumber: contactCheck.normalized,
        managerName: bManager.trim() || 'Unassigned',
        status: bStatus,
      });
    } else {
      addBranch({
        name: bName.trim(),
        address: bAddress.trim(),
        contactNumber: contactCheck.normalized,
        managerName: bManager.trim() || 'Unassigned',
        status: bStatus,
      });
    }
    setModalOpen(false);
  };

  const openCreateBranchAdmin = (branch: Branch) => {
    setAdminModalBranch(branch);
    setBaName(branch.managerName !== 'Unassigned' ? branch.managerName : '');
    setBaEmail('');
    setBaMobile('');
    setBaError('');
  };

  const handleSaveBranchAdmin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminModalBranch) return;
    if (!baName.trim() || !baEmail.trim()) {
      setBaError('Branch Admin name and email are required.');
      return;
    }
    const phoneCheck = validateNepalMobile(baMobile, { required: true });
    if (!phoneCheck.valid) {
      setBaError(phoneCheck.error ?? 'Enter a valid 10-digit Nepal mobile number.');
      return;
    }
    createBranchAdminForBranch(adminModalBranch.id, {
      name: baName.trim(),
      email: baEmail.trim(),
      mobile: phoneCheck.normalized,
    });
    setAdminModalBranch(null);
  };

  const handleExportCsv = () => {
    exportToCsv(
      `branches-${toDateKey()}.csv`,
      ['Branch Name', 'Address', 'Contact Number', 'Branch Admin', 'Admin Login', 'Status'],
      filteredBranches.map((b) => {
        const adm = getBranchAdminUser(b);
        return [b.name, b.address, b.contactNumber, b.managerName, adm?.email ?? 'Unassigned', b.status];
      })
    );
  };

  const viewingMetrics = useMemo(() => {
    if (!viewingBranch) return null;
    const id = viewingBranch.id;
    const customers = state.customers.filter((c) => c.branchId === id).length;
    const employees = state.employees.filter((e) => e.branchId === id && e.status === 'Active').length;
    const visits = state.visits.filter((v) => v.branchId === id).length;
    const salesTotal = state.sales
      .filter((s) => s.branchId === id)
      .reduce((acc, s) => acc + s.amount, 0);
    const smsCount = state.smsLogs.filter((l) => l.branchId === id).length;
    const adminUser = getBranchAdminUser(viewingBranch);
    return { customers, employees, visits, salesTotal, smsCount, adminUser };
  }, [viewingBranch, state]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Branches"
        description={
          currentPermissions.manageBranches
            ? 'Organization Admin portal: create operating branches and assign dedicated Branch Admins.'
            : 'View your assigned branch summary and operational details.'
        }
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
            {currentPermissions.manageBranches && (
              <Button variant="primary" size="sm" icon={<Plus className="w-4 h-4" />} onClick={openAddBranch}>
                Add Branch
              </Button>
            )}
          </>
        }
      />

      <PrintHeader
        title="Branches Directory"
        subtitle={`${filteredBranches.length} branch${filteredBranches.length === 1 ? '' : 'es'}`}
      />

      <div className="bg-white border border-slate-200 rounded-[6px] p-3 flex flex-wrap items-center gap-2 no-print">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search branch, address, admin"
          className="w-full sm:w-[250px]"
        />
        <select
          aria-label="Filter branches by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | RecordStatus)}
          className="h-8 px-2.5 text-[12.5px] bg-white border border-slate-300 rounded-[6px] text-[#0F172A]"
        >
          <option value="all">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-[6px] overflow-hidden print-container">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[12px] font-medium text-slate-600">
                <th className="py-2.5 px-3.5">Branch Name</th>
                <th className="py-2.5 px-3">Address</th>
                <th className="py-2.5 px-3">Contact Number</th>
                <th className="py-2.5 px-3">Branch Admin</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3.5 text-right no-print">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[13px]">
              {branchPagination.paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <EmptyState title="No branches match your filters" />
                  </td>
                </tr>
              ) : (
                branchPagination.paginatedItems.map((b) => {
                  const adminUser = getBranchAdminUser(b);
                  return (
                    <tr key={b.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3.5 font-medium text-[#0F172A]">{b.name}</td>
                      <td className="py-2.5 px-3 text-slate-700">{b.address}</td>
                      <td className="py-2.5 px-3 font-mono-num text-slate-700 whitespace-nowrap">
                        {b.contactNumber}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-[#0F172A]">
                          {adminUser?.name ?? b.managerName}
                        </div>
                        {adminUser ? (
                          <div className="text-[11.5px] text-slate-500">{adminUser.email}</div>
                        ) : (
                          <div className="text-[11.5px] text-[#B45309]">No admin login assigned</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <StatusBadge status={b.status} />
                      </td>
                      <td className="py-2.5 px-3.5 text-right whitespace-nowrap no-print">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={<Eye className="w-3.5 h-3.5" />}
                            onClick={() => setViewingBranch(b)}
                          >
                            View
                          </Button>
                          {currentPermissions.manageBranches && (
                            <>
                              <Button
                                size="sm"
                                variant="ghost"
                                icon={<UserPlus className="w-3.5 h-3.5" />}
                                onClick={() => openCreateBranchAdmin(b)}
                              >
                                {adminUser ? 'Add Admin' : 'Create Admin'}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                icon={<Pencil className="w-3.5 h-3.5" />}
                                onClick={() => openEditBranch(b)}
                              >
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                aria-label={
                                  b.status === 'Active' ? 'Deactivate branch' : 'Activate branch'
                                }
                                icon={<Power className="w-3.5 h-3.5 text-slate-500" />}
                                onClick={() => toggleBranchStatus(b.id)}
                              />
                            </>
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
          page={branchPagination.page}
          totalPages={branchPagination.totalPages}
          totalItems={branchPagination.totalItems}
          pageSize={branchPagination.pageSize}
          offset={branchPagination.offset}
          onPageChange={branchPagination.setPage}
        />
      </div>

      {/* Add / Edit Branch Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingBranch ? 'Edit Branch' : 'Create Branch & Branch Admin'}
        footer={
          <>
            <Button size="sm" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" onClick={handleSaveBranch}>
              {editingBranch ? 'Save Changes' : 'Create Branch'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSaveBranch} className="space-y-3">
          {bError && <p className="text-[12.5px] text-[#B91C1C]">{bError}</p>}
          <Field label="Branch Name" required>
            <input
              type="text"
              value={bName}
              onChange={(e) => setBName(e.target.value)}
              placeholder="e.g., Biratnagar Branch"
              className={inputBaseClass}
            />
          </Field>
          <Field label="Address" required>
            <input
              type="text"
              value={bAddress}
              onChange={(e) => setBAddress(e.target.value)}
              placeholder="Street, Ward, City"
              className={inputBaseClass}
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Contact Number" required>
              <input
                type="tel"
                value={bContact}
                onChange={(e) => setBContact(e.target.value)}
                placeholder="01-XXXXXXX or 98XXXXXXXX"
                className={`${inputBaseClass} font-mono-num`}
              />
            </Field>
            <Field label="Status">
              <select
                value={bStatus}
                onChange={(e) => setBStatus(e.target.value as RecordStatus)}
                className={inputBaseClass}
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </Field>
          </div>

          {editingBranch ? (
            <Field label="Branch Admin / Manager Name">
              <input
                type="text"
                value={bManager}
                onChange={(e) => setBManager(e.target.value)}
                className={inputBaseClass}
              />
            </Field>
          ) : (
            <div className="border border-slate-200 rounded-[6px] p-3 bg-slate-50/70 space-y-2.5">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-[12.5px] font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#1E3A8A]" />
                  <span>Create Branch Admin Login Account</span>
                </span>
                <input
                  type="checkbox"
                  checked={createAdminInline}
                  onChange={(e) => setCreateAdminInline(e.target.checked)}
                  className="rounded border-slate-300 text-[#1E3A8A]"
                />
              </label>

              {createAdminInline && (
                <div className="space-y-2.5 pt-1">
                  <Field label="Branch Admin Full Name" required>
                    <input
                      type="text"
                      value={adminName}
                      onChange={(e) => setAdminName(e.target.value)}
                      placeholder="e.g., Ramesh Adhikari"
                      className={inputBaseClass}
                    />
                  </Field>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Field label="Admin Login Email" required>
                      <input
                        type="email"
                        value={adminEmail}
                        onChange={(e) => setAdminEmail(e.target.value)}
                        placeholder="branch.admin@company.com.np"
                        className={inputBaseClass}
                      />
                    </Field>
                    <Field label="Admin Mobile (10 digits)" required>
                      <input
                        type="tel"
                        maxLength={10}
                        value={adminMobile}
                        onChange={(e) =>
                          setAdminMobile(e.target.value.replace(/\D/g, '').slice(0, 10))
                        }
                        placeholder="98XXXXXXXX"
                        className={`${inputBaseClass} font-mono-num`}
                      />
                    </Field>
                  </div>
                </div>
              )}
            </div>
          )}
        </form>
      </Modal>

      {/* Standalone Create Branch Admin Modal */}
      <Modal
        open={Boolean(adminModalBranch)}
        onClose={() => setAdminModalBranch(null)}
        title={adminModalBranch ? `Create Branch Admin · ${adminModalBranch.name}` : 'Create Branch Admin'}
        footer={
          <>
            <Button size="sm" variant="secondary" onClick={() => setAdminModalBranch(null)}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" onClick={handleSaveBranchAdmin}>
              Create Branch Admin
            </Button>
          </>
        }
      >
        <form onSubmit={handleSaveBranchAdmin} className="space-y-3">
          {baError && <p className="text-[12.5px] text-[#B91C1C]">{baError}</p>}
          <p className="text-[12px] text-slate-600">
            This user will have Branch Admin access strictly isolated to{' '}
            <strong className="text-[#0F172A]">{adminModalBranch?.name}</strong>.
          </p>
          <Field label="Admin Full Name" required>
            <input
              type="text"
              value={baName}
              onChange={(e) => setBaName(e.target.value)}
              className={inputBaseClass}
            />
          </Field>
          <Field label="Login Email" required>
            <input
              type="email"
              value={baEmail}
              onChange={(e) => setBaEmail(e.target.value)}
              placeholder="admin@company.com.np"
              className={inputBaseClass}
            />
          </Field>
          <Field label="Mobile Number (10 digits)" required>
            <input
              type="tel"
              maxLength={10}
              value={baMobile}
              onChange={(e) => setBaMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder="98XXXXXXXX"
              className={`${inputBaseClass} font-mono-num`}
            />
          </Field>
        </form>
      </Modal>

      {/* View Branch Drawer */}
      <Drawer
        open={Boolean(viewingBranch)}
        onClose={() => setViewingBranch(null)}
        title={viewingBranch?.name ?? 'Branch Details'}
        subtitle={viewingBranch?.address}
        footer={
          <Button size="sm" variant="secondary" onClick={() => setViewingBranch(null)}>
            Close
          </Button>
        }
      >
        {viewingBranch && viewingMetrics && (
          <div className="space-y-4 text-[13px]">
            <div className="grid grid-cols-2 gap-3 pb-4 border-b border-slate-200">
              <div>
                <div className="text-[11.5px] text-slate-500">Contact Number</div>
                <div className="font-mono-num font-medium">{viewingBranch.contactNumber}</div>
              </div>
              <div>
                <div className="text-[11.5px] text-slate-500">Branch Admin</div>
                <div className="font-medium">
                  {viewingMetrics.adminUser?.name ?? viewingBranch.managerName}
                </div>
                {viewingMetrics.adminUser && (
                  <div className="text-[11.5px] text-slate-500">
                    {viewingMetrics.adminUser.email}
                  </div>
                )}
              </div>
              <div>
                <div className="text-[11.5px] text-slate-500">Status</div>
                <div className="mt-0.5">
                  <StatusBadge status={viewingBranch.status} />
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-[12.5px] font-semibold text-[#0F172A] mb-2.5">
                Branch Operational Summary
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="border border-slate-200 rounded-[6px] p-3">
                  <div className="text-[11.5px] text-slate-500">Customers</div>
                  <div className="text-[17px] font-semibold tabular-nums mt-0.5">
                    {viewingMetrics.customers}
                  </div>
                </div>
                <div className="border border-slate-200 rounded-[6px] p-3">
                  <div className="text-[11.5px] text-slate-500">Active Employees</div>
                  <div className="text-[17px] font-semibold tabular-nums mt-0.5">
                    {viewingMetrics.employees}
                  </div>
                </div>
                <div className="border border-slate-200 rounded-[6px] p-3">
                  <div className="text-[11.5px] text-slate-500">Visits &amp; Inquiries</div>
                  <div className="text-[17px] font-semibold tabular-nums mt-0.5">
                    {viewingMetrics.visits}
                  </div>
                </div>
                <div className="border border-slate-200 rounded-[6px] p-3">
                  <div className="text-[11.5px] text-slate-500">SMS Logs</div>
                  <div className="text-[17px] font-semibold tabular-nums mt-0.5">
                    {viewingMetrics.smsCount}
                  </div>
                </div>
                <div className="border border-slate-200 rounded-[6px] p-3 col-span-2">
                  <div className="text-[11.5px] text-slate-500">Total Recorded Sales</div>
                  <div className="text-[17px] font-semibold text-[#15803D] tabular-nums mt-0.5">
                    {formatNPR(viewingMetrics.salesTotal)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
};
