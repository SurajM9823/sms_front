import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {CalendarOff, Edit2, Plus, Trash2, Upload} from 'lucide-react';
import {
  EffectiveScheduleResponse,
  HolidayRecord,
  Params,
  WeekdayCode,
  get,
  mutate,
  Directory,
} from '../api/workspace';
import {useAuth} from '../context/AuthContext';
import {useWorkspace} from '../context/WorkspaceContext';
import {useApp} from '../context/AppContext';
import {Button} from '../components/ui/Button';
import {ConfirmDialog} from '../components/ui/ConfirmDialog';
import {Modal} from '../components/ui/Modal';
import {StatusBadge} from '../components/ui/StatusBadge';
import {Field, ToggleSwitch, inputBaseClass} from '../components/ui/FormControls';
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
import {
  CANONICAL_WEEKDAYS,
  formatDateShort,
  legacyWeekdayToCanonical,
  toDateKey,
} from '../utils/formatters';
import {GeneralSettings} from '../types';

interface LegacyCandidate {
  storageKey: string;
  schedule: {
    weekly_off_days: WeekdayCode[];
    daily_report_deadline_enabled: boolean;
    daily_report_deadline_time: string;
    auto_birthday_sms_time: string;
  } | null;
  holidays: {date: string; name: string}[];
}

function readLegacyStorage(userId: number, orgId?: number | null, branchId?: number | null) {
  const key = `sms_workspace_v1:${orgId ?? 'none'}:${branchId ?? 'none'}:${userId}`;
  try {
    if (localStorage.getItem(`${key}:schedule_dismissed`) === 'true') {
      return null;
    }
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {generalSettings?: Partial<GeneralSettings>};
    const gs = parsed?.generalSettings;
    if (!gs || typeof gs !== 'object') return null;

    const weeklyDays = typeof gs.weeklyHolidayDay === 'number'
      ? legacyWeekdayToCanonical(gs.weeklyHolidayDay)
      : [];
    const customHolidays = Array.isArray(gs.customHolidays)
      ? gs.customHolidays
          .filter(
            (h): h is {id: string; date: string; name: string} =>
              Boolean(h && typeof h.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(h.date) && typeof h.name === 'string' && h.name.trim())
          )
          .map(h => ({date: h.date, name: h.name.trim()}))
      : [];

    const hasScheduleData =
      weeklyDays.length > 0 ||
      gs.dailyReportDeadlineEnabled === false ||
      (typeof gs.dailyReportDeadlineTime === 'string' && gs.dailyReportDeadlineTime !== '18:00') ||
      (typeof gs.autoBirthdaySmsTime === 'string' && gs.autoBirthdaySmsTime !== '09:00');

    return {
      key,
      hasScheduleData,
      schedule: {
        weekly_off_days: weeklyDays,
        daily_report_deadline_enabled: gs.dailyReportDeadlineEnabled ?? true,
        daily_report_deadline_time: gs.dailyReportDeadlineTime || '18:00',
        auto_birthday_sms_time: gs.autoBirthdaySmsTime || '09:00',
      },
      customHolidays,
    };
  } catch {
    return null;
  }
}

