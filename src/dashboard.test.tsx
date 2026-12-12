// @vitest-environment jsdom
import React from 'react';
import {cleanup, render, screen, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {get} from './api/workspace';
import {DashboardPage} from './pages/DashboardPage';

const mockNavigate = vi.hoisted(() => vi.fn());

vi.mock('./api/workspace', () => ({get: vi.fn()}));
vi.mock('./context/AppContext', () => ({
  useApp: () => ({effectiveBranchId: 'all', navigate: mockNavigate}),
}));
vi.mock('./context/WorkspaceContext', () => ({
  useWorkspace: () => ({loading: false, error: '', data: {
    permissions: {manage_branches: true, manage_employees: true, view_all_branches: true},
    branches: [{id: 1, name: 'Main', status: 'Active'}],
    customer_branches: [{id: 1, name: 'Main', status: 'Active'}],
  }}),
}));
vi.mock('./navigation', () => ({visitUrl: vi.fn()}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(get).mockImplementation(async path => {
    if (path === 'crm/overview') return {
      period: {from: '2026-12-01', to: '2026-12-12'}, branch: null, generated_at: '2026-12-12',
      customers_registered: 12, inquiries_registered: 7, stages: [{stage: 'Won', count: 2}],
      conversion: {won: 2, lost: 1, eligible: 3, rate: '66.7'},
      sales: {count: 4, total: '25000.00'},
      follow_ups: {pending: 9, overdue: 2, upcoming: [], oldest_overdue: []},
      recent_sales: [], recent_activities: [],
    } as never;
    if (path === 'reports/overview') return {
      summary: {
        customer_registrations: 12, inquiries: 7, sales_count: 4, sales_value: '25000.00',
        projects: 5, work: 8, site_visits: 3, activities: 4, followups: 9,
        overdue_work: 2, overdue_followups: 2, daily_reports: 6, field_reports: 3, sms: 11,
        distributions: {
          'Project status': [{label: 'Active', count: 2}],
          'Work status': [{label: 'Assigned', count: 3}],
        },
      },
    } as never;
    if (path === 'calendar') return {events: []} as never;
    return {} as never;
  });
});

afterEach(() => cleanup());

it('shows a compact calendar beside the cross-module dashboard snapshot', async () => {
  render(<DashboardPage />);

  expect(await screen.findByRole('heading', {name: 'Calendar'})).toBeTruthy();
  expect(screen.getByText('Business snapshot')).toBeTruthy();
  expect(screen.getByText('Daily reports')).toBeTruthy();
  expect(screen.getByText('Field reports')).toBeTruthy();
  expect(screen.getByText('SMS records')).toBeTruthy();
  expect(screen.getByText('Projects created')).toBeTruthy();

  await waitFor(() => expect(get).toHaveBeenCalledWith(
    'reports/overview',
    expect.objectContaining({section: 'overview'}),
    expect.any(AbortSignal),
  ));
});
