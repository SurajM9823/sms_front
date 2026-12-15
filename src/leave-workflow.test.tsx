// @vitest-environment jsdom
import React from 'react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import App from './App';
import type {AuthUser} from './api/auth';
import type {LeaveBalanceRecord, LeaveRequestRecord, LeaveTypeRecord} from './api/workspace';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {status, headers: {'Content-Type': 'application/json'}});

let currentUser: AuthUser;
let bootstrapPerms: {manage_branches: boolean; manage_employees: boolean; view_all_branches: boolean};
let canReview: boolean;
let selfEmpId: number | null;
let leaveRequests: LeaveRequestRecord[];
let apiCalls: {path: string; method: string; body: Record<string, unknown>}[];

const branches = [{id: 1, name: 'Kathmandu Main', status: 'Active'}];
const employees = [
  {id: 11, employee_code: 'EMP-011', name: 'Sita Staff', user_id: 21, branch_id: 1, branch_name: 'Kathmandu Main', department: 'Sales', joined_on: '2025-01-01', status: 'Active'},
  {id: 12, employee_code: 'EMP-012', name: 'Ram Manager', user_id: 22, branch_id: 1, branch_name: 'Kathmandu Main', department: 'Operations', joined_on: '2024-01-01', status: 'Active'},
];
const leaveTypes: LeaveTypeRecord[] = [
  {
    id: 1, name: 'Annual Leave', code: 'AL', description: '', is_paid: true,
    allocation_mode: 'opening', annual_quota: '18.00', monthly_accrual_rate: null,
    prorate_on_join: true, prorate_on_exit: false, probation_days: 0, allow_during_probation: true,
    carry_forward_limit: '5.00', carry_forward_expiry_months: null, allow_negative_balance: false,
    max_negative_balance: '0.00', advance_notice_days: 0, max_consecutive_days: null,
    requires_attachment: false, attachment_required_after_days: null, allow_half_day: true,
    count_intervening_non_working_days: false, is_active: true,
    created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', created_by: null, updated_by: null,
  },
];
const balances: LeaveBalanceRecord[] = [
  {
    id: 101, leave_year: 2026,
    employee: {id: 11, employee_code: 'EMP-011', name: 'Sita Staff', user_id: 21, branch_id: 1, branch_name: 'Kathmandu Main', department: 'Sales', status: 'Active'},
    leave_type: {id: 1, name: 'Annual Leave', code: 'AL', is_paid: true, allocation_mode: 'opening', allow_negative_balance: false, max_negative_balance: '0.00'},
    opening_balance: '18.00', accrued: '0.00', carried_forward: '0.00', adjusted: '0.00', used: '1.00', pending: '1.00', expired: '0.00', available_balance: '16.00',
    version: 1, updated_at: '2026-12-10T00:00:00Z',
  },
];

