// @vitest-environment jsdom
import React from 'react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import App from './App';
import type {AuthUser} from './api/auth';
import type {LeaveBalanceRecord, LeaveLedgerEntryRecord, LeaveTypeRecord} from './api/workspace';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {status, headers: {'Content-Type': 'application/json'}});

let currentUser: AuthUser;
let bootstrapPerms: {manage_branches: boolean; manage_employees: boolean; view_all_branches: boolean};
let canManageBalances: boolean;
let selfEmployeeId: number | null;
let balances: LeaveBalanceRecord[];
let ledger: LeaveLedgerEntryRecord[];
let requests: {path: string; method: string; body: Record<string, unknown>}[];

const branches = [
  {id: 1, name: 'Kathmandu Main', status: 'Active'},
  {id: 2, name: 'Pokhara Branch', status: 'Active'},
];

const employees = [
  {
    id: 11,
    employee_code: 'EMP-011',
    name: 'Sita Staff',
    user_id: 21,
    branch_id: 1,
    branch_name: 'Kathmandu Main',
    department: 'Sales',
    joined_on: '2025-01-01',
    status: 'Active',
  },
  {
    id: 12,
    employee_code: 'EMP-012',
    name: 'Ram Manager',
    user_id: 22,
    branch_id: 1,
    branch_name: 'Kathmandu Main',
    department: 'Operations',
    joined_on: '2024-01-01',
    status: 'Active',
  },
];

const leaveTypes: LeaveTypeRecord[] = [
  {
    id: 1,
    name: 'Annual Leave',
    code: 'AL',
    description: 'Paid annual leave',
    is_paid: true,
    allocation_mode: 'opening',
    annual_quota: '18.00',
    monthly_accrual_rate: null,
    prorate_on_join: true,
    prorate_on_exit: false,
    probation_days: 0,
    allow_during_probation: true,
    carry_forward_limit: '5.00',
    carry_forward_expiry_months: 3,
    allow_negative_balance: false,
    max_negative_balance: '0.00',
    advance_notice_days: 2,
    max_consecutive_days: null,
    requires_attachment: false,
    attachment_required_after_days: null,
    allow_half_day: true,
    count_intervening_non_working_days: false,
    is_active: true,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    created_by: null,
    updated_by: null,
  },
];

