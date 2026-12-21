import React, {useEffect, useState} from 'react';
import {SmsSettings} from './SmsSettings';
import {GeneralHolidaysSettings} from './GeneralHolidaysSettings';
import {LeavePolicySettings} from './LeavePolicySettings';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/ui/PageHeader';
import { Tabs } from '../components/ui/Tabs';
import {useAuth} from '../context/AuthContext';
import {useWorkspace} from '../context/WorkspaceContext';
import {get, mutate, ORGANIZATION_ACCESS_PERMISSIONS, OrganizationAccessResponse, OrganizationPermissionGrant} from '../api/workspace';
import {SearchSelect} from '../components/ui/SearchSelect';

type SettingsTab = 'gateway' | 'roles' | 'general' | 'leave';

const OrganizationPermissionGrants: React.FC = () => {
  const {user} = useAuth();
  const workspace = useWorkspace();
  const organizationId = user?.organization?.id;
  const [userId, setUserId] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [userOptions, setUserOptions] = useState<{id: number; username: string; name: string; email: string}[]>([]);
  const [permission, setPermission] = useState('view_organization');
  const [branch, setBranch] = useState('');
  const [grants, setGrants] = useState<OrganizationPermissionGrant[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const accessPermissions = workspace.data?.permissions;
  const canManageAccess = accessPermissions?.manage_access === true;
  const isOwner = accessPermissions?.is_owner === true;
  const manageableBranchIds = (accessPermissions?.manageable_access_branch_ids as number[] | undefined) || [];
  const delegableByBranch = (accessPermissions?.delegable_permissions_by_branch as Record<string, string[]> | undefined) || {};
  const permissionChoices = isOwner
    ? ORGANIZATION_ACCESS_PERMISSIONS
    : ORGANIZATION_ACCESS_PERMISSIONS.filter(([value]) => !!branch && (delegableByBranch[branch] || []).includes(value));
  const branchChoices = (accessPermissions?.manageable_access_branches as {id: number; name: string; status?: string}[] | undefined) ||
    (workspace.data?.branches || []).filter((item) => isOwner || manageableBranchIds.includes(item.id));

  useEffect(() => {
    if (!organizationId || !canManageAccess) {setGrants([]); return;}
    const controller = new AbortController();
    get<OrganizationAccessResponse>(`organizations/${organizationId}/access`, {}, controller.signal)
      .then((data) => {setGrants(data.permissions); setError('');})
      .catch((err) => {if (!controller.signal.aborted) setError(err.message);});
    return () => controller.abort();
  }, [organizationId, revision, canManageAccess]);

  useEffect(() => {
    if (!organizationId || userSearch.trim().length < 2) {setUserOptions([]); return;}
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      get<{results: typeof userOptions}>(`organizations/${organizationId}/access/users`, {q: userSearch.trim()}, controller.signal)
        .then((data) => setUserOptions(data.results))
        .catch((err) => {if (!controller.signal.aborted) setError(err.message);});
    }, 250);
    return () => {window.clearTimeout(timer); controller.abort();};
  }, [organizationId, userSearch]);

  async function grant(event: React.FormEvent) {
    event.preventDefault();
    if (!organizationId) return;
    setBusy(true); setError('');
    try {
      await mutate(`organizations/${organizationId}/access`, {
        action: 'permission', user: Number(userId), permission,
        ...(branch ? {branch: Number(branch)} : {}),
      });
      setUserId(''); setUserSearch(''); setUserOptions([]); setBranch(''); setRevision((value) => value + 1);
    } catch (err) {setError((err as Error).message);}
    finally {setBusy(false);}
  }

  async function revoke(row: OrganizationPermissionGrant) {
    if (!organizationId) return;
    setBusy(true); setError('');
    try {
      await mutate(`organizations/${organizationId}/access`, {
        action: 'permission', id: row.id, user: row.user_id,
      }, 'DELETE');
      setRevision((value) => value + 1);
    } catch (err) {setError((err as Error).message);}
    finally {setBusy(false);}
  }

  return <div className="space-y-4">
    <div className="rounded border border-slate-200 bg-white p-4 space-y-2">
      <h3 className="font-semibold text-sm">Organization roles</h3>
      <p className="text-xs text-slate-600">Roles classify accounts. In this application, access permissions are granted to users separately and can be limited to an organization or a branch.</p>
      <div className="flex flex-wrap gap-2">{(workspace.data?.roles || []).map((role) => <span key={role.id} className="rounded bg-slate-100 px-2 py-1 text-xs">{role.name}{role.can_manage_users ? ' · can manage employees' : ''}</span>)}</div>
    </div>
    <div className="rounded border border-slate-200 bg-white p-4 space-y-3">
      <div><h3 className="font-semibold text-sm">Scoped user permissions</h3><p className="text-xs text-slate-600">Each row grants one permission to one user at organization or branch scope.</p></div>
      {!organizationId && <p className="text-sm text-slate-600">Select an organization to manage its permissions.</p>}
      {organizationId && !canManageAccess && <p className="text-sm text-slate-600">You can view this section, but you do not have permission to manage access.</p>}
      {organizationId && canManageAccess && <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end" onSubmit={grant}>
        <SearchSelect label="User" required value={userId} onChange={setUserId} onSearchChange={setUserSearch} options={userOptions.map((item) => ({id: item.id, name: `${item.name} (@${item.username})`, detail: item.email}))} />
        <label className="block text-xs">Permission<select aria-label="Organization permission" required value={permissionChoices.some(([value]) => value === permission) ? permission : ''} onChange={(event) => setPermission(event.target.value)} className="mt-1 block w-full rounded border border-slate-300 p-2 text-sm"><option value="" disabled>Choose permission</option>{permissionChoices.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label className="block text-xs">Scope<select aria-label="Permission scope" value={branch} onChange={(event) => setBranch(event.target.value)} className="mt-1 block w-full rounded border border-slate-300 p-2 text-sm" required={!isOwner}><option value="" disabled={!isOwner}>{isOwner ? 'Entire organization' : 'Choose a branch'}</option>{branchChoices.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <button type="submit" disabled={busy || !userId || !permissionChoices.some(([value]) => value === permission) || (!isOwner && !branch)} className="rounded bg-[#1E3A8A] px-3 py-2 text-sm text-white disabled:opacity-50">Grant permission</button>
      </form>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="divide-y divide-slate-100">{grants.map((row) => <div key={row.id} className="flex items-center justify-between gap-3 py-2 text-sm"><span>{row.user__username} · {ORGANIZATION_ACCESS_PERMISSIONS.find(([value]) => value === row.permission)?.[1] || row.permission} · {row.branch_id ? workspace.data?.branches.find((item) => item.id === row.branch_id)?.name || `Branch #${row.branch_id}` : 'Organization'}</span>{canManageAccess && (isOwner || row.branch_id !== null) && <button type="button" disabled={busy} onClick={() => void revoke(row)} className="text-red-700 underline">Remove</button>}</div>)}{organizationId && !grants.length && !error && canManageAccess && <p className="py-2 text-sm text-slate-500">No permission grants found.</p>}</div>
    </div>
  </div>;
};

export const SettingsPage: React.FC = () => {
  const {activeSubTab, navigate, currentPermissions} = useApp();

  const tab: SettingsTab =
    activeSubTab === 'roles' || activeSubTab === 'general' || activeSubTab === 'leave'
      ? activeSubTab
      : 'gateway';
  const canManageSettings = tab === 'roles'
    ? currentPermissions.manageAccess
    : tab === 'general'
      ? currentPermissions.manageSchedule
      : tab === 'leave'
        ? currentPermissions.manageLeave
        : currentPermissions.configureSmsAutomation;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Settings"
        description="Configure SMS, organization access, and holiday schedules. Access permissions are assigned directly to users at organization or branch scope."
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

      {tab === 'gateway' && canManageSettings && <SmsSettings />}

      {/* Roles describe account classification; scoped permissions are explicit user grants. */}
      {tab === 'roles' && <OrganizationPermissionGrants />}

      {/* 5. GENERAL & HOLIDAY SETTINGS */}
      {tab === 'general' && canManageSettings && <GeneralHolidaysSettings />}

      {/* 6. LEAVE POLICIES */}
      {tab === 'leave' && canManageSettings && <LeavePolicySettings />}
    </div>
  );
};
