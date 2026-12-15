// @vitest-environment jsdom
import React from 'react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import App from './App';
import type {AuthUser} from './api/auth';
import type {LeavePolicyAssignmentRecord, LeaveTypeRecord} from './api/workspace';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {status, headers: {'Content-Type': 'application/json'}});

let currentUser: AuthUser;
let bootstrapPerms: {manage_branches: boolean; manage_employees: boolean; view_all_branches: boolean};
let leaveTypes: LeaveTypeRecord[];
let assignments: LeavePolicyAssignmentRecord[];
let requests: {path: string; method: string; body: Record<string, unknown>}[];

const branches = [
  {id: 1, name: 'Kathmandu Main', status: 'Active'},
  {id: 2, name: 'Pokhara Branch', status: 'Active'},
];

const employees = [
  {id: 11, name: 'Sita Staff', user_id: 21, branch_id: 1, branch_name: 'Kathmandu Main', joined_on: '2025-01-01', status: 'Active'},
  {id: 12, name: 'Ram Manager', user_id: 22, branch_id: 1, branch_name: 'Kathmandu Main', joined_on: '2024-01-01', status: 'Active'},
];

const approvers = [
  {id: 7, name: 'Org Owner', username: 'owner', branch_id: null, branch_name: 'Organization', role_name: 'Organization Owner'},
  {id: 21, name: 'Sita Staff', username: 'sita', branch_id: 1, branch_name: 'Kathmandu Main', role_name: 'Staff'},
  {id: 22, name: 'Ram Manager', username: 'ram', branch_id: 1, branch_name: 'Kathmandu Main', role_name: 'Branch Admin'},
];

