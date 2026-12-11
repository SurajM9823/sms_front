import React, { useState } from 'react';
import {
  Plus,
  RotateCcw,
  ShieldCheck,
  CalendarOff,
  Trash2,
} from 'lucide-react';
import {SmsSettings} from './SmsSettings';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/ui/PageHeader';
import { Tabs } from '../components/ui/Tabs';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { PaginationBar, usePagination } from '../components/ui/Pagination';
import {
  Field,
  ToggleSwitch,
  inputBaseClass,
} from '../components/ui/FormControls';
import { RolePermissions, UserRole } from '../types';
import {
  DAY_OF_WEEK_NAMES,
  formatDateShort,
  toDateKey,
} from '../utils/formatters';

type SettingsTab = 'gateway' | 'roles' | 'general';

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
    activeSubTab, navigate,
    currentPermissions,
    getHolidayStatus,
    updateRolePermission,
    updateGeneralSettings,
    addCustomHoliday,
    removeCustomHoliday,
    resetDemoData,
  } = useApp();

  const tab: SettingsTab = activeSubTab === 'roles' || activeSubTab === 'general' ? activeSubTab : 'gateway';
  const todayKey = toDateKey();
  const todayHoliday = getHolidayStatus(todayKey);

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

  const holidayPagination = usePagination(state.generalSettings.customHolidays, 15);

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
        description="Configure SMS, roles, and holiday schedules. Organization details are managed in the Django workspace."
      />

      {!canManageSettings && (
        <div className="bg-white border border-amber-200 rounded-[6px] px-4 py-2.5 text-[12.5px] text-[#B45309]">
          You are viewing these settings in read-only mode. Contact your organization administrator to make changes.
        </div>
      )}

      <Tabs
        activeTab={tab}
        onChange={(id) => navigate('settings', id)}
        tabs={[
          { id: 'gateway', label: 'SMS Gateway' },
          { id: 'roles', label: 'Roles & Permissions' },
          { id: 'general', label: 'General & Holidays' },
        ]}
      />

      {tab === 'gateway' && <SmsSettings />}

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

            <div className="overflow-x-auto border border-slate-200 rounded-[4px]">
              <table className="w-full text-left border-collapse text-[12.5px]">
                <thead className="bg-[#0e6b6e] text-white">
                  <tr className="divide-x divide-[#0a5457] font-medium">
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Holiday Name</th>
                    {canManageSettings && <th className="py-2.5 px-3 text-right">Remove</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {holidayPagination.paginatedItems.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-6 text-center text-slate-500 text-[12.5px]">
                        No custom holidays added yet.
                      </td>
                    </tr>
                  ) : (
                    holidayPagination.paginatedItems.map((h) => (
                      <tr key={h.id} className="divide-x divide-slate-200 hover:bg-slate-50/80">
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