beforeEach(() => {
  window.history.replaceState(null, '', '/leave/my');
  localStorage.clear();
  apiCalls = [];
  currentUser = {
    id: 21, username: 'sita', first_name: 'Sita', last_name: 'Staff', email: '',
    user_type: 'employee', is_employee: true,
    branch: {id: 1, name: 'Kathmandu Main', code: 'ktm'},
    organization: {id: 1, name: 'Everest Ops'},
    employee: {designation: {id: 1, name: 'Associate'}, phone: '', joined_on: '2025-01-01', address: ''},
    role: {id: 2, name: 'Staff'},
  };
  bootstrapPerms = {manage_branches: false, manage_employees: false, view_all_branches: false};
  canReview = false;
  selfEmpId = 11;

  leaveRequests = [
    {
      id: 301, request_id: 'uuid-301', leave_year: 2026,
      employee: {id: 11, employee_code: 'EMP-011', name: 'Sita Staff', user_id: 21, branch_id: 1, branch_name: 'Kathmandu Main', department: 'Sales'},
      branch: {id: 1, name: 'Kathmandu Main'},
      leave_type: {id: 1, name: 'Annual Leave', code: 'AL', is_paid: true},
      start_date: '2026-12-10', end_date: '2026-12-10',
      duration_type: 'full_day', half_day_session: '',
      calculated_days: '1.00', working_days_count: '1.00', excluded_holidays_count: 0, excluded_weekly_offs_count: 0,
      reason: 'Personal errand', status: 'returned', status_label: 'Returned',
      assigned_approver: {id: 22, name: 'Ram Manager', username: 'ram'},
      delegated_approver: null, reviewed_by: {id: 22, name: 'Ram Manager', username: 'ram'},
      reviewed_at: '2026-12-09T10:00:00Z', decision_reason: 'Clarify note',
      attachments: [], available_actions: ['edit', 'withdraw'],
      version: 2, created_at: '2026-12-09T09:00:00Z', updated_at: '2026-12-09T10:00:00Z',
      events: [
        {id: 1, action: 'submitted', action_label: 'Submitted', from_status: '', to_status: 'pending', reason: 'Personal errand', metadata: {}, actor: {id: 21, name: 'Sita Staff', username: 'sita'}, created_at: '2026-12-09T09:00:00Z'},
        {id: 2, action: 'returned', action_label: 'Returned', from_status: 'pending', to_status: 'returned', reason: 'Clarify note', metadata: {}, actor: {id: 22, name: 'Ram Manager', username: 'ram'}, created_at: '2026-12-09T10:00:00Z'},
      ],
    },
  ];

  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const parsed = new URL(String(input), 'http://localhost');
    const path = parsed.pathname.replace(/^\/api\//, '');
    const method = (init?.method || 'GET').toUpperCase();
    const isJsonBody = typeof init?.body === 'string';
    const body = isJsonBody ? JSON.parse(String(init.body)) : {};

    if (path === 'auth/me/') return json({user: currentUser});
    if (path === 'auth/csrf/') return json({csrfToken: 'tok'});
    if (path === 'workspace/bootstrap/') {
      return json({
        permissions: bootstrapPerms, branches,
        roles: [{id: 1, name: 'Staff', can_manage_users: false}],
        designations: [{id: 1, name: 'Associate'}], employees,
      });
    }
    if (path === 'workspace/leave/options/') {
      return json({
        permissions: {
          can_manage_types: false, can_manage_assignments: canReview, can_manage_org: false,
          can_manage_balances: canReview, can_review_leaves: canReview, can_apply_leave: selfEmpId !== null,
          self_employee_id: selfEmpId,
        },
        leave_types: leaveTypes,
        approvers: [{id: 7, name: 'Org Owner', username: 'owner', branch_id: null, branch_name: 'Organization', role_name: 'Organization Owner'}],
        branches, departments: ['Sales', 'Operations'], employees,
      });
    }
    if (path === 'workspace/leave/summary/') {
      return json({
        today: '2026-12-13',
        my_total: leaveRequests.length,
        my_pending: 1,
        my_approved: 1,
        my_returned_or_rejected: 1,
        my_approved_upcoming: 0,
        approvals_pending: 1,
        cancellation_requests: 0,
        approved_this_month: 1,
        returned_or_rejected: 1,
        total_pending_queue: 1,
        on_leave_today: 1,
        self_employee_id: selfEmpId,
      });
    }
    if (path === 'workspace/leave/balances/') return json({results: balances, count: balances.length, page: 1, page_size: 50, total_pages: 1});
    if (path === 'workspace/schedules/effective/') return json({effective: {source: 'organization', branch: null, weekly_off_days: ['sat'], is_active: true, daily_report_deadline_enabled: false, daily_report_deadline_time: '18:00', auto_birthday_sms_time: '09:00', updated_at: null, updated_by: null}, permissions: {}});
    if (path === 'workspace/holidays/') return json({results: [], count: 0, page: 1, page_size: 20, total_pages: 1});
    if (path === 'workspace/calendar/events/') {
      return json({
        results: [{id: 'leave:301', source_id: 301, kind: 'leave', type: 'Annual Leave', title: 'Sita Staff · AL (Approved)', start: '2026-12-10', end: '2026-12-11', all_day: true, customer: 'Annual Leave', project: 'full_day', branch: 'Kathmandu Main', branch_id: 1, employees: [{id: 11, name: 'Sita Staff'}], status: 'Approved', priority: 'Medium', location: '1.00 day(s)', notes: 'Personal', version: 2, can_edit: false, can_cancel: false, overdue: false, url: '/leave/my'}],
        count: 1, truncated: false, weekly_off_days: ['sat'], holidays: [{id: 1, date: '2026-12-14', name: 'Org Holiday', scope: 'organization', branch_name: 'Organization-wide'}],
      });
    }
    if (path === 'workspace/leave/calculate-preview/' && method === 'POST') {
      return json({
        start_date: body.start_date, end_date: body.end_date, duration_type: body.duration_type,
        calendar_days: 3, working_days: 2, holiday_days: 1, weekly_off_days: 0, intervening_counted_days: 0,
        charged_days: body.duration_type === 'full' ? '2.00' : '0.50', eligible: true, warnings: [], attachment_required: false,
        effective_policy: {}, entitlement: {}, approvers: {}, day_breakdown: [],
      });
    }
    if (path === 'workspace/leave/requests/' && method === 'GET') {
      apiCalls.push({path, method, body: Object.fromEntries(parsed.searchParams.entries())});
      return json({results: leaveRequests, count: leaveRequests.length, page: 1, page_size: 15, total_pages: 1});
    }
    if (path === 'workspace/leave/requests/301/' && method === 'GET') {
      return json(leaveRequests[0]);
    }
    if (path === 'workspace/leave/requests/301/payroll-lock/' && method === 'POST') {
      apiCalls.push({path, method, body});
      leaveRequests[0] = {
        ...leaveRequests[0],
        is_payroll_finalized: true,
        payroll_lock_note: String(body.reason || 'Finalized'),
        available_actions: ['payroll_correction'],
        version: 4,
      };
      return json(leaveRequests[0]);
    }
    if (path === 'workspace/leave/requests/' && method === 'POST') {
      apiCalls.push({path, method, body});
      const created: LeaveRequestRecord = {
        ...leaveRequests[0],
        id: 302, status: 'pending', status_label: 'Pending', calculated_days: '2.00',
        start_date: String(body.start_date), end_date: String(body.end_date), reason: String(body.reason),
        available_actions: ['edit', 'withdraw'],
      };
      leaveRequests = [created, ...leaveRequests];
      return json(created, 201);
    }
    if (path === 'workspace/leave/requests/301/' && method === 'PATCH') {
      apiCalls.push({path, method, body});
      leaveRequests[0] = {...leaveRequests[0], status: 'pending', status_label: 'Pending', reason: String(body.reason), version: 3};
      return json(leaveRequests[0]);
    }
    if (path === 'workspace/leave/requests/301/action/' && method === 'POST') {
      apiCalls.push({path, method, body});
      leaveRequests[0] = {...leaveRequests[0], status: body.action === 'approve' ? 'approved' : 'rejected', status_label: body.action === 'approve' ? 'Approved' : 'Rejected', version: 3};
      return json(leaveRequests[0]);
    }
    if (path === 'workspace/notifications/') return json({results: [], unread_count: 0});
    if (path === 'workspace/chat/unread/') return json({unread_count: 0});
    if (path === 'workspace/reports/missing/') return json({results: [], count: 0});
    if (path === 'workspace/dashboard/') return json({});
    return json({});
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Leave Workflow, Approvals & Calendar UI', () => {
  it('renders My Leave balance cards, personal calendar, applies for leave, and edits returned requests', async () => {
    render(<App />);

    await waitFor(() => expect(screen.getByText('My Leave Balances (2026)')).toBeTruthy());
    expect(screen.getByText('16.00')).toBeTruthy();
    expect(screen.getByText('Personal Leave Calendar')).toBeTruthy();
    expect(await screen.findByRole('button', {name: 'Resubmit'})).toBeTruthy();

    // Hides Leave Approvals and Leave Settings tabs for regular non-reviewer employees
    expect(screen.queryByRole('tab', {name: /Leave Approvals/i})).toBeNull();
    expect(screen.queryByRole('tab', {name: /Leave Settings/i})).toBeNull();

    // Open Apply for Leave modal and submit
    fireEvent.click(screen.getByRole('button', {name: 'Apply for Leave'}));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Leave start date'), {target: {value: '2026-12-13'}});
    fireEvent.change(within(dialog).getByLabelText('Leave end date'), {target: {value: '2026-12-15'}});
    await waitFor(() => expect(within(dialog).getByText('2.00 day(s) chargeable')).toBeTruthy());

    fireEvent.change(within(dialog).getByLabelText('Leave reason'), {target: {value: 'Family function'}});
    fireEvent.click(within(dialog).getByRole('button', {name: 'Submit Leave Request'}));

    await waitFor(() =>
      expect(apiCalls.some((c) => c.path === 'workspace/leave/requests/' && c.method === 'POST' && c.body.reason === 'Family function')).toBe(true),
    );
  });

  it('opens Leave Approvals queue for manager, inspects details drawer, and approves request', async () => {
    window.history.replaceState(null, '', '/leave/approvals');
    currentUser = {
      ...currentUser, id: 22, username: 'ram', first_name: 'Ram', last_name: 'Manager',
      user_type: 'branch_admin', is_employee: true,
      role: {id: 1, name: 'Branch Admin'},
    };
    bootstrapPerms = {manage_branches: false, manage_employees: true, view_all_branches: false};
    canReview = true;
    selfEmpId = 12;
    leaveRequests[0] = {
      ...leaveRequests[0],
      status: 'pending', status_label: 'Pending',
      available_actions: ['approve', 'reject', 'return', 'delegate'],
    };

    render(<App />);
    await waitFor(() => expect(screen.getByText('Leave Approvals Queue')).toBeTruthy());

    // Review button opens detail drawer with timeline
    fireEvent.click(await screen.findByRole('button', {name: 'Review'}));
    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByText('Approval Timeline')).toBeTruthy();

    // Approve request
    fireEvent.click(within(drawer).getByRole('button', {name: 'Approve'}));
    const modal = screen.getAllByRole('dialog')[1];
    fireEvent.click(within(modal).getByRole('button', {name: 'Confirm'}));

    await waitFor(() =>
      expect(apiCalls.some((c) => c.path === 'workspace/leave/requests/301/action/' && c.body.action === 'approve')).toBe(true),
    );
  });

  it('renders Leave Calendar tab reusing BusinessCalendar with leave kind filter', async () => {
    window.history.replaceState(null, '', '/leave/calendar');
    render(<App />);

    await waitFor(() => expect(screen.getByText(/Working Schedule & Holiday Markers/i)).toBeTruthy());
    expect(await screen.findByText(/Sita Staff · AL \(Approved\)/)).toBeTruthy();
  });

  it('supports clickable summary count cards and Payroll Finalized lock controls', async () => {
    window.history.replaceState(null, '', '/leave/approvals');
    currentUser = {
      ...currentUser, id: 22, username: 'ram', first_name: 'Ram', last_name: 'Manager',
      user_type: 'branch_admin', is_employee: true,
      role: {id: 1, name: 'Branch Admin'},
    };
    bootstrapPerms = {manage_branches: false, manage_employees: true, view_all_branches: false};
    canReview = true;
    selfEmpId = 12;
    leaveRequests[0] = {
      ...leaveRequests[0],
      status: 'approved', status_label: 'Approved',
      is_payroll_finalized: false,
      available_actions: ['mark_payroll_finalized'],
    };

    render(<App />);
    await waitFor(() => expect(screen.getByText('Leave Approvals Queue')).toBeTruthy());

    // Clicking "Approved This Month" summary card updates queue filter to approved
    fireEvent.click(screen.getByRole('button', {name: /Approved This Month/i}));
    await waitFor(() =>
      expect(apiCalls.some((c) => c.path === 'workspace/leave/requests/' && c.body.status === 'approved')).toBe(true),
    );

    // Open Review drawer -> Mark Payroll Finalized
    fireEvent.click(await screen.findByRole('button', {name: 'Review'}));
    const drawer = await screen.findByRole('dialog');
    fireEvent.click(within(drawer).getByRole('button', {name: 'Mark Payroll Finalized'}));
    const lockModal = screen.getAllByRole('dialog')[1];
    fireEvent.change(within(lockModal).getByLabelText('Payroll lock note'), {target: {value: 'Dec 2026 payroll locked'}});
    fireEvent.click(within(lockModal).getByRole('button', {name: 'Lock for Payroll'}));

    await waitFor(() =>
      expect(apiCalls.some((c) => c.path === 'workspace/leave/requests/301/payroll-lock/' && c.body.action === 'mark_payroll_finalized')).toBe(true),
    );
    expect(await screen.findAllByText('Payroll Finalized')).toBeTruthy();
  });

  it('blocks direct /leave/approvals view for non-approver employees', async () => {
    window.history.replaceState(null, '', '/leave/approvals');
    render(<App />);
    await waitFor(() => expect(screen.getByText('Approver Access Required')).toBeTruthy());
    expect(screen.queryByText('Leave Approvals Queue')).toBeNull();
  });
});