beforeEach(() => {
  window.history.replaceState(null, '', '/leave/balances');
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
  canManageBalances = true;
  selfEmployeeId = null;

  balances = [
    {
      id: 101,
      leave_year: 2026,
      employee: {
        id: 11,
        employee_code: 'EMP-011',
        name: 'Sita Staff',
        user_id: 21,
        branch_id: 1,
        branch_name: 'Kathmandu Main',
        department: 'Sales',
        status: 'Active',
      },
      leave_type: {
        id: 1,
        name: 'Annual Leave',
        code: 'AL',
        is_paid: true,
        allocation_mode: 'opening',
        allow_negative_balance: false,
        max_negative_balance: '0.00',
      },
      opening_balance: '18.00',
      accrued: '0.00',
      carried_forward: '0.00',
      adjusted: '0.00',
      used: '0.00',
      pending: '0.00',
      expired: '0.00',
      available_balance: '18.00',
      version: 1,
      updated_at: '2026-12-10T05:00:00Z',
    },
  ];

  ledger = [
    {
      id: 501,
      leave_year: 2026,
      employee: {
        id: 11,
        employee_code: 'EMP-011',
        name: 'Sita Staff',
        branch_id: 1,
        branch_name: 'Kathmandu Main',
        department: 'Sales',
      },
      leave_type: {id: 1, name: 'Annual Leave', code: 'AL'},
      transaction_type: 'opening',
      transaction_type_label: 'Opening Allocation',
      amount: '18.00',
      balance_after: '18.00',
      reference_code: 'OPENING-2026',
      is_historical: false,
      historical_start_date: null,
      historical_end_date: null,
      reason: 'Annual opening allocation for 2026',
      created_by: {id: 7, name: 'Org Owner', username: 'owner'},
      created_at: '2026-12-10T05:00:00Z',
    },
  ];

  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const rawUrl = String(input);
    const parsed = new URL(rawUrl, 'http://localhost');
    const path = parsed.pathname.replace(/^\/api\//, '');
    const method = (init?.method || 'GET').toUpperCase();
    const body = init?.body ? JSON.parse(String(init.body)) : {};

    if (path === 'auth/me/') return json({user: currentUser});
    if (path === 'auth/csrf/') return json({csrfToken: 'tok'});
    if (path === 'workspace/bootstrap/') {
      return json({
        permissions: bootstrapPerms,
        branches,
        roles: [{id: 1, name: 'Staff', can_manage_users: false}],
        designations: [{id: 1, name: 'Associate'}],
        employees,
      });
    }
    if (path === 'workspace/schedules/effective/') {
      return json({
        effective: {
          source: 'organization',
          branch: null,
          weekly_off_days: ['sat'],
          is_active: true,
          daily_report_deadline_enabled: false,
          daily_report_deadline_time: '18:00',
          auto_birthday_sms_time: '09:00',
          updated_at: null,
          updated_by: null,
        },
        organization_schedule: {weekly_off_days: ['sat']},
        branch_schedule: null,
        branch_schedules: [],
        today_status: {date: '2026-12-13', weekday_code: 'sun', weekday_label: 'Sunday', is_working_day: true, is_holiday: false, is_weekly_off: false, holiday: null, reason: 'Working day'},
        permissions: {can_manage_org: true, can_manage_branch: true, manageable_branch_ids: [1, 2]},
        weekdays: [],
      });
    }
    if (path === 'workspace/holidays/') return json({results: [], count: 0, page: 1, page_size: 100, total_pages: 1});
    if (path === 'workspace/reports/missing/') return json({results: [], count: 0});
    if (path === 'workspace/notifications/') return json({results: [], unread_count: 0});
    if (path === 'workspace/chat/unread/') return json({unread_count: 0});
    if (path === 'workspace/dashboard/') return json({});

    if (path === 'workspace/leave/options/') {
      return json({
        permissions: {
          can_manage_types: currentUser.user_type === 'organization_owner',
          can_manage_assignments: canManageBalances,
          can_manage_org: currentUser.user_type === 'organization_owner',
          can_manage_balances: canManageBalances,
          self_employee_id: selfEmployeeId,
        },
        leave_types: leaveTypes,
        approvers: [],
        branches,
        departments: ['Sales', 'Operations'],
        employees,
      });
    }

    if (path === 'workspace/leave/summary/') {
      return json({
        today: '2026-12-13',
        my_total: 1,
        my_pending: 0,
        my_approved: 1,
        my_returned_or_rejected: 0,
        my_approved_upcoming: 0,
        approvals_pending: 0,
        cancellation_requests: 0,
        approved_this_month: 1,
        returned_or_rejected: 0,
        total_pending_queue: 0,
        on_leave_today: 0,
        tracked_balances_count: 1,
        pending_days_held_count: 1,
        historical_entries_count: 1,
        payroll_locked_count: 1,
        self_employee_id: selfEmployeeId,
      });
    }

    if (path === 'workspace/leave/requests/') {
      requests.push({path, method, body: Object.fromEntries(parsed.searchParams.entries())});
      return json({
        results: [
          {
            id: 401,
            request_id: 'uuid-401',
            leave_year: 2026,
            employee: {id: 11, employee_code: 'EMP-011', name: 'Sita Staff', user_id: 21, branch_id: 1, branch_name: 'Kathmandu Main', department: 'Sales'},
            branch: {id: 1, name: 'Kathmandu Main'},
            leave_type: {id: 1, name: 'Annual Leave', code: 'AL', is_paid: true},
            start_date: '2026-12-13',
            end_date: '2026-12-13',
            duration_type: 'full_day',
            half_day_session: '',
            calculated_days: '1.00',
            working_days_count: '1.00',
            excluded_holidays_count: 0,
            excluded_weekly_offs_count: 0,
            reason: 'Family event',
            status: 'approved',
            status_label: 'Approved',
            assigned_approver: {id: 22, name: 'Ram Manager', username: 'ram'},
            delegated_approver: null,
            reviewed_by: {id: 7, name: 'Org Owner', username: 'owner'},
            reviewed_at: '2026-12-11T05:00:00Z',
            decision_reason: 'Approved',
            is_payroll_finalized: true,
            payroll_finalized_at: '2026-12-12T05:00:00Z',
            payroll_finalized_by: {id: 7, name: 'Org Owner', username: 'owner'},
            payroll_lock_note: 'Dec payroll finalized',
            attachments: [],
            available_actions: ['payroll_correction'],
            version: 2,
            created_at: '2026-12-10T05:00:00Z',
            updated_at: '2026-12-12T05:00:00Z',
            events: [{id: 1, action: 'payroll_finalized', action_label: 'Payroll Finalized', from_status: 'approved', to_status: 'approved', reason: 'Dec payroll finalized', metadata: {}, actor: {id: 7, name: 'Org Owner', username: 'owner'}, created_at: '2026-12-12T05:00:00Z'}],
          },
        ],
        count: 1,
        page: 1,
        page_size: 15,
        total_pages: 1,
      });
    }

    if (path === 'workspace/leave/requests/401/') {
      return json({
        id: 401,
        request_id: 'uuid-401',
        leave_year: 2026,
        employee: {id: 11, employee_code: 'EMP-011', name: 'Sita Staff', user_id: 21, branch_id: 1, branch_name: 'Kathmandu Main', department: 'Sales'},
        branch: {id: 1, name: 'Kathmandu Main'},
        leave_type: {id: 1, name: 'Annual Leave', code: 'AL', is_paid: true},
        start_date: '2026-12-13',
        end_date: '2026-12-13',
        duration_type: 'full_day',
        half_day_session: '',
        calculated_days: '1.00',
        working_days_count: '1.00',
        excluded_holidays_count: 0,
        excluded_weekly_offs_count: 0,
        reason: 'Family event',
        status: 'approved',
        status_label: 'Approved',
        assigned_approver: {id: 22, name: 'Ram Manager', username: 'ram'},
        delegated_approver: null,
        reviewed_by: {id: 7, name: 'Org Owner', username: 'owner'},
        reviewed_at: '2026-12-11T05:00:00Z',
        decision_reason: 'Approved',
        is_payroll_finalized: true,
        payroll_finalized_at: '2026-12-12T05:00:00Z',
        payroll_finalized_by: {id: 7, name: 'Org Owner', username: 'owner'},
        payroll_lock_note: 'Dec payroll finalized',
        attachments: [],
        available_actions: ['payroll_correction'],
        version: 2,
        created_at: '2026-12-10T05:00:00Z',
        updated_at: '2026-12-12T05:00:00Z',
        policy_snapshot: {day_breakdown: [{date: '2026-12-13', weekday_code: 'sun', weekday_label: 'Sunday', day_type: 'working', counted: true, counted_by_intervening_rule: false, weight: '1.00', holiday_name: null, note: 'Working day'}]},
        events: [{id: 1, action: 'payroll_finalized', action_label: 'Payroll Finalized', from_status: 'approved', to_status: 'approved', reason: 'Dec payroll finalized', metadata: {}, actor: {id: 7, name: 'Org Owner', username: 'owner'}, created_at: '2026-12-12T05:00:00Z'}],
      });
    }

    if (path === 'workspace/leave/balances/') {
      requests.push({path, method, body: Object.fromEntries(parsed.searchParams.entries())});
      return json({results: balances, count: balances.length, page: 1, page_size: 15, total_pages: 1});
    }

    if (path === 'workspace/leave/ledger/') {
      const empFilter = parsed.searchParams.get('employee');
      const filtered = empFilter && empFilter !== 'all'
        ? ledger.filter((row) => row.employee.id === Number(empFilter))
        : ledger;
      return json({results: filtered, count: filtered.length, page: 1, page_size: 15, total_pages: 1});
    }

    if (path === 'workspace/leave/calculate-preview/' && method === 'POST') {
      requests.push({path, method, body});
      const isHalf = body.duration_type !== 'full';
      return json({
        start_date: body.start_date,
        end_date: body.end_date,
        duration_type: body.duration_type,
        calendar_days: isHalf ? 1 : 3,
        working_days: isHalf ? 1 : 2,
        holiday_days: isHalf ? 0 : 1,
        weekly_off_days: 0,
        intervening_counted_days: 0,
        charged_days: isHalf ? '0.50' : '2.00',
        eligible: true,
        warnings: [],
        attachment_required: false,
        effective_policy: {},
        entitlement: {},
        approvers: {primary_approver: null, alternative_approver: null, fallback_owner: null, effective_approvers: [], self_approval_blocked: false},
        day_breakdown: [],
      });
    }

    if (path === 'workspace/leave/balances/adjust/' && method === 'POST') {
      requests.push({path, method, body});
      const delta = Number(body.amount);
      const current = balances[0];
      const nextAdj = (Number(current.adjusted) + delta).toFixed(2);
      const nextAvail = (Number(current.available_balance) + delta).toFixed(2);
      balances[0] = {...current, adjusted: nextAdj, available_balance: nextAvail, version: current.version + 1};
      const entry: LeaveLedgerEntryRecord = {
        id: 502,
        leave_year: Number(body.leave_year),
        employee: current.employee,
        leave_type: {id: 1, name: 'Annual Leave', code: 'AL'},
        transaction_type: 'adjustment',
        transaction_type_label: 'Manual Adjustment',
        amount: delta.toFixed(2),
        balance_after: nextAvail,
        reference_code: '',
        is_historical: false,
        historical_start_date: null,
        historical_end_date: null,
        reason: String(body.reason),
        created_by: {id: 7, name: 'Org Owner', username: 'owner'},
        created_at: '2026-12-13T09:00:00Z',
      };
      ledger = [entry, ...ledger];
      return json({balance: balances[0], entry});
    }

    if (path === 'workspace/leave/historical/' && method === 'POST') {
      requests.push({path, method, body});
      const current = balances[0];
      const nextUsed = (Number(current.used) + 2).toFixed(2);
      const nextAvail = (Number(current.available_balance) - 2).toFixed(2);
      balances[0] = {...current, used: nextUsed, available_balance: nextAvail, version: current.version + 1};
      const entry: LeaveLedgerEntryRecord = {
        id: 503,
        leave_year: 2026,
        employee: current.employee,
        leave_type: {id: 1, name: 'Annual Leave', code: 'AL'},
        transaction_type: 'historical_entry',
        transaction_type_label: 'Historical Leave Entry',
        amount: '-2.00',
        balance_after: nextAvail,
        reference_code: `HIST-${body.start_date}:${body.end_date}`,
        is_historical: true,
        historical_start_date: String(body.start_date),
        historical_end_date: String(body.end_date),
        reason: String(body.reason),
        created_by: {id: 7, name: 'Org Owner', username: 'owner'},
        created_at: '2026-12-13T09:10:00Z',
      };
      ledger = [entry, ...ledger];
      return json({charged_days: '2.00', balances: [balances[0]], entries: [entry]}, 201);
    }

    if (path === 'workspace/leave/balances/allocate/' && method === 'POST') {
      requests.push({path, method, body});
      return json({
        mode: body.mode,
        leave_year: body.leave_year,
        month: body.month ?? null,
        reference_code: body.mode === 'opening' ? `OPENING-${body.leave_year}` : `ACCRUAL-${body.leave_year}-${body.month}`,
        credited_count: 2,
        skipped_count: 1,
        details: [],
      });
    }

    return json({});
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Leave Balances & Immutable Ledger UI', () => {
  it('displays leave balances and immutable ledger entries and opens audit drawer', async () => {
    render(<App />);

    await waitFor(() => expect(screen.getByText('Leave Balances & History')).toBeTruthy());
    await waitFor(() => expect(screen.getByText('Opening Allocation')).toBeTruthy());

    expect((await screen.findAllByText('Sita Staff')).length).toBeGreaterThan(0);
    expect(screen.getByText('Annual opening allocation for 2026')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', {name: 'Ledger'}));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Audit Transactions')).toBeTruthy();
    expect(within(dialog).getByText('Annual opening allocation for 2026')).toBeTruthy();
  });

  it('submits manual adjustment and updates balances and ledger', async () => {
    render(<App />);
    await waitFor(() => expect(screen.getByText('Adjust Balance')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', {name: 'Adjust'}));
    const dialog = await screen.findByRole('dialog');

    fireEvent.change(within(dialog).getByLabelText('Adjustment days'), {target: {value: '2.5'}});
    fireEvent.change(within(dialog).getByLabelText('Adjustment reason'), {target: {value: 'Weekend support credit'}});
    fireEvent.click(within(dialog).getByRole('button', {name: 'Save Adjustment'}));

    await waitFor(() =>
      expect(requests.some((r) => r.path === 'workspace/leave/balances/adjust/' && r.body.amount === '2.5')).toBe(true),
    );
    await waitFor(() => expect(screen.getAllByText('20.50').length).toBeGreaterThan(0));
    expect(screen.getByText('Weekend support credit')).toBeTruthy();
  });

  it('previews working days and records HR historical leave', async () => {
    render(<App />);
    await waitFor(() => expect(screen.getByText('Record Historical Leave')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', {name: 'Record Historical Leave'}));
    const dialog = await screen.findByRole('dialog');

    fireEvent.change(within(dialog).getByLabelText('Historical start date'), {target: {value: '2026-12-13'}});
    fireEvent.change(within(dialog).getByLabelText('Historical end date'), {target: {value: '2026-12-15'}});

    await waitFor(() => expect(within(dialog).getByText('2.00 day(s) charged')).toBeTruthy());

    fireEvent.change(within(dialog).getByLabelText('Historical reason'), {target: {value: 'Prior approved absence'}});
    fireEvent.click(within(dialog).getAllByRole('button', {name: 'Record Historical Leave'})[0]);

    await waitFor(() =>
      expect(
        requests.some(
          (r) =>
            r.path === 'workspace/leave/historical/' &&
            r.body.start_date === '2026-12-13' &&
            r.body.end_date === '2026-12-15' &&
            r.body.reason === 'Prior approved absence',
        ),
      ).toBe(true),
    );
    await waitFor(() => expect(screen.getByText('Prior approved absence')).toBeTruthy());
  });

  it('runs opening allocation / monthly accrual modal', async () => {
    render(<App />);
    await waitFor(() => expect(screen.getByText('Initialize / Run Accrual')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', {name: 'Initialize / Run Accrual'}));
    const dialog = await screen.findByRole('dialog');

    fireEvent.change(within(dialog).getByLabelText('Allocation mode'), {target: {value: 'monthly_accrual'}});
    expect(within(dialog).getByLabelText('Allocation month')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', {name: 'Run Monthly Accrual'}));

    await waitFor(() =>
      expect(requests.some((r) => r.path === 'workspace/leave/balances/allocate/' && r.body.mode === 'monthly_accrual')).toBe(true),
    );
    await waitFor(() => expect(within(dialog).getByText(/2 balance\(s\) credited, 1 skipped/i)).toBeTruthy());
  });

  it('hides HR management controls for non-manager employees', async () => {
    currentUser = {
      ...currentUser,
      id: 21,
      username: 'sita',
      first_name: 'Sita',
      last_name: 'Staff',
      user_type: 'employee',
      is_employee: true,
      branch: {id: 1, name: 'Kathmandu Main', code: 'ktm'},
    };
    bootstrapPerms = {manage_branches: false, manage_employees: false, view_all_branches: false};
    canManageBalances = false;
    selfEmployeeId = 11;

    render(<App />);
    await waitFor(() => expect(screen.getByText('Employee Leave Balances')).toBeTruthy());

    expect(screen.queryByRole('button', {name: 'Adjust Balance'})).toBeNull();
    expect(screen.queryByRole('button', {name: 'Record Historical Leave'})).toBeNull();
    expect(screen.queryByRole('button', {name: 'Initialize / Run Accrual'})).toBeNull();
    expect(await screen.findByRole('button', {name: 'Ledger'})).toBeTruthy();
  });

  it('filters sections via clickable summary cards and opens Leave History detail drawer', async () => {
    render(<App />);
    await waitFor(() => expect(screen.getByText('Leave History (Requests, Decisions & Audit Trail)')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', {name: /Payroll-Locked Leaves/i}));
    await waitFor(() =>
      expect(requests.some((r) => r.path === 'workspace/leave/requests/' && r.body.is_payroll_finalized === 'true')).toBe(true),
    );

    fireEvent.click(await screen.findByRole('button', {name: 'Details'}));
    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByText('Frozen Calculation Snapshot')).toBeTruthy();
    expect(within(drawer).getByText('Payroll Finalized Lock Active')).toBeTruthy();
    expect(within(drawer).getByText('Complete Audit Timeline')).toBeTruthy();
  });
});
