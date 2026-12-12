// @vitest-environment jsdom
import React from 'react';
import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {beforeEach, expect, it, vi} from 'vitest';
import {CalendarPage} from './pages/CalendarPage';
import {get, mutate} from './api/workspace';

vi.mock('./api/workspace', () => ({get: vi.fn(), mutate: vi.fn()}));
vi.mock('./context/AppContext', () => ({useApp: () => ({effectiveBranchId: '1', navigate: vi.fn()})}));
vi.mock('./context/AuthContext', () => ({useAuth: () => ({user: {id: 20}})}));
vi.mock('./context/WorkspaceContext', () => ({
  useWorkspace: () => ({loading: false, data: {
    permissions: {manage_employees: true},
    branches: [{id: 1, name: 'Main', status: 'Active'}],
    employees: [{id: 3, name: 'Sam Engineer', user_id: 20, branch_id: 1, status: 'Active'}],
  }}),
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(get).mockImplementation(async path => {
    if (path === 'customers') return {results: [{id: 7, name: 'Sita', mobile: '9800000000'}], total_pages: 1} as never;
    if (path === 'inquiries') return {results: [{id: 15, requirements: 'Kitchen tiles', status: 'New Inquiry', branch: {id: 1, name: 'Main'}}], total_pages: 1} as never;
    if (path === 'calendar') return {events: []} as never;
    return {results: [], total_pages: 1} as never;
  });
  vi.mocked(mutate).mockResolvedValue({} as never);
});

it('schedules a customer follow-up from the calendar', async () => {
  render(<CalendarPage />);
  fireEvent.click(await screen.findByRole('button', {name: 'Schedule'}));
  fireEvent.change(screen.getByLabelText('Schedule type'), {target: {value: 'follow-up'}});
  fireEvent.change(screen.getByLabelText('Customer'), {target: {value: '7'}});
  await screen.findByRole('option', {name: /Kitchen tiles/});
  fireEvent.change(screen.getByLabelText('Inquiry'), {target: {value: '15'}});
  fireEvent.change(screen.getByLabelText('Date and time'), {target: {value: '2026-12-13T10:00'}});
  fireEvent.click(screen.getByRole('button', {name: 'Save schedule'}));

  await waitFor(() => expect(mutate).toHaveBeenCalledWith('follow-ups', expect.objectContaining({
    inquiry: 15, action: 'Call', assigned_employee: null,
    due_at: new Date('2026-12-13T10:00').toISOString(),
  })));
});
