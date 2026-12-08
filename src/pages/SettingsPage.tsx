import React, { useMemo, useState } from 'react';
import {
  Plus,
  Pencil,
  Power,
  Send,
  RotateCcw,
  Upload,
  ShieldCheck,
  CalendarOff,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/ui/PageHeader';
import { Tabs } from '../components/ui/Tabs';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { StatusBadge } from '../components/ui/StatusBadge';
import { PaginationBar, usePagination } from '../components/ui/Pagination';
import {
  Field,
  SearchInput,
  ToggleSwitch,
  inputBaseClass,
} from '../components/ui/FormControls';
import { RolePermissions, SystemUser, UserRole } from '../types';
import {
  DAY_OF_WEEK_NAMES,
  formatDateShort,
  toDateKey,
  validateNepalContact,
  validateNepalMobile,
} from '../utils/formatters';

type SettingsTab = 'company' | 'gateway' | 'users' | 'roles' | 'general';

const PERMISSION_LABELS: { key: keyof RolePermissions; label: string }[] = [
  { key: 'viewAllBranches', label: 'Access all branches & switch branch filter' },
  { key: 'manageBranches', label: 'Add, edit, and activate/deactivate branches & branch admins' },
  { key: 'manageUsersAndSettings', label: 'Manage users, roles, holidays, and system settings' },
  { key: 'sendCampaignSms', label: 'Send manual SMS campaigns' },
  { key: 'configureSmsAutomation', label: 'Configure SMS automation rules' },
  { key: 'deleteRecords', label: 'Delete customer, visit, sale, or field records' },
  { key: 'viewAllEmployeeReports', label: 'View all employees daily & field reports' },
  { key: 'exportReports', label: 'Export reports to Excel / PDF' },
];

export const SettingsPage: React.FC = () => {
  const {
    state,
    currentPermissions,
    getBranchName,
    getHolidayStatus,
    updateCompany,
    updateSmsGateway,
    addUser,
    updateUser,
    toggleUserStatus,
    updateRolePermission,
    updateGeneralSettings,
    addCustomHoliday,
    removeCustomHoliday,
    sendTestSms,
    resetDemoData,
  } = useApp();

  const [tab, setTab] = useState<SettingsTab>('company');
  const todayKey = toDateKey();
  const todayHoliday = getHolidayStatus(todayKey);

  // 1. Company Profile State
  const [compName, setCompName] = useState(state.company.name);
  const [compAddress, setCompAddress] = useState(state.company.address);
  const [compContact, setCompContact] = useState(state.company.contactNumber);
  const [compLogo, setCompLogo] = useState<string | undefined>(state.company.logoDataUrl);
  const [compError, setCompError] = useState('');

  // 2. SMS Gateway State (never expose saved credentials)
  const [gwProvider, setGwProvider] = useState(state.smsGateway.provider);
  const [gwEndpoint, setGwEndpoint] = useState(state.smsGateway.apiEndpoint);
  const [gwNewToken, setGwNewToken] = useState('');
  const [gwSenderId, setGwSenderId] = useState(state.smsGateway.senderId);
  const [gwDlr, setGwDlr] = useState(state.smsGateway.deliveryReportSupported);
  const [testMobile, setTestMobile] = useState('9841000000');
  const [testMessage, setTestMessage] = useState('Test message from Everest Ops SMS system.');
  const [testError, setTestError] = useState('');

  // 3. User Modal & Search State
  const [userSearch, setUserSearch] = useState('');
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<SystemUser | null>(null);
  const [uName, setUName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uMobile, setUMobile] = useState('');
  const [uRole, setURole] = useState<UserRole>('Employee');
  const [uBranch, setUBranch] = useState(state.branches[0]?.id ?? 'br-ktm');
  const [uError, setUError] = useState('');

  // 5. General & Holiday Settings State
  const [deadlineEnabled, setDeadlineEnabled] = useState(
    state.generalSettings.dailyReportDeadlineEnabled
  );
  const [deadlineTime, setDeadlineTime] = useState(state.generalSettings.dailyReportDeadlineTime);
  const [birthdayTime, setBirthdayTime] = useState(state.generalSettings.autoBirthdaySmsTime);
  const [weeklyHolidayDay, setWeeklyHolidayDay] = useState<number>(
    state.generalSettings.weeklyHolidayDay
  );
  const [newHolidayDate, setNewHolidayDate] = useState(todayKey);
  const [newHolidayName, setNewHolidayName] = useState('');
  const [holidayError, setHolidayError] = useState('');
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const canManageSettings = currentPermissions.manageUsersAndSettings;

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return state.users;
    return state.users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) ||
        (u.mobile ?? '').includes(q)
    );
  }, [state.users, userSearch]);

  const userPagination = usePagination(filteredUsers, 15);
  const holidayPagination = usePagination(state.generalSettings.customHolidays, 15);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setCompLogo(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveCompany = (e: React.FormEvent) => {
    e.preventDefault();
    if (!compName.trim()) {
      setCompError('Company name is required.');
      return;
    }
    const contactCheck = validateNepalContact(compContact, { required: false });
    if (!contactCheck.valid) {
      setCompError(contactCheck.error ?? 'Invalid Nepal contact number.');
      return;
    }
    setCompError('');
    updateCompany({
      name: compName.trim(),
      address: compAddress.trim(),
      contactNumber: contactCheck.normalized,
      logoDataUrl: compLogo,
    });
  };

  const handleSaveGateway = (e: React.FormEvent) => {
    e.preventDefault();
    updateSmsGateway({
      provider: gwProvider.trim(),
      apiEndpoint: gwEndpoint.trim(),
      senderId: gwSenderId.trim(),
      deliveryReportSupported: gwDlr,
      hasSavedToken: state.smsGateway.hasSavedToken || gwNewToken.trim().length > 0,
    });
    setGwNewToken('');
  };

  const handleSendTest = (e: React.FormEvent) => {
    e.preventDefault();
    const mobileCheck = validateNepalMobile(testMobile, { required: true });
    if (!mobileCheck.valid) {
      setTestError(mobileCheck.error ?? 'Invalid Nepal mobile number.');
      return;
    }
    if (!testMessage.trim()) {
      setTestError('Enter a test message.');
      return;
    }
    setTestError('');
    sendTestSms(mobileCheck.normalized, testMessage.trim());
  };

  const openAddUser = () => {
    setEditingUser(null);
    setUName('');
    setUEmail('');
    setUMobile('');
    setURole('Employee');
    setUBranch(state.branches[0]?.id ?? 'br-ktm');
    setUError('');
    setUserModalOpen(true);
  };

  const openEditUser = (u: SystemUser) => {
    setEditingUser(u);
    setUName(u.name);
    setUEmail(u.email);
    setUMobile(u.mobile ?? '');
    setURole(u.role);
    setUBranch(u.branchId === 'all' ? state.branches[0]?.id ?? 'br-ktm' : u.branchId);
    setUError('');
    setUserModalOpen(true);
  };

  const handleSaveUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uName.trim() || !uEmail.trim()) {
      setUError('Name and username/email are required.');
      return;
    }
    const mobileCheck = validateNepalMobile(uMobile, { required: false });
    if (!mobileCheck.valid) {
      setUError(mobileCheck.error ?? 'Invalid Nepal mobile number.');
      return;
    }
    const assignedBranch = uRole === 'Organization Admin' ? 'all' : uBranch;
    if (editingUser) {
      updateUser(editingUser.id, {
        name: uName.trim(),
        email: uEmail.trim(),
        mobile: mobileCheck.normalized || undefined,
        role: uRole,
        branchId: assignedBranch,
      });
    } else {
      addUser({
        name: uName.trim(),
        email: uEmail.trim(),
        mobile: mobileCheck.normalized || undefined,
        role: uRole,
        branchId: assignedBranch,
        status: 'Active',
      });
    }
    setUserModalOpen(false);
  };

  const handleSaveGeneral = (e: React.FormEvent) => {
    e.preventDefault();
    updateGeneralSettings({
      dailyReportDeadlineEnabled: deadlineEnabled,
      dailyReportDeadlineTime: deadlineTime,
      autoBirthdaySmsTime: birthdayTime,
      weeklyHolidayDay,
    });
  };

  const handleAddHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHolidayDate || !newHolidayName.trim()) {
      setHolidayError('Select a date and enter the holiday name.');
      return;
    }
    setHolidayError('');
    addCustomHoliday(newHolidayDate, newHolidayName.trim());
    setNewHolidayName('');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Settings"
        description="Configure company profile, SMS gateway, user accounts, roles, and holiday schedules."
      />

      {!canManageSettings && (
        <div className="bg-white border border-amber-200 rounded-[6px] px-4 py-2.5 text-[12.5px] text-[#B45309]">
          You are viewing Settings in read-only mode. Switch to an Organization Admin account from
          the profile menu to modify system settings.
        </div>
      )}

      <Tabs
        activeTab={tab}
        onChange={(id) => setTab(id as SettingsTab)}
        tabs={[
          { id: 'company', label: 'Company Profile' },
          { id: 'gateway', label: 'SMS Gateway' },
          { id: 'users', label: 'User Management', count: state.users.length },
          { id: 'roles', label: 'Roles & Permissions' },
          { id: 'general', label: 'General & Holidays' },
        ]}
      />

      {/* 1. COMPANY PROFILE */}
      {tab === 'company' && (
        <form
          onSubmit={handleSaveCompany}
          className="bg-white border border-slate-200 rounded-[6px] p-5 max-w-2xl space-y-4"
        >
          {compError && <p className="text-[12.5px] text-[#B91C1C]">{compError}</p>}

          <div className="flex items-center gap-4">
            {compLogo ? (
              <img
                src={compLogo}
                alt={compName}
                className="w-14 h-14 rounded-[6px] object-cover border border-slate-200"
              />
            ) : (
              <div className="w-14 h-14 rounded-[6px] bg-[#1E3A8A] text-white font-semibold text-[16px] flex items-center justify-center">
                {compName
                  .split(' ')
                  .slice(0, 2)
                  .map((w) => w[0])
                  .join('')
                  .toUpperCase()}
              </div>
            )}
            <div className="space-y-1">
              <div className="text-[13px] font-medium text-[#0F172A]">Company Logo</div>
              <label className="inline-flex items-center gap-1.5 px-2.5 h-8 text-[12px] font-medium bg-white border border-slate-300 rounded-[6px] text-[#0F172A] hover:bg-slate-50 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload image</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={!canManageSettings}
                  onChange={handleLogoUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <Field label="Company Name" required>
            <input
              type="text"
              value={compName}
              disabled={!canManageSettings}
              onChange={(e) => setCompName(e.target.value)}
              className={inputBaseClass}
            />
          </Field>

          <Field label="Address">
            <input
              type="text"
              value={compAddress}
              disabled={!canManageSettings}
              onChange={(e) => setCompAddress(e.target.value)}
              className={inputBaseClass}
            />
          </Field>

          <Field label="Contact Number (Nepal mobile or landline)">
            <input
              type="tel"
              value={compContact}
              disabled={!canManageSettings}
              onChange={(e) => setCompContact(e.target.value)}
              placeholder="01-4248910 or 98XXXXXXXX"
              className={`${inputBaseClass} font-mono-num`}
            />
          </Field>

          <div className="pt-2 border-t border-slate-100 flex justify-end">
            <Button type="submit" variant="primary" disabled={!canManageSettings}>
              Save Company Profile
            </Button>
          </div>
        </form>
      )}

      {/* 2. SMS GATEWAY */}
      {tab === 'gateway' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <form
            onSubmit={handleSaveGateway}
            className="lg:col-span-7 bg-white border border-slate-200 rounded-[6px] p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-[14px] font-semibold text-[#0F172A]">Gateway Configuration</h2>
              <StatusBadge status="Demo Mode (Not Connected)" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Gateway Provider">
                <select
                  value={gwProvider}
                  disabled={!canManageSettings}
                  onChange={(e) => setGwProvider(e.target.value)}
                  className={inputBaseClass}
                >
                  <option value="Sparrow SMS (Nepal)">Sparrow SMS (Nepal)</option>
                  <option value="Aakash SMS (Nepal)">Aakash SMS (Nepal)</option>
                  <option value="NTC / Ncell Bulk Gateway">NTC / Ncell Bulk Gateway</option>
                  <option value="Custom HTTP API">Custom HTTP API</option>
                </select>
              </Field>
              <Field label="Sender ID">
                <input
                  type="text"
                  value={gwSenderId}
                  disabled={!canManageSettings}
                  onChange={(e) => setGwSenderId(e.target.value)}
                  className={`${inputBaseClass} font-mono-num`}
                />
              </Field>
            </div>

            <Field label="API Endpoint URL">
              <input
                type="url"
                value={gwEndpoint}
                disabled={!canManageSettings}
                onChange={(e) => setGwEndpoint(e.target.value)}
                className={`${inputBaseClass} font-mono-num`}
              />
            </Field>

            <Field label="API Token / Secret Key">
              <input
                type="password"
                value={gwNewToken}
                disabled={!canManageSettings}
                onChange={(e) => setGwNewToken(e.target.value)}
                placeholder={
                  state.smsGateway.hasSavedToken
                    ? '•••••••••••••••• (stored securely — enter only to replace)'
                    : 'Paste gateway API token'
                }
                className={inputBaseClass}
              />
            </Field>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[12.5px] text-slate-700">
                Gateway supports delivery status reports
              </span>
              <ToggleSwitch
                checked={gwDlr}
                disabled={!canManageSettings}
                ariaLabel="Toggle delivery report support"
                onChange={setGwDlr}
              />
            </div>

            <div className="pt-2 border-t border-slate-100 flex justify-end">
              <Button type="submit" variant="primary" disabled={!canManageSettings}>
                Save Gateway Config
              </Button>
            </div>
          </form>

          {/* Test SMS panel */}
          <form
            onSubmit={handleSendTest}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-[6px] p-5 space-y-3.5 h-fit"
          >
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-[14px] font-semibold text-[#0F172A]">Send Test SMS (Demo)</h2>
              <p className="text-[12px] text-slate-600 mt-0.5">
                Verifies local dispatch workflow and logs a Demo test record in SMS History.
              </p>
            </div>

            {testError && <p className="text-[12.5px] text-[#B91C1C]">{testError}</p>}

            <Field label="Recipient Mobile (10-digit Nepal)" required>
              <input
                type="tel"
                maxLength={14}
                value={testMobile}
                onChange={(e) => setTestMobile(e.target.value)}
                placeholder="98XXXXXXXX"
                className={`${inputBaseClass} font-mono-num`}
              />
            </Field>

            <Field label="Test Message" required>
              <textarea
                rows={3}
                value={testMessage}
                onChange={(e) => setTestMessage(e.target.value)}
                className="w-full px-2.5 py-2 text-[13px] text-[#0F172A] bg-white border border-slate-300 rounded-[6px] focus:outline-none focus:border-[#1E3A8A]"
              />
            </Field>

            <Button
              type="submit"
              variant="secondary"
              icon={<Send className="w-3.5 h-3.5" />}
              className="w-full"
            >
              Send Test SMS (Demo)
            </Button>
          </form>
        </div>
      )}

      {/* 3. USER MANAGEMENT */}
      {tab === 'users' && (
        <div className="space-y-3">
          <div className="bg-white border border-slate-200 rounded-[6px] p-3 flex flex-wrap items-center justify-between gap-2">
            <SearchInput
              value={userSearch}
              onChange={setUserSearch}
              placeholder="Search user name, email, role"
              className="w-full sm:w-[250px]"
            />
            {canManageSettings && (
              <Button variant="primary" size="sm" icon={<Plus className="w-4 h-4" />} onClick={openAddUser}>
                Add User
              </Button>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-[6px] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[12px] font-medium text-slate-600">
                    <th className="py-2.5 px-3.5">Name</th>
                    <th className="py-2.5 px-3">Username / Email</th>
                    <th className="py-2.5 px-3">Mobile</th>
                    <th className="py-2.5 px-3">Role</th>
                    <th className="py-2.5 px-3">Branch</th>
                    <th className="py-2.5 px-3">Linked Employee</th>
                    <th className="py-2.5 px-3">Status</th>
                    {canManageSettings && <th className="py-2.5 px-3.5 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13px]">
                  {userPagination.paginatedItems.map((u) => {
                    const linkedEmp = state.employees.find(
                      (e) => e.id === u.employeeId || e.linkedUserId === u.id
                    );
                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3.5 font-medium text-[#0F172A]">{u.name}</td>
                        <td className="py-2.5 px-3 text-slate-700">{u.email}</td>
                        <td className="py-2.5 px-3 font-mono-num text-slate-600 whitespace-nowrap">
                          {u.mobile || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">{u.role}</td>
                        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                          {getBranchName(u.branchId)}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                          {linkedEmp ? (
                            <span className="text-[12px] text-[#1E3A8A] font-medium">
                              {linkedEmp.employeeCode} · {linkedEmp.fullName}
                            </span>
                          ) : (
                            <span className="text-[12px] text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <StatusBadge status={u.status} />
                        </td>
                        {canManageSettings && (
                          <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                icon={<Pencil className="w-3.5 h-3.5" />}
                                onClick={() => openEditUser(u)}
                              >
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                aria-label="Toggle user status"
                                icon={<Power className="w-3.5 h-3.5 text-slate-500" />}
                                onClick={() => toggleUserStatus(u.id)}
                              />
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={userPagination.page}
              totalPages={userPagination.totalPages}
              totalItems={userPagination.totalItems}
              offset={userPagination.offset}
              onPageChange={userPagination.setPage}
            />
          </div>
        </div>
      )}

      {/* 4. ROLES & PERMISSIONS */}
      {tab === 'roles' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {(['Organization Admin', 'Branch Admin', 'Employee'] as UserRole[]).map((role) => {
            const perms = state.rolePermissions[role];
            const desc =
              role === 'Organization Admin'
                ? 'Super Admin with access across all branches, branch creation, SMS automation, and system settings.'
                : role === 'Branch Admin'
                  ? 'Independent branch administrator restricted strictly to their assigned branch.'
                  : 'Branch staff for daily operations: visits, inquiries, sales entry, and own work reports.';

            return (
              <div
                key={role}
                className="bg-white border border-slate-200 rounded-[6px] p-4 space-y-3"
              >
                <div className="pb-2.5 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#1E3A8A]" />
                    <h3 className="text-[14px] font-semibold text-[#0F172A]">{role}</h3>
                  </div>
                  <p className="text-[12px] text-slate-600 mt-1 leading-snug">{desc}</p>
                </div>

                <div className="space-y-2.5">
                  {PERMISSION_LABELS.map(({ key, label }) => {
                    const lockedAdmin =
                      role === 'Organization Admin' &&
                      (key === 'manageUsersAndSettings' || key === 'viewAllBranches');
                    return (
                      <label
                        key={key}
                        className="flex items-start justify-between gap-3 text-[12.5px] text-slate-800"
                      >
                        <span className="leading-snug">{label}</span>
                        <input
                          type="checkbox"
                          checked={perms[key]}
                          disabled={!canManageSettings || lockedAdmin}
                          onChange={(e) => updateRolePermission(role, key, e.target.checked)}
                          className="mt-0.5 rounded border-slate-300 text-[#1E3A8A] focus:ring-[#1E3A8A]"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 5. GENERAL & HOLIDAY SETTINGS */}
      {tab === 'general' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6 space-y-4">
            <form
              onSubmit={handleSaveGeneral}
              className="bg-white border border-slate-200 rounded-[6px] p-5 space-y-4"
            >
              <div className="border-b border-slate-100 pb-2.5">
                <h2 className="text-[14px] font-semibold text-[#0F172A]">
                  Operations &amp; Schedule Rules
                </h2>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-[13px] font-medium text-[#0F172A]">
                    Daily Report Submission Deadline Alerts
                  </div>
                  <div className="text-[12px] text-slate-600">
                    Alert on missing reports for compulsory employees on working days.
                  </div>
                </div>
                <ToggleSwitch
                  checked={deadlineEnabled}
                  disabled={!canManageSettings}
                  ariaLabel="Enable daily report deadline alerts"
                  onChange={setDeadlineEnabled}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Daily Report Deadline Time">
                  <input
                    type="time"
                    value={deadlineTime}
                    disabled={!canManageSettings || !deadlineEnabled}
                    onChange={(e) => setDeadlineTime(e.target.value)}
                    className={inputBaseClass}
                  />
                </Field>
                <Field label="Auto Birthday SMS Time">
                  <input
                    type="time"
                    value={birthdayTime}
                    disabled={!canManageSettings}
                    onChange={(e) => setBirthdayTime(e.target.value)}
                    className={inputBaseClass}
                  />
                </Field>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Weekly Holiday (1 day/week)">
                  <select
                    value={weeklyHolidayDay}
                    disabled={!canManageSettings}
                    onChange={(e) => setWeeklyHolidayDay(Number(e.target.value))}
                    className={inputBaseClass}
                  >
                    <option value={-1}>No Weekly Holiday</option>
                    {DAY_OF_WEEK_NAMES.map((dayName, idx) => (
                      <option key={dayName} value={idx}>
                        {dayName}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Display Currency">
                  <input
                    type="text"
                    value={state.generalSettings.currency}
                    disabled
                    className={inputBaseClass}
                  />
                </Field>
              </div>

              <div className="pt-2 border-t border-slate-100 flex justify-end">
                <Button type="submit" variant="primary" disabled={!canManageSettings}>
                  Save General Settings
                </Button>
              </div>
            </form>

            <div className="bg-white border border-slate-200 rounded-[6px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-[13.5px] font-medium text-[#0F172A]">Reset Demo Data</div>
                <div className="text-[12px] text-slate-600">
                  Restore initial demo customers, visits, sales, employees, branches, and SMS logs.
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                icon={<RotateCcw className="w-3.5 h-3.5" />}
                onClick={() => setResetConfirmOpen(true)}
              >
                Reset Data
              </Button>
            </div>
          </div>

          {/* Public / Custom Holidays Manager */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-[6px] overflow-hidden h-fit">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarOff className="w-4 h-4 text-[#1E3A8A]" />
                <div>
                  <h2 className="text-[14px] font-semibold text-[#0F172A]">
                    Public &amp; Custom Holidays
                  </h2>
                  <p className="text-[11.5px] text-slate-500">
                    No missing daily report alerts are raised on weekly or custom holidays.
                  </p>
                </div>
              </div>
              <span
                className={`text-[11.5px] font-medium px-2 py-0.5 rounded-[4px] ${
                  todayHoliday.isHoliday
                    ? 'bg-blue-50 text-[#1E3A8A]'
                    : 'bg-emerald-50 text-[#15803D]'
                }`}
              >
                {todayHoliday.isHoliday ? todayHoliday.reason : 'Today: Working Day'}
              </span>
            </div>

            {canManageSettings && (
              <form
                onSubmit={handleAddHoliday}
                className="p-4 border-b border-slate-100 bg-slate-50/60 space-y-2.5"
              >
                {holidayError && <p className="text-[12px] text-[#B91C1C]">{holidayError}</p>}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                  <div className="sm:col-span-4">
                    <Field label="Holiday Date" required>
                      <input
                        type="date"
                        value={newHolidayDate}
                        onChange={(e) => setNewHolidayDate(e.target.value)}
                        className={inputBaseClass}
                      />
                    </Field>
                  </div>
                  <div className="sm:col-span-5">
                    <Field label="Holiday Name" required>
                      <input
                        type="text"
                        value={newHolidayName}
                        onChange={(e) => setNewHolidayName(e.target.value)}
                        placeholder="e.g., Dashain, Democracy Day"
                        className={inputBaseClass}
                      />
                    </Field>
                  </div>
                  <div className="sm:col-span-3">
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      icon={<Plus className="w-3.5 h-3.5" />}
                      className="w-full h-9"
                    >
                      Add Holiday
                    </Button>
                  </div>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[12px] font-medium text-slate-600">
                    <th className="py-2 px-4">Date</th>
                    <th className="py-2 px-3">Holiday Name</th>
                    {canManageSettings && <th className="py-2 px-4 text-right">Remove</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13px]">
                  {holidayPagination.paginatedItems.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-6 text-center text-slate-500 text-[12.5px]">
                        No custom holidays added yet.
                      </td>
                    </tr>
                  ) : (
                    holidayPagination.paginatedItems.map((h) => (
                      <tr key={h.id} className="hover:bg-slate-50/70">
                        <td className="py-2 px-4 tabular-nums whitespace-nowrap text-slate-700">
                          {formatDateShort(h.date)}
                        </td>
                        <td className="py-2 px-3 font-medium text-[#0F172A]">{h.name}</td>
                        {canManageSettings && (
                          <td className="py-2 px-4 text-right">
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={`Remove ${h.name}`}
                              icon={<Trash2 className="w-3.5 h-3.5 text-[#B91C1C]" />}
                              onClick={() => removeCustomHoliday(h.id)}
                            />
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={holidayPagination.page}
              totalPages={holidayPagination.totalPages}
              totalItems={holidayPagination.totalItems}
              offset={holidayPagination.offset}
              onPageChange={holidayPagination.setPage}
            />
          </div>
        </div>
      )}

      {/* Add / Edit User Modal */}
      <Modal
        open={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        title={editingUser ? 'Edit User' : 'Add User'}
        footer={
          <>
            <Button size="sm" variant="secondary" onClick={() => setUserModalOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" onClick={handleSaveUser}>
              {editingUser ? 'Save Changes' : 'Add User'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSaveUser} className="space-y-3">
          {uError && <p className="text-[12.5px] text-[#B91C1C]">{uError}</p>}
          <Field label="Full Name" required>
            <input
              type="text"
              value={uName}
              onChange={(e) => setUName(e.target.value)}
              className={inputBaseClass}
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Username / Email" required>
              <input
                type="email"
                value={uEmail}
                onChange={(e) => setUEmail(e.target.value)}
                placeholder="user@everesttrade.com.np"
                className={inputBaseClass}
              />
            </Field>
            <Field label="Mobile Number (optional)">
              <input
                type="tel"
                maxLength={14}
                value={uMobile}
                onChange={(e) => setUMobile(e.target.value)}
                placeholder="98XXXXXXXX"
                className={`${inputBaseClass} font-mono-num`}
              />
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Role" required>
              <select
                value={uRole}
                onChange={(e) => setURole(e.target.value as UserRole)}
                className={inputBaseClass}
              >
                <option value="Organization Admin">Organization Admin</option>
                <option value="Branch Admin">Branch Admin</option>
                <option value="Employee">Employee</option>
              </select>
            </Field>
            <Field label="Assigned Branch" required>
              <select
                value={uRole === 'Organization Admin' ? 'all' : uBranch}
                disabled={uRole === 'Organization Admin'}
                onChange={(e) => setUBranch(e.target.value)}
                className={inputBaseClass}
              >
                {uRole === 'Organization Admin' && <option value="all">All Branches</option>}
                {state.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={resetConfirmOpen}
        title="Reset Demo Data"
        message="This will replace your current local changes with the default demo dataset. Continue?"
        confirmLabel="Reset Data"
        onConfirm={() => {
          resetDemoData();
          setResetConfirmOpen(false);
        }}
        onCancel={() => setResetConfirmOpen(false)}
      />
    </div>
  );
};