export const GeneralHolidaysSettings: React.FC = () => {
  const {user} = useAuth();
  const workspace = useWorkspace();
  const {state, pushToast, updateGeneralSettings} = useApp();

  const todayKey = toDateKey();
  const canManageOrg = workspace.data?.permissions.manage_schedule_organization === true;
  const scheduleBranchIds = (workspace.data?.permissions.manage_schedule_branch_ids as number[] | undefined) || [];
  const canManageBranch = scheduleBranchIds.length > 0;
  const managedBranchId = user?.branch && scheduleBranchIds.includes(user.branch.id)
    ? String(user.branch.id)
    : String(scheduleBranchIds[0] || '');
  const canManageAny = canManageOrg || canManageBranch;
  const activeBranches = useMemo(
    () => ((workspace.data?.permissions.manageable_schedule_branches as {id:number;name:string;status:string}[] | undefined) || workspace.data?.branches || []).filter(b => b.status !== 'Inactive'),
    [workspace.data?.branches, workspace.data?.permissions.manageable_schedule_branches]
  );

  // Target scope for schedule form: 'org' or branchId string
  const [scheduleScope, setScheduleScope] = useState<string>(() =>
    canManageOrg ? 'org' : managedBranchId
  );
  useEffect(() => {
    if (!canManageOrg && managedBranchId && !scheduleBranchIds.includes(Number(scheduleScope))) {
      setScheduleScope(managedBranchId);
    }
  }, [canManageOrg, managedBranchId, scheduleScope, scheduleBranchIds]);

  const [scheduleData, setScheduleData] = useState<EffectiveScheduleResponse | null>(null);
  const [scheduleLoading, setScheduleLoading] = useState(true);
  const [scheduleError, setScheduleError] = useState('');
  const [scheduleSuccess, setScheduleSuccess] = useState('');
  const [savingSchedule, setSavingSchedule] = useState(false);

  // Editable schedule form state
  const [weeklyOffDays, setWeeklyOffDays] = useState<WeekdayCode[]>([]);
  const [scheduleActive, setScheduleActive] = useState(true);
  const [deadlineEnabled, setDeadlineEnabled] = useState(true);
  const [deadlineTime, setDeadlineTime] = useState('18:00');
  const [birthdayTime, setBirthdayTime] = useState('09:00');

  // Holiday list filters & CRUD state
  const [holidayFilters, setHolidayFilters] = useState({
    search: '',
    branch: 'all',
    status: 'active',
  });
  const [holidayPage, setHolidayPage] = useState(1);
  const [holidaySize, setHolidaySize] = useState(15);
  const holidayDirectory = useDirectory<HolidayRecord>('holidays', {
    ...holidayFilters,
    page: holidayPage,
    page_size: holidaySize,
  });

  // All server holidays in current user's target scope (for accurate LocalStorage diffing)
  const [scopeHolidays, setScopeHolidays] = useState<HolidayRecord[] | null>(null);
  const [migrationBusy, setMigrationBusy] = useState(false);
  const [migrationError, setMigrationError] = useState('');
  const [migrationDismissed, setMigrationDismissed] = useState(false);

  // Create holiday state
  const [newHolidayDate, setNewHolidayDate] = useState(todayKey);
  const [newHolidayName, setNewHolidayName] = useState('');
  const [newHolidayScope, setNewHolidayScope] = useState<string>(() =>
    canManageOrg ? 'org' : managedBranchId
  );
  useEffect(() => {
    if (canManageOrg && !newHolidayScope) {
      setNewHolidayScope('org');
    } else if (!canManageOrg && managedBranchId && !scheduleBranchIds.includes(Number(newHolidayScope))) {
      setNewHolidayScope(managedBranchId);
    }
  }, [canManageOrg, managedBranchId, newHolidayScope, scheduleBranchIds]);
  const [addingHoliday, setAddingHoliday] = useState(false);
  const [holidayError, setHolidayError] = useState('');

  // Edit / Delete holiday state
  const [editingHoliday, setEditingHoliday] = useState<HolidayRecord | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editName, setEditName] = useState('');
  const [editScope, setEditScope] = useState('org');
  const [editActive, setEditActive] = useState(true);
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingHoliday, setDeletingHoliday] = useState<HolidayRecord | null>(null);
  const [holidayActionBusy, setHolidayActionBusy] = useState(false);

  const loadSchedule = useCallback(async (scopeTarget: string) => {
    setScheduleLoading(true);
    setScheduleError('');
    try {
      const query: Params = scopeTarget && scopeTarget !== 'org' ? {branch: scopeTarget} : {};
      const result = await get<EffectiveScheduleResponse>('schedules/effective', query);
      setScheduleData(result);
      const sourceRecord =
        scopeTarget === 'org'
          ? result.organization_schedule
          : result.branch_schedule ?? {
              ...result.organization_schedule,
              scope: 'branch' as const,
              exists: false,
              is_active: true,
            };
      setWeeklyOffDays(sourceRecord.weekly_off_days || []);
      setScheduleActive(sourceRecord.is_active);
      setDeadlineEnabled(sourceRecord.daily_report_deadline_enabled);
      setDeadlineTime(sourceRecord.daily_report_deadline_time || '18:00');
      setBirthdayTime(sourceRecord.auto_birthday_sms_time || '09:00');
    } catch (e) {
      setScheduleError(message(e));
    } finally {
      setScheduleLoading(false);
    }
  }, []);

  const loadScopeHolidays = useCallback(async () => {
    if (workspace.loading || !workspace.data) return;
    if (!canManageAny) {
      setScopeHolidays([]);
      return;
    }
    setScopeHolidays(null);
    try {
      const targetBranch = canManageOrg ? 'org' : managedBranchId;
      if (!targetBranch) {
        setScopeHolidays([]);
        return;
      }
      const res = await get<Directory<HolidayRecord>>('holidays', {
        branch: targetBranch,
        status: 'all',
        page: 1,
        page_size: 100,
      });
      setScopeHolidays(res.results || []);
    } catch {
      setScopeHolidays(null);
    }
  }, [workspace.loading, workspace.data, canManageAny, canManageOrg, managedBranchId]);

  useEffect(() => {
    void loadSchedule(scheduleScope);
  }, [loadSchedule, scheduleScope]);

  useEffect(() => {
    void loadScopeHolidays();
  }, [loadScopeHolidays]);

  const canEditSelectedScope = useMemo(() => {
    if (!scheduleData) return false;
    if (scheduleScope === 'org') return scheduleData.permissions.can_manage_org;
    return (
      scheduleData.permissions.can_manage_org ||
      (scheduleData.permissions.can_manage_branch &&
        scheduleData.permissions.manageable_branch_ids.includes(Number(scheduleScope)))
    );
  }, [scheduleData, scheduleScope]);

  const canManageHolidayRow = useCallback(
    (row: HolidayRecord) => {
      if (!scheduleData) return false;
      if (row.scope === 'organization') return scheduleData.permissions.can_manage_org;
      return (
        scheduleData.permissions.can_manage_org ||
        (scheduleData.permissions.can_manage_branch &&
          row.branch !== null &&
          scheduleData.permissions.manageable_branch_ids.includes(row.branch.id))
      );
    },
    [scheduleData]
  );

  // Detect unmigrated LocalStorage data (never overwrites existing server records)
  const legacyCandidate = useMemo<LegacyCandidate | null>(() => {
    if (!user || !canManageAny || migrationDismissed || !scheduleData || scopeHolidays === null) {
      return null;
    }
    const local = readLegacyStorage(user.id, user.organization?.id, user.branch?.id);
    if (!local) return null;

    const targetScheduleExists = canManageOrg
      ? scheduleData.organization_schedule.exists
      : Boolean(scheduleData.branch_schedule?.exists);

    const scheduleToImport =
      local.hasScheduleData && !targetScheduleExists ? local.schedule : null;

    const existingDates = new Set(scopeHolidays.map(h => h.date));
    const holidaysToImport = local.customHolidays.filter(h => !existingDates.has(h.date));

    if (!scheduleToImport && holidaysToImport.length === 0) return null;
    return {
      storageKey: local.key,
      schedule: scheduleToImport,
      holidays: holidaysToImport,
    };
  }, [user, canManageAny, migrationDismissed, scheduleData, scopeHolidays, canManageOrg]);

  const handleImportLegacy = async () => {
    if (!legacyCandidate || migrationBusy) return;
    setMigrationBusy(true);
    setMigrationError('');
    try {
      const response = await mutate<{
        schedule_imported: boolean;
        schedule_skipped: boolean;
        imported_holidays: number;
        skipped_holidays: number;
      }>('schedules/import-local', {
        ...(legacyCandidate.schedule ? {schedule: legacyCandidate.schedule} : {}),
        holidays: legacyCandidate.holidays,
      });

      // Re-fetch from server and verify imported records before cleaning up LocalStorage
      const targetBranch = canManageOrg ? 'org' : managedBranchId;
      const [verifiedSchedule, verifiedHolidays] = await Promise.all([
        get<EffectiveScheduleResponse>(
          'schedules/effective',
          targetBranch && targetBranch !== 'org' ? {branch: targetBranch} : {}
        ),
        get<Directory<HolidayRecord>>('holidays', {
          branch: targetBranch || 'org',
          status: 'all',
          page: 1,
          page_size: 100,
        }),
      ]);

      const serverDates = new Set((verifiedHolidays.results || []).map(h => h.date));
      const allHolidaysVerified = legacyCandidate.holidays.every(h => serverDates.has(h.date));
      const scheduleVerified =
        !response.schedule_imported ||
        (canManageOrg
          ? verifiedSchedule.organization_schedule.exists
          : Boolean(verifiedSchedule.branch_schedule?.exists));

      if (!allHolidaysVerified || !scheduleVerified) {
        throw new Error('Server verification could not confirm all imported records. Local settings were preserved.');
      }

      // Clean only the migrated holiday/weekly-off legacy values after verification
      try {
        const raw = localStorage.getItem(legacyCandidate.storageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as {generalSettings?: Partial<GeneralSettings>};
          if (parsed && parsed.generalSettings) {
            parsed.generalSettings.weeklyHolidayDay = -1;
            parsed.generalSettings.customHolidays = [];
            localStorage.setItem(legacyCandidate.storageKey, JSON.stringify(parsed));
          }
        }
      } catch {
        // Ignore storage write errors
      }
      updateGeneralSettings({weeklyHolidayDay: -1, customHolidays: []});
      await loadSchedule(scheduleScope);
      await loadScopeHolidays();
      holidayDirectory.reload();
      pushToast(
        'Browser settings imported',
        'success',
        `${response.imported_holidays} holiday(s) imported${response.schedule_imported ? ' and schedule saved' : ''}.`
      );
    } catch (e) {
      setMigrationError(message(e));
    } finally {
      setMigrationBusy(false);
    }
  };

  const handleDismissLegacy = () => {
    if (!legacyCandidate) return;
    try {
      localStorage.setItem(`${legacyCandidate.storageKey}:schedule_dismissed`, 'true');
    } catch {
      // Ignore storage errors
    }
    setMigrationDismissed(true);
  };

  const toggleWeekday = (code: WeekdayCode) => {
    setWeeklyOffDays(prev =>
      prev.includes(code) ? prev.filter(item => item !== code) : [...prev, code]
    );
    setScheduleSuccess('');
  };

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditSelectedScope || savingSchedule) return;
    setSavingSchedule(true);
    setScheduleError('');
    setScheduleSuccess('');
    try {
      await mutate('schedules', {
        branch: scheduleScope === 'org' ? null : Number(scheduleScope),
        weekly_off_days: weeklyOffDays,
        is_active: scheduleActive,
        daily_report_deadline_enabled: deadlineEnabled,
        daily_report_deadline_time: deadlineTime,
        auto_birthday_sms_time: birthdayTime,
      }, 'PATCH');
      await loadSchedule(scheduleScope);
      setScheduleSuccess('Work schedule settings saved.');
      pushToast('Work schedule saved', 'success');
    } catch (err) {
      setScheduleError(message(err));
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addingHoliday) return;
    if (!newHolidayDate || !newHolidayName.trim()) {
      setHolidayError('Select a date and enter the holiday name.');
      return;
    }
    setAddingHoliday(true);
    setHolidayError('');
    try {
      await mutate('holidays', {
        date: newHolidayDate,
        name: newHolidayName.trim(),
        branch: !canManageOrg && managedBranchId
          ? Number(managedBranchId)
          : !newHolidayScope || newHolidayScope === 'org'
            ? null
            : Number(newHolidayScope),
        is_active: true,
      });
      setNewHolidayName('');
      holidayDirectory.reload();
      await loadScopeHolidays();
      await loadSchedule(scheduleScope);
      pushToast('Holiday added', 'success', `${newHolidayName.trim()} (${formatDateShort(newHolidayDate)})`);
    } catch (err) {
      setHolidayError(message(err));
    } finally {
      setAddingHoliday(false);
    }
  };

  const openEditHoliday = (row: HolidayRecord) => {
    setEditingHoliday(row);
    setEditDate(row.date);
    setEditName(row.name);
    setEditScope(row.branch ? String(row.branch.id) : 'org');
    setEditActive(row.is_active);
    setEditError('');
  };

  const handleSaveEditHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingHoliday || savingEdit) return;
    if (!editDate || !editName.trim()) {
      setEditError('Date and holiday name are required.');
      return;
    }
    setSavingEdit(true);
    setEditError('');
    try {
      await mutate(
        `holidays/${editingHoliday.id}`,
        {
          date: editDate,
          name: editName.trim(),
          ...(canManageOrg ? {branch: editScope === 'org' ? null : Number(editScope)} : {}),
          is_active: editActive,
        },
        'PATCH'
      );
      setEditingHoliday(null);
      holidayDirectory.reload();
      await loadScopeHolidays();
      await loadSchedule(scheduleScope);
      pushToast('Holiday updated', 'success');
    } catch (err) {
      setEditError(message(err));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleHolidayActive = async (row: HolidayRecord) => {
    if (holidayActionBusy) return;
    setHolidayActionBusy(true);
    setHolidayError('');
    try {
      await mutate(`holidays/${row.id}`, {is_active: !row.is_active}, 'PATCH');
      holidayDirectory.reload();
      await loadScopeHolidays();
      await loadSchedule(scheduleScope);
      pushToast(row.is_active ? 'Holiday deactivated' : 'Holiday activated', 'info');
    } catch (err) {
      setHolidayError(message(err));
    } finally {
      setHolidayActionBusy(false);
    }
  };

  const handleConfirmDeleteHoliday = async () => {
    if (!deletingHoliday || holidayActionBusy) return;
    setHolidayActionBusy(true);
    setHolidayError('');
    try {
      await mutate(`holidays/${deletingHoliday.id}`, {}, 'DELETE');
      setDeletingHoliday(null);
      holidayDirectory.reload();
      await loadScopeHolidays();
      await loadSchedule(scheduleScope);
      pushToast('Holiday removed', 'info');
    } catch (err) {
      setHolidayError(message(err));
    } finally {
      setHolidayActionBusy(false);
    }
  };

  const todayStatus = scheduleData?.today_status;
  const effective = scheduleData?.effective;
  const effectiveDayLabels = (effective?.weekly_off_days || [])
    .map(code => CANONICAL_WEEKDAYS.find(w => w.code === code)?.label || code)
    .join(', ');

  return (
    <div className="space-y-4">
      {legacyCandidate && (
        <div className="bg-blue-50 border border-blue-200 rounded-[6px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-[13.5px] font-semibold text-[#1E3A8A]">
              Saved browser schedule &amp; holidays detected
            </h3>
            <p className="text-[12.5px] text-slate-700">
              Found local browser settings not yet stored on the server
              {legacyCandidate.schedule ? ' (weekly off configuration' : ''}
              {legacyCandidate.schedule && legacyCandidate.holidays.length ? ' and ' : ''}
              {legacyCandidate.holidays.length
                ? `${legacyCandidate.schedule ? '' : ' ('}${legacyCandidate.holidays.length} custom holiday${legacyCandidate.holidays.length === 1 ? '' : 's'}`
                : ''}
              ). Importing will never overwrite existing server records.
            </p>
            <Notice error={migrationError} />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              size="sm"
              variant="primary"
              icon={<Upload className="w-3.5 h-3.5" />}
              disabled={migrationBusy}
              onClick={() => void handleImportLegacy()}
            >
              {migrationBusy ? 'Importing...' : 'Import to Server'}
            </Button>
            <Button size="sm" variant="secondary" disabled={migrationBusy} onClick={handleDismissLegacy}>
              Dismiss
            </Button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Work Schedule & Operations Rules */}
        <div className="lg:col-span-5 space-y-4">
          <form
            onSubmit={handleSaveGeneral}
            className="bg-white border border-slate-200 rounded-[6px] p-5 space-y-4"
          >
            <div className="border-b border-slate-100 pb-2.5 flex items-center justify-between gap-2">
              <h2 className="text-[14px] font-semibold text-[#0F172A]">
                Operations &amp; Schedule Rules
              </h2>
              {scheduleData?.effective && (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-[4px] bg-slate-100 text-slate-700">
                  {effective?.source === 'branch'
                    ? 'Branch Override'
                    : effective?.source === 'organization'
                      ? 'Organization Default'
                      : 'Not Configured'}
                </span>
              )}
            </div>

            <Notice error={scheduleError} />
            {scheduleSuccess && (
              <p role="status" className="p-2.5 rounded bg-emerald-50 text-[#15803D] text-[12.5px]">
                {scheduleSuccess}
              </p>
            )}

            {/* Effective schedule summary */}
            <div className="rounded-[4px] border border-slate-200 bg-slate-50/70 p-3 text-[12px] space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-[#0F172A]">Effective Weekly Offs:</span>
                <span className="text-slate-700 font-medium">
                  {scheduleLoading ? 'Loading...' : effectiveDayLabels || 'None'}
                </span>
              </div>
              {effective?.updated_at && (
                <div className="text-[11px] text-slate-500">
                  Last updated {new Date(effective.updated_at).toLocaleString()}
                  {effective.updated_by ? ` by ${effective.updated_by.name}` : ''}
                </div>
              )}
            </div>

            {canManageOrg ? (
              <Field label="Schedule Scope">
                <select
                  aria-label="Schedule Scope"
                  value={scheduleScope}
                  onChange={e => {
                    setScheduleScope(e.target.value);
                    setScheduleSuccess('');
                  }}
                  className={inputBaseClass}
                >
                  <option value="org">Organization Default (All Branches)</option>
                  {activeBranches.map(b => (
                    <option key={b.id} value={String(b.id)}>
                      Branch Override: {b.name}
                    </option>
                  ))}
                </select>
              </Field>
            ) : (
              <div className="text-[12px] text-slate-600">
                <span className="font-medium text-slate-800">Schedule Scope:</span>{' '}
                {user?.branch?.name || 'Organization'}
                {scheduleScope !== 'org' && !scheduleData?.branch_schedule?.exists && (
                  <span className="ml-1.5 text-slate-500">(Inheriting Organization Default)</span>
                )}
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[12.5px] font-medium text-[#0F172A]">
                  Weekly Off Days
                </span>
                <span className="text-[11px] text-slate-500">Canonical weekdays</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {CANONICAL_WEEKDAYS.map(day => {
                  const checked = weeklyOffDays.includes(day.code);
                  return (
                    <label
                      key={day.code}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-[4px] border text-[12px] ${
                        checked
                          ? 'border-[#1E3A8A] bg-blue-50/70 text-[#1E3A8A] font-medium'
                          : 'border-slate-200 bg-white text-slate-700'
                      } ${!canEditSelectedScope ? 'opacity-60' : 'cursor-pointer'}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!canEditSelectedScope || savingSchedule}
                        onChange={() => toggleWeekday(day.code)}
                        className="rounded border-slate-300 text-[#1E3A8A] focus:ring-[#1E3A8A]"
                      />
                      <span>{day.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[13px] font-medium text-[#0F172A]">
                  {scheduleScope === 'org' ? 'Schedule Configuration Active' : 'Branch Override Active'}
                </div>
                <div className="text-[12px] text-slate-600">
                  {scheduleScope === 'org'
                    ? 'Applies weekly off rules across branches without an override.'
                    : 'Disable to fall back to the Organization Default schedule.'}
                </div>
              </div>
              <ToggleSwitch
                checked={scheduleActive}
                disabled={!canEditSelectedScope || savingSchedule}
                ariaLabel="Toggle schedule active"
                onChange={value => {
                  setScheduleActive(value);
                  setScheduleSuccess('');
                }}
              />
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
                disabled={!canEditSelectedScope || savingSchedule}
                ariaLabel="Enable daily report deadline alerts"
                onChange={value => {
                  setDeadlineEnabled(value);
                  setScheduleSuccess('');
                }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Daily Report Deadline Time">
                <input
                  type="time"
                  value={deadlineTime}
                  disabled={!canEditSelectedScope || !deadlineEnabled || savingSchedule}
                  onChange={e => {
                    setDeadlineTime(e.target.value);
                    setScheduleSuccess('');
                  }}
                  className={inputBaseClass}
                />
              </Field>
              <Field label="Auto Birthday SMS Time">
                <input
                  type="time"
                  value={birthdayTime}
                  disabled={!canEditSelectedScope || savingSchedule}
                  onChange={e => {
                    setBirthdayTime(e.target.value);
                    setScheduleSuccess('');
                  }}
                  className={inputBaseClass}
                />
              </Field>
            </div>

            <Field label="Display Currency">
              <input
                type="text"
                value={state.generalSettings.currency}
                disabled
                className={inputBaseClass}
              />
            </Field>

            <div className="pt-2 border-t border-slate-100 flex justify-end">
              <Button
                type="submit"
                variant="primary"
                disabled={!canEditSelectedScope || savingSchedule}
              >
                {savingSchedule ? 'Saving...' : 'Save General Settings'}
              </Button>
            </div>
          </form>
        </div>

        {/* Public & Custom Holidays Manager */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-[6px] overflow-hidden h-fit">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarOff className="w-4 h-4 text-[#1E3A8A]" />
              <div>
                <h2 className="text-[14px] font-semibold text-[#0F172A]">
                  Public &amp; Custom Holidays
                </h2>
                <p className="text-[11.5px] text-slate-500">
                  Missing daily report alerts are excluded on weekly offs and active holidays.
                </p>
              </div>
            </div>
            <span
              className={`text-[11.5px] font-medium px-2 py-0.5 rounded-[4px] ${
                todayStatus && !todayStatus.is_working_day
                  ? 'bg-blue-50 text-[#1E3A8A]'
                  : 'bg-emerald-50 text-[#15803D]'
              }`}
            >
              {todayStatus ? `Today: ${todayStatus.reason}` : 'Today: Working Day'}
            </span>
          </div>

          {canManageAny && (
            <form
              onSubmit={handleAddHoliday}
              className="p-4 border-b border-slate-100 bg-slate-50/60 space-y-2.5"
            >
              <Notice error={holidayError} />
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                <div className="sm:col-span-3">
                  <Field label="Holiday Date" required>
                    <input
                      type="date"
                      aria-label="Holiday Date"
                      value={newHolidayDate}
                      disabled={addingHoliday}
                      onChange={e => setNewHolidayDate(e.target.value)}
                      className={inputBaseClass}
                    />
                  </Field>
                </div>
                <div className="sm:col-span-4">
                  <Field label="Holiday Name" required>
                    <input
                      type="text"
                      aria-label="Holiday Name"
                      value={newHolidayName}
                      disabled={addingHoliday}
                      maxLength={150}
                      onChange={e => setNewHolidayName(e.target.value)}
                      placeholder="e.g., Dashain, Democracy Day"
                      className={inputBaseClass}
                    />
                  </Field>
                </div>
                <div className="sm:col-span-3">
                  <Field label="Applies To" required>
                    {canManageOrg ? (
                      <select
                        aria-label="Applies To"
                        value={newHolidayScope}
                        disabled={addingHoliday}
                        onChange={e => setNewHolidayScope(e.target.value)}
                        className={inputBaseClass}
                      >
                        <option value="org">Organization-wide</option>
                        {activeBranches.map(b => (
                          <option key={b.id} value={String(b.id)}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        aria-label="Applies To"
                        value={user?.branch?.name || 'Assigned Branch'}
                        disabled
                        className={inputBaseClass}
                      />
                    )}
                  </Field>
                </div>
                <div className="sm:col-span-2">
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={addingHoliday}
                    icon={<Plus className="w-3.5 h-3.5" />}
                    className="w-full h-10"
                  >
                    {addingHoliday ? 'Adding...' : 'Add Holiday'}
                  </Button>
                </div>
              </div>
            </form>
          )}

          <div className="p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <ExportActions
                path="holidays"
                query={holidayFilters}
                disabled={holidayDirectory.loading}
              />
            </div>

            <FilterCard
              summary={
                <span>
                  <strong className="font-semibold text-[#0F172A]">Total Holidays:</strong>{' '}
                  {holidayDirectory.data.count}
                </span>
              }
            >
              <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
                <span className="whitespace-nowrap font-medium text-slate-600">Search:</span>
                <input
                  aria-label="Search holidays"
                  className={filterControlClass}
                  value={holidayFilters.search}
                  onChange={e => {
                    setHolidayFilters(prev => ({...prev, search: e.target.value}));
                    setHolidayPage(1);
                  }}
                />
              </label>
              <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
                <span className="whitespace-nowrap font-medium text-slate-600">Scope:</span>
                <select
                  aria-label="Holiday scope filter"
                  className={filterControlClass}
                  value={holidayFilters.branch}
                  onChange={e => {
                    setHolidayFilters(prev => ({...prev, branch: e.target.value}));
                    setHolidayPage(1);
                  }}
                >
                  <option value="all">All visible</option>
                  <option value="org">Organization-wide</option>
                  {(workspace.data?.branches || []).map(b => (
                    <option key={b.id} value={String(b.id)}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
                <span className="whitespace-nowrap font-medium text-slate-600">Status:</span>
                <select
                  aria-label="Holiday status filter"
                  className={filterControlClass}
                  value={holidayFilters.status}
                  onChange={e => {
                    setHolidayFilters(prev => ({...prev, status: e.target.value}));
                    setHolidayPage(1);
                  }}
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="all">All</option>
                </select>
              </label>
            </FilterCard>

            <LiveTable
              rows={holidayDirectory.data.results}
              loading={holidayDirectory.loading}
              error={holidayDirectory.error}
              columns={[
                {
                  label: 'Date',
                  cell: row => (
                    <span className="tabular-nums whitespace-nowrap text-slate-700">
                      {formatDateShort(row.date)}
                    </span>
                  ),
                },
                {
                  label: 'Holiday Name',
                  cell: row => <span className="font-medium text-[#0F172A]">{row.name}</span>,
                },
                {
                  label: 'Applies To',
                  cell: row => (
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-[4px] text-[11.5px] font-medium ${
                        row.scope === 'organization'
                          ? 'bg-blue-50 text-[#1E3A8A]'
                          : 'bg-teal-50 text-[#0e6b6e]'
                      }`}
                    >
                      {row.scope === 'organization' ? 'Organization-wide' : row.branch?.name}
                    </span>
                  ),
                },
                {
                  label: 'Status',
                  cell: row => <StatusBadge status={row.is_active ? 'Active' : 'Inactive'} />,
                },
                ...(canManageAny
                  ? [
                      {
                        label: 'Actions',
                        cell: (row: HolidayRecord) =>
                          canManageHolidayRow(row) ? (
                            <div className="flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                aria-label={`Edit ${row.name}`}
                                icon={<Edit2 className="w-3.5 h-3.5" />}
                                onClick={() => openEditHoliday(row)}
                              />
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={holidayActionBusy}
                                onClick={() => void handleToggleHolidayActive(row)}
                              >
                                {row.is_active ? 'Deactivate' : 'Activate'}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                aria-label={`Remove ${row.name}`}
                                disabled={holidayActionBusy}
                                icon={<Trash2 className="w-3.5 h-3.5 text-[#B91C1C]" />}
                                onClick={() => setDeletingHoliday(row)}
                              />
                            </div>
                          ) : (
                            <span className="text-[11.5px] text-slate-400">Read-only</span>
                          ),
                      },
                    ]
                  : []),
              ]}
            />

            <ServerPagination
              data={holidayDirectory.data}
              setPage={setHolidayPage}
              setSize={value => {
                setHolidaySize(value);
                setHolidayPage(1);
              }}
            />
          </div>
        </div>
      </div>

      {/* Edit Holiday Modal */}
      <Modal
        open={Boolean(editingHoliday)}
        onClose={() => !savingEdit && setEditingHoliday(null)}
        title="Edit Holiday"
      >
        <form onSubmit={handleSaveEditHoliday} className="space-y-4">
          <Notice error={editError} />
          <Field label="Holiday Date" required>
            <input
              type="date"
              aria-label="Holiday Date"
              value={editDate}
              disabled={savingEdit}
              onChange={e => setEditDate(e.target.value)}
              className={inputBaseClass}
            />
          </Field>
          <Field label="Holiday Name" required>
            <input
              type="text"
              aria-label="Holiday Name"
              value={editName}
              maxLength={150}
              disabled={savingEdit}
              onChange={e => setEditName(e.target.value)}
              className={inputBaseClass}
            />
          </Field>
          {canManageOrg && (
            <Field label="Applies To" required>
              <select
                aria-label="Edit Applies To"
                value={editScope}
                disabled={savingEdit}
                onChange={e => setEditScope(e.target.value)}
                className={inputBaseClass}
              >
                <option value="org">Organization-wide (All branches)</option>
                {activeBranches.map(b => (
                  <option key={b.id} value={String(b.id)}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-[13px] font-medium text-[#0F172A]">Holiday Active</span>
            <ToggleSwitch
              checked={editActive}
              disabled={savingEdit}
              ariaLabel="Toggle holiday active"
              onChange={setEditActive}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <Button
              variant="secondary"
              size="sm"
              disabled={savingEdit}
              onClick={() => setEditingHoliday(null)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={savingEdit}>
              {savingEdit ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingHoliday)}
        title="Remove Holiday"
        message={`Remove "${deletingHoliday?.name || ''}" (${formatDateShort(deletingHoliday?.date || '')})? This action cannot be undone.`}
        confirmLabel="Remove Holiday"
        onConfirm={() => void handleConfirmDeleteHoliday()}
        onCancel={() => !holidayActionBusy && setDeletingHoliday(null)}
      />
    </div>
  );
};