beforeEach(() => {
  window.history.replaceState(null, '', '/settings/leave');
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
  leaveTypes = [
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
      probation_days: 90,
      allow_during_probation: false,
      carry_forward_limit: '5.00',
      carry_forward_expiry_months: 3,
      allow_negative_balance: false,
      max_negative_balance: '0.00',
      advance_notice_days: 2,
      max_consecutive_days: '10.00',
      requires_attachment: false,
      attachment_required_after_days: null,
      allow_half_day: true,
      count_intervening_non_working_days: false,
      is_active: true,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
      created_by: {id: 7, name: 'Org Owner', username: 'owner'},
      updated_by: {id: 7, name: 'Org Owner', username: 'owner'},
    },
  ];
  assignments = [
    {
      id: 50,
      scope_type: 'branch',
      branch: {id: 1, name: 'Kathmandu Main'},
      employee: null,
      leave_type: null,
      effective_from: null,
      effective_to: null,
      annual_quota_override: null,
      allocation_mode_override: '',
      monthly_accrual_rate_override: null,
      prorate_on_join_override: null,
      prorate_on_exit_override: null,
      probation_days_override: null,
      allow_during_probation_override: null,
      carry_forward_limit_override: null,
      carry_forward_expiry_months_override: null,
      allow_negative_balance_override: null,
      max_negative_balance_override: null,
      advance_notice_days_override: null,
      max_consecutive_days_override: null,
      requires_attachment_override: null,
      attachment_required_after_days_override: null,
      allow_half_day_override: null,
      count_intervening_non_working_days_override: null,
      weekly_off_days_override: null,
      primary_approver: {id: 22, name: 'Ram Manager', username: 'ram'},
      alternative_approver: {id: 7, name: 'Org Owner', username: 'owner'},
      is_active: true,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    },
  ];

  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, options?: RequestInit) => {
      const url = new URL(String(input), 'http://localhost');
      const path = url.pathname;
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
      if (path === '/api/workspace/leave/options/') {
        return json({
          permissions: {
            can_manage_types: bootstrapPerms.manage_branches,
            can_manage_assignments: bootstrapPerms.manage_employees,
            can_manage_org: bootstrapPerms.manage_branches,
          },
          leave_types: leaveTypes.filter(t => t.is_active),
          approvers,
          branches,
          employees,
        });
      }
      if (path === '/api/workspace/leave/types/' && method === 'GET') {
        return json({results: leaveTypes, count: leaveTypes.length, page: 1, page_size: 15, total_pages: 1});
      }
      if (path === '/api/workspace/leave/types/' && method === 'POST') {
        const created: LeaveTypeRecord = {
          ...leaveTypes[0],
          id: leaveTypes.length + 1,
          name: body.name,
          code: body.code,
          is_paid: body.is_paid,
          annual_quota: String(body.annual_quota),
        };
        leaveTypes.push(created);
        return json(created, 201);
      }
      if (path === '/api/workspace/leave/assignments/' && method === 'GET') {
        return json({results: assignments, count: assignments.length, page: 1, page_size: 15, total_pages: 1});
      }
      if (path === '/api/workspace/leave/assignments/' && method === 'POST') {
        const emp = body.employee ? employees.find(e => e.id === body.employee) || null : null;
        const br = body.branch ? branches.find(b => b.id === body.branch) || null : null;
        const created: LeavePolicyAssignmentRecord = {
          ...assignments[0],
          id: 51 + assignments.length,
          scope_type: emp ? 'employee' : 'branch',
          branch: br,
          employee: emp,
          primary_approver: approvers.find(a => a.id === body.primary_approver) || null,
          alternative_approver: approvers.find(a => a.id === body.alternative_approver) || null,
          weekly_off_days_override: body.weekly_off_days_override ?? null,
        };
        assignments.push(created);
        return json(created, 201);
      }
      if (path === '/api/workspace/leave/calculate-preview/' && method === 'POST') {
        return json({
          start_date: body.start_date,
          end_date: body.end_date,
          duration_type: body.duration_type,
          calendar_days: 3,
          working_days: 2,
          holiday_days: 0,
          weekly_off_days: 1,
          intervening_counted_days: 0,
          charged_days: '2.00',
          eligible: true,
          warnings: [],
          attachment_required: false,
          effective_policy: {
            leave_type_id: 1,
            leave_type_name: 'Annual Leave',
            leave_type_code: 'AL',
            is_paid: true,
            allocation_mode: 'opening',
            annual_quota: '18.00',
            weekly_off_days: ['sat'],
            weekly_off_source: 'organization',
            count_intervening_non_working_days: false,
            allow_half_day: true,
            advance_notice_days: 2,
            max_consecutive_days: '10.00',
            requires_attachment: false,
            assignment_sources: [],
          },
          entitlement: {
            year_start: '2026-01-01',
            year_end: '2026-12-31',
            as_of_date: '2026-12-01',
            allocation_mode: 'opening',
            annual_quota: '18.00',
            monthly_accrual_rate: '1.50',
            entitled_days: '18.00',
            prorated: false,
            in_probation: false,
            probation_ends_on: null,
            probation_eligible: true,
            carry_forward_limit: '5.00',
            carry_forward_expiry_months: 3,
            allow_negative_balance: false,
            max_negative_balance: '0.00',
          },
          approvers: {
            primary_approver: {id: 22, name: 'Ram Manager', username: 'ram'},
            alternative_approver: {id: 7, name: 'Org Owner', username: 'owner'},
            fallback_owner: {id: 7, name: 'Org Owner', username: 'owner'},
            effective_approvers: [{id: 22, name: 'Ram Manager', username: 'ram'}],
            self_approval_blocked: false,
          },
          day_breakdown: [
            {date: '2026-12-11', weekday_code: 'fri', weekday_label: 'Friday', day_type: 'working', counted: true, counted_by_intervening_rule: false, weight: '1.00', holiday_name: null, note: 'Working day'},
            {date: '2026-12-12', weekday_code: 'sat', weekday_label: 'Saturday', day_type: 'weekly_off', counted: false, counted_by_intervening_rule: false, weight: '0.00', holiday_name: null, note: 'Weekly off (Saturday)'},
            {date: '2026-12-13', weekday_code: 'sun', weekday_label: 'Sunday', day_type: 'working', counted: true, counted_by_intervening_rule: false, weight: '1.00', holiday_name: null, note: 'Working day'},
          ],
        });
      }
      throw new Error(`Unexpected request: ${path}`);
    })
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Settings -> Leave Policies tab & Calculator Drawer', () => {
  it('loads leave types and policy/approver overrides from backend', async () => {
    render(<App />);
    await screen.findAllByText('Annual Leave');
    expect(screen.getByRole('tab', {name: 'Leave Policies'}).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Ram Manager', {exact: false})).toBeTruthy();
  });

  it('allows organization owner to create a new leave type', async () => {
    render(<App />);
    await screen.findAllByText('Annual Leave');

    fireEvent.click(screen.getByRole('button', {name: 'Add Leave Type'}));
    const dialog = await screen.findByRole('dialog', {name: 'Create Leave Type'});
    fireEvent.change(within(dialog).getByLabelText('Leave Type Name'), {target: {value: 'Sick Leave'}});
    fireEvent.change(within(dialog).getByLabelText('Leave Type Code'), {target: {value: 'sl'}});
    fireEvent.change(within(dialog).getByLabelText('Annual Quota'), {target: {value: '12'}});
    fireEvent.click(within(dialog).getByRole('button', {name: 'Create Leave Type'}));

    await screen.findByText('Sick Leave');
    const post = requests.find(r => r.path === '/api/workspace/leave/types/' && r.method === 'POST');
    expect(post?.body).toMatchObject({name: 'Sick Leave', code: 'SL', annual_quota: '12'});
  });

  it('prevents selecting an employee as their own approver when adding an override', async () => {
    render(<App />);
    await screen.findAllByText('Annual Leave');

    fireEvent.click(screen.getByRole('button', {name: 'Add Override / Approver'}));
    const dialog = await screen.findByRole('dialog', {name: 'Add Policy / Approver Override'});
    fireEvent.change(within(dialog).getByLabelText('Assignment Target Scope'), {target: {value: 'employee'}});
    fireEvent.change(within(dialog).getByLabelText('Assignment Employee'), {target: {value: '11'}});

    const primarySelect = within(dialog).getByLabelText('Primary Approver') as HTMLSelectElement;
    const optionValues = Array.from(primarySelect.options).map(o => o.value);
    // Employee 11 has user_id 21 -> excluded from primary approver choices
    expect(optionValues).not.toContain('21');
    expect(optionValues).toContain('22');

    fireEvent.change(primarySelect, {target: {value: '22'}});
    fireEvent.click(within(dialog).getByRole('button', {name: 'Save Override'}));

    await waitFor(() =>
      expect(requests.some(r => r.path === '/api/workspace/leave/assignments/' && r.method === 'POST')).toBe(true)
    );
  });

  it('calculates working-day breakdown in the Leave Calculator preview drawer', async () => {
    render(<App />);
    await screen.findAllByText('Annual Leave');

    fireEvent.click(screen.getByRole('button', {name: 'Leave Calculator'}));
    const drawer = await screen.findByRole('dialog', {name: 'Leave Calculator Preview'});
    fireEvent.change(within(drawer).getByLabelText('Calculator Start Date'), {target: {value: '2026-12-11'}});
    fireEvent.change(within(drawer).getByLabelText('Calculator End Date'), {target: {value: '2026-12-13'}});
    fireEvent.click(within(drawer).getByRole('button', {name: 'Calculate Leave'}));

    await within(drawer).findByText('2.00');
    expect(within(drawer).getByText('Weekly off (Saturday)')).toBeTruthy();
    expect(within(drawer).getByText('Eligible under active policy')).toBeTruthy();
  });

  it('restricts write controls for regular employees while allowing calculator preview', async () => {
    currentUser = {
      id: 21,
      username: 'sita',
      first_name: 'Sita',
      last_name: 'Staff',
      email: '',
      user_type: 'branch_user',
      is_employee: true,
      branch: {id: 1, name: 'Kathmandu Main', code: 'ktm'},
      organization: {id: 1, name: 'Everest Ops'},
      employee: null,
      role: {id: 2, name: 'Staff'},
    };
    bootstrapPerms = {manage_branches: false, manage_employees: false, view_all_branches: false};

    render(<App />);
    await screen.findAllByText('Annual Leave');
    expect(screen.queryByRole('button', {name: 'Add Leave Type'})).toBeNull();
    expect(screen.queryByRole('button', {name: 'Add Override / Approver'})).toBeNull();
    expect(screen.getByRole('button', {name: 'Leave Calculator'})).toBeTruthy();
  });
});
