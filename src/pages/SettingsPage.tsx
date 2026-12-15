import React from 'react';
import { ShieldCheck } from 'lucide-react';
import {SmsSettings} from './SmsSettings';
import {GeneralHolidaysSettings} from './GeneralHolidaysSettings';
import {LeavePolicySettings} from './LeavePolicySettings';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/ui/PageHeader';
import { Tabs } from '../components/ui/Tabs';
import { RolePermissions, UserRole } from '../types';

type SettingsTab = 'gateway' | 'roles' | 'general' | 'leave';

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
    updateRolePermission,
  } = useApp();

  const tab: SettingsTab =
    activeSubTab === 'roles' || activeSubTab === 'general' || activeSubTab === 'leave'
      ? activeSubTab
      : 'gateway';
  const canManageSettings = currentPermissions.manageUsersAndSettings;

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
          { id: 'leave', label: 'Leave Policies' },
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
      {tab === 'general' && <GeneralHolidaysSettings />}

      {/* 6. LEAVE POLICIES */}
      {tab === 'leave' && <LeavePolicySettings />}
    </div>
  );
};
