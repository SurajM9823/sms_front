// @vitest-environment jsdom
import React from 'react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import App from './App';
import type {AuthUser} from './api/auth';
import type {HolidayRecord, WorkScheduleRecord} from './api/workspace';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {status, headers: {'Content-Type': 'application/json'}});

let currentUser: AuthUser;
let bootstrapPerms: {manage_branches: boolean; manage_employees: boolean; view_all_branches: boolean};
let orgSchedule: WorkScheduleRecord;
let branchSchedule: WorkScheduleRecord | null;
let holidaysList: HolidayRecord[];
let requests: {path: string; method: string; body: Record<string, unknown>}[];

const branches = [
  {id: 1, name: 'Kathmandu Main', status: 'Active'},
  {id: 2, name: 'Pokhara Branch', status: 'Active'},
];

beforeEach(() => {
  window.history.replaceState(null, '', '/settings/general');
  localStorage.clear();
  requests = [];
  currentUser = {
    id: 7,
    username: 'owner',
    first_name: 'Org',
    last_name: 'Owner',
    email: '',
    user_type: 'organization_owner',
    is_employee: false,
    branch: null,
    organization: {id: 1, name: 'Everest Ops'},
    employee: null,
    role: null,
  };
  bootstrapPerms = {manage_branches: true, manage_employees: true, view_all_branches: true};
  orgSchedule = {
    id: 10,
    scope: 'organization',
    branch: null,
    weekly_off_days: ['sat'],
    daily_report_deadline_enabled: true,
    daily_report_deadline_time: '18:00',
    auto_birthday_sms_time: '09:00',
    is_active: true,
    exists: true,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    updated_by: {id: 7, name: 'Org Owner', username: 'owner'},
  };
  branchSchedule = null;
  holidaysList = [
    {
      id: 101,
      scope: 'organization',
      scope_label: 'All branches (Organization-wide)',
      branch: null,
      date: '2026-10-20',
      name: 'Dashain Tika',
      is_active: true,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
      created_by: {id: 7, name: 'Org Owner', username: 'owner'},
      updated_by: {id: 7, name: 'Org Owner', username: 'owner'},
    },
    {
      id: 102,
      scope: 'branch',
      scope_label: 'Kathmandu Main',
      branch: {id: 1, name: 'Kathmandu Main'},
      date: '2026-11-05',
      name: 'Kathmandu Jatra',
      is_active: true,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
      created_by: {id: 7, name: 'Org Owner', username: 'owner'},
      updated_by: {id: 7, name: 'Org Owner', username: 'owner'},
    },
  ];

  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, options?: RequestInit) => {
      const requestUrl = new URL(String(input), 'http://localhost');
      const path = requestUrl.pathname;
      const method = options?.method || 'GET';
      const body = options?.body ? JSON.parse(String(options.body)) : {};
      requests.push({path, method, body});

      if (path === '/api/auth/me/') return json({user: currentUser});
      if (path === '/api/auth/csrf/') return json({csrfToken: 'csrf-token'});
      if (path === '/api/workspace/bootstrap/') {
        return json({
          permissions: bootstrapPerms,
          branches,
          employees: [],
          roles: [],
          designations: [],
        });
      }
      if (path === '/api/workspace/schedules/effective/') {
        const requestedBranch = requestUrl.searchParams.get('branch');
        const effectiveRow =
          requestedBranch && branchSchedule && branchSchedule.is_active ? branchSchedule : orgSchedule;
        return json({
          effective: {
            source:
              requestedBranch && branchSchedule && branchSchedule.is_active
                ? 'branch'
                : orgSchedule.exists && orgSchedule.is_active
                  ? 'organization'
                  : 'default',
            branch: requestedBranch ? branches.find(b => String(b.id) === requestedBranch) || null : null,
            weekly_off_days: effectiveRow.is_active ? effectiveRow.weekly_off_days : [],
            is_active: effectiveRow.is_active,
            daily_report_deadline_enabled: effectiveRow.daily_report_deadline_enabled,
            daily_report_deadline_time: effectiveRow.daily_report_deadline_time,
            auto_birthday_sms_time: effectiveRow.auto_birthday_sms_time,
            updated_at: effectiveRow.updated_at,
            updated_by: effectiveRow.updated_by,
          },
          organization_schedule: orgSchedule,
          branch_schedule: requestedBranch ? branchSchedule : null,
          branch_schedules: branchSchedule ? [branchSchedule] : [],
          today_status: {
            date: '2026-12-13',
            weekday_code: 'sun',
            weekday_label: 'Sunday',
            is_working_day: true,
            is_holiday: false,
            is_weekly_off: false,
            holiday: null,
            reason: 'Working day',
          },
          permissions: {
            can_manage_org: bootstrapPerms.manage_branches,
            can_manage_branch: bootstrapPerms.manage_employees,
            manageable_branch_ids: bootstrapPerms.manage_employees
              ? currentUser.branch
                ? [currentUser.branch.id]
                : branches.map(b => b.id)
              : [],
          },
          weekdays: [
            {code: 'sun', label: 'Sunday'},
            {code: 'mon', label: 'Monday'},
            {code: 'tue', label: 'Tuesday'},
            {code: 'wed', label: 'Wednesday'},
            {code: 'thu', label: 'Thursday'},
            {code: 'fri', label: 'Friday'},
            {code: 'sat', label: 'Saturday'},
          ],
        });
      }
      if (path === '/api/workspace/schedules/' && method === 'PATCH') {
        const target = body.branch ? 'branch' : 'organization';
        if (target === 'organization') {
          orgSchedule = {
            ...orgSchedule,
            exists: true,
            weekly_off_days: body.weekly_off_days ?? orgSchedule.weekly_off_days,
            is_active: body.is_active ?? orgSchedule.is_active,
            daily_report_deadline_enabled:
              body.daily_report_deadline_enabled ?? orgSchedule.daily_report_deadline_enabled,
            daily_report_deadline_time:
              body.daily_report_deadline_time ?? orgSchedule.daily_report_deadline_time,
            auto_birthday_sms_time:
              body.auto_birthday_sms_time ?? orgSchedule.auto_birthday_sms_time,
          };
          return json({schedule: orgSchedule});
        }
        const bObj = branches.find(b => b.id === body.branch)!;
        branchSchedule = {
          ...(branchSchedule || orgSchedule),
          id: 11,
          scope: 'branch',
          branch: bObj,
          exists: true,
          weekly_off_days: body.weekly_off_days ?? [],
          is_active: body.is_active ?? true,
        };
        return json({schedule: branchSchedule});
      }
      if (path === '/api/workspace/schedules/import-local/' && method === 'POST') {
        let scheduleImported = false;
        let scheduleSkipped = false;
        if (body.schedule) {
          if (orgSchedule.exists) scheduleSkipped = true;
          else {
            orgSchedule = {...orgSchedule, ...body.schedule, exists: true};
            scheduleImported = true;
          }
        }
        let importedHolidays = 0;
        let skippedHolidays = 0;
        for (const h of body.holidays || []) {
          if (holidaysList.some(existing => existing.date === h.date && existing.scope === 'organization')) {
            skippedHolidays += 1;
          } else {
            holidaysList.push({
              id: 200 + holidaysList.length,
              scope: 'organization',
              scope_label: 'All branches (Organization-wide)',
              branch: null,
              date: h.date,
              name: h.name,
              is_active: true,
              created_at: '2026-12-13T00:00:00Z',
              updated_at: '2026-12-13T00:00:00Z',
              created_by: {id: 7, name: 'Org Owner', username: 'owner'},
              updated_by: {id: 7, name: 'Org Owner', username: 'owner'},
            });
            importedHolidays += 1;
          }
        }
        return json({
          schedule_imported: scheduleImported,
          schedule_skipped: scheduleSkipped,
          imported_holidays: importedHolidays,
          skipped_holidays: skippedHolidays,
          created_holiday_ids: [],
        });
      }
      if (path === '/api/workspace/holidays/' && method === 'GET') {
        const statusParam = requestUrl.searchParams.get('status') || 'all';
        const branchParam = requestUrl.searchParams.get('branch') || 'all';
        const filtered = holidaysList.filter(h => {
          if (statusParam === 'active' && !h.is_active) return false;
          if (statusParam === 'inactive' && h.is_active) return false;
          if (branchParam === 'org' && h.scope !== 'organization') return false;
          if (branchParam !== 'all' && branchParam !== 'org' && String(h.branch?.id) !== branchParam) return false;
          return true;
        });
        return json({results: filtered, count: filtered.length, page: 1, page_size: 15, total_pages: 1});
      }
      if (path === '/api/workspace/holidays/' && method === 'POST') {
        const bObj = body.branch ? branches.find(b => b.id === body.branch) || null : null;
        const created: HolidayRecord = {
          id: 103 + holidaysList.length,
          scope: bObj ? 'branch' : 'organization',
          scope_label: bObj ? bObj.name : 'All branches (Organization-wide)',
          branch: bObj,
          date: body.date,
          name: body.name,
          is_active: body.is_active ?? true,
          created_at: '2026-12-13T00:00:00Z',
          updated_at: '2026-12-13T00:00:00Z',
          created_by: {id: 7, name: 'Org Owner', username: 'owner'},
          updated_by: {id: 7, name: 'Org Owner', username: 'owner'},
        };
        holidaysList.push(created);
        return json(created, 201);
      }
      const holidayMatch = path.match(/^\/api\/workspace\/holidays\/(\d+)\/$/);
      if (holidayMatch) {
        const id = Number(holidayMatch[1]);
        if (method === 'PATCH') {
          holidaysList = holidaysList.map(h => (h.id === id ? {...h, ...body} : h));
          return json(holidaysList.find(h => h.id === id));
        }
        if (method === 'DELETE') {
          holidaysList = holidaysList.filter(h => h.id !== id);
          return json({deleted: true, id});
        }
      }
      throw new Error(`Unexpected request: ${path}`);
    })
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('General & Holidays server-backed settings', () => {
  it('loads effective schedule and displays organization-wide and branch holidays', async () => {
    render(<App />);
    await screen.findByText('Dashain Tika');
    expect(screen.getByText('Kathmandu Jatra')).toBeTruthy();
    expect(screen.getAllByText('Organization-wide').length).toBeGreaterThan(0);
    expect(screen.getByText('Effective Weekly Offs:')).toBeTruthy();
    const satCheckbox = screen.getByRole('checkbox', {name: 'Saturday'}) as HTMLInputElement;
    expect(satCheckbox.checked).toBe(true);
  });

  it('saves canonical weekly off schedule changes to the backend', async () => {
    render(<App />);
    await screen.findByText('Dashain Tika');
    fireEvent.click(screen.getByRole('checkbox', {name: 'Sunday'}));
    fireEvent.click(screen.getByRole('button', {name: 'Save General Settings'}));

    await screen.findByText('Work schedule settings saved.');
    const patch = requests.find(r => r.path === '/api/workspace/schedules/' && r.method === 'PATCH');
    expect(patch).toBeTruthy();
    expect(patch?.body.weekly_off_days).toEqual(['sat', 'sun']);
    expect(patch?.body.branch).toBeNull();
  });

  it('creates, edits, and removes holidays via backend APIs', async () => {
    render(<App />);
    await screen.findByText('Dashain Tika');

    fireEvent.change(screen.getByLabelText('Holiday Date'), {target: {value: '2026-12-25'}});
    fireEvent.change(screen.getByLabelText('Holiday Name'), {target: {value: 'Christmas Day'}});
    fireEvent.click(screen.getByRole('button', {name: 'Add Holiday'}));

    await screen.findByText('Christmas Day');
    const postReq = requests.find(r => r.path === '/api/workspace/holidays/' && r.method === 'POST');
    expect(postReq?.body).toMatchObject({date: '2026-12-25', name: 'Christmas Day', branch: null});

    // Edit holiday
    fireEvent.click(screen.getByRole('button', {name: 'Edit Christmas Day'}));
    const dialog = await screen.findByRole('dialog', {name: 'Edit Holiday'});
    const nameInput = within(dialog).getByLabelText('Holiday Name');
    fireEvent.change(nameInput, {target: {value: 'Winter Holiday'}});
    fireEvent.click(within(dialog).getByRole('button', {name: 'Save Changes'}));

    await screen.findByText('Winter Holiday');

    // Remove holiday
    fireEvent.click(screen.getByRole('button', {name: 'Remove Winter Holiday'}));
    const confirmDialog = await screen.findByRole('dialog', {name: 'Remove Holiday'});
    fireEvent.click(within(confirmDialog).getByRole('button', {name: 'Remove Holiday'}));
    await waitFor(() => expect(screen.queryByText('Winter Holiday')).toBeNull());
  });

  it('prevents unauthorized employees from modifying schedules or holidays', async () => {
    currentUser = {
      id: 22,
      username: 'staff',
      first_name: 'Regular',
      last_name: 'Staff',
      email: '',
      user_type: 'branch_user',
      is_employee: true,
      branch: {id: 1, name: 'Kathmandu Main', code: 'ktm'},
      organization: {id: 1, name: 'Everest Ops'},
      employee: null,
      role: {id: 2, name: 'Employee'},
    };
    bootstrapPerms = {manage_branches: false, manage_employees: false, view_all_branches: false};

    render(<App />);
    await screen.findByText('Dashain Tika');
    expect(screen.queryByRole('button', {name: 'Add Holiday'})).toBeNull();
    expect(screen.queryByRole('button', {name: 'Edit Dashain Tika'})).toBeNull();
    expect((screen.getByRole('button', {name: 'Save General Settings'}) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('checkbox', {name: 'Saturday'}) as HTMLInputElement).disabled).toBe(true);
  });

  it('safely imports unmigrated LocalStorage holidays without overwriting existing server records', async () => {
    orgSchedule.exists = false;
    orgSchedule.weekly_off_days = [];
    const storageKey = 'sms_workspace_v1:1:none:7';
    localStorage.setItem(
      storageKey,
      JSON.stringify({
        generalSettings: {
          currency: 'NPR',
          dailyReportDeadlineEnabled: true,
          dailyReportDeadlineTime: '18:00',
          autoBirthdaySmsTime: '09:00',
          weeklyHolidayDay: 6,
          customHolidays: [
            {id: 'hol-old-1', date: '2026-10-20', name: 'Local Dashain'},
            {id: 'hol-old-2', date: '2026-12-30', name: 'Tamu Lhosar'},
          ],
        },
      })
    );

    render(<App />);
    await screen.findByText(/Saved browser schedule & holidays detected/);
    fireEvent.click(screen.getByRole('button', {name: 'Import to Server'}));

    await screen.findByText('Tamu Lhosar');
    const importReq = requests.find(r => r.path === '/api/workspace/schedules/import-local/');
    expect(importReq?.body).toMatchObject({
      schedule: {weekly_off_days: ['sat']},
      holidays: [{date: '2026-12-30', name: 'Tamu Lhosar'}],
    });
    // Server's existing Dashain Tika was NOT overwritten
    expect(screen.getByText('Dashain Tika')).toBeTruthy();
    // Legacy storage values were cleared only after server verification
    const updatedLocal = JSON.parse(localStorage.getItem(storageKey) || '{}');
    expect(updatedLocal.generalSettings.customHolidays).toEqual([]);
    expect(updatedLocal.generalSettings.weeklyHolidayDay).toBe(-1);
  });
});
