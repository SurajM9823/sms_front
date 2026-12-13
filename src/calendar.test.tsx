// @vitest-environment jsdom
import React from 'react';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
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

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState({},'', '/calendar?date=2026-12-13');
  vi.mocked(get).mockImplementation(async path => {
    if (path === 'customers') return {results: [{
      id: 7, name: 'Sita', mobile: '9800000000', branch: {id: 1, name: 'Main'},
      address: 'Main street', delivery_address: 'Main street',
    }], total_pages: 1} as never;
    if (path === 'projects') return {results: [{
      id: 22, name: 'Kitchen renovation', customer: {id: 7, name: 'Sita', mobile: '9800000000'},
      branch: {id: 1, name: 'Main'}, assigned_employee: {id: 3, name: 'Sam Engineer'},
      inquiry_id: 15, inquiry: {id: 15, status: 'New Inquiry'}, site_address: 'Main street',
      status: 'Active',
    }], total_pages: 1} as never;
    if (path === 'inquiries') return {results: [{
      id: 15, requirements: 'Kitchen tiles', status: 'New Inquiry',
      branch: {id: 1, name: 'Main'}, customer_id: 7, customer_name: 'Sita',
      customer_mobile: '9800000000', customer_site_address: 'Main street',
      assigned_employee: {id: 3, name: 'Sam Engineer'}, projects: [],
    }], total_pages: 1} as never;
    if (path === 'calendar/events') return {results: [],count:0,truncated:false} as never;
    return {results: [], total_pages: 1} as never;
  });
  vi.mocked(mutate).mockResolvedValue({} as never);
});

it('schedules a customer follow-up from the calendar', async () => {
  render(<CalendarPage />);
  fireEvent.click(await screen.findByRole('button', {name: 'Schedule'}));
  fireEvent.change(screen.getByLabelText('Schedule type'), {target: {value: 'followup'}});
  fireEvent.focus(screen.getByLabelText(/^Customer/));
  fireEvent.click(await screen.findByRole('option',{name:/Sita/}));
  fireEvent.focus(screen.getByLabelText('Inquiry (required)'));
  fireEvent.click(await screen.findByRole('option',{name:/Kitchen tiles/}));
  fireEvent.change(screen.getByLabelText('Starts'), {target: {value: '2026-12-13T10:00'}});
  fireEvent.click(screen.getByRole('button', {name: 'Save schedule'}));

  await waitFor(() => expect(mutate).toHaveBeenCalledWith('follow-ups', expect.objectContaining({
    inquiry: 15, action: 'Call', assigned_employee: 3,
    due_at: '2026-12-13T04:15:00.000Z', calendar_end:'2026-12-13T05:15:00.000Z',
  })));
});

it('schedules an internal office task without customer or project', async () => {
  render(<CalendarPage />);
  fireEvent.click(await screen.findByRole('button', {name: 'Schedule'}));
  fireEvent.change(screen.getByLabelText('Title'), {target: {value: 'Arrange archive files'}});
  fireEvent.change(screen.getByLabelText('Scheduled activity'), {target: {value: 'Office task'}});
  fireEvent.change(screen.getByLabelText('Starts'), {target: {value: '2026-12-13T10:00'}});
  fireEvent.click(screen.getByRole('button', {name: 'Save schedule'}));
  await waitFor(() => expect(mutate).toHaveBeenCalledWith('work', expect.objectContaining({
    title: 'Arrange archive files', work_type: 'Office task', customer: null,
    project: null, assigned_employee: 3, branch: 1,
  })));
});

it('fills linked customer, inquiry, employee and map location from a selected project', async () => {
  render(<CalendarPage />);
  fireEvent.click(await screen.findByRole('button', {name: 'Schedule'}));
  fireEvent.focus(screen.getByLabelText('Project (optional)'));
  fireEvent.click(await screen.findByRole('option',{name:/Kitchen renovation/}));
  await waitFor(()=>expect((screen.getByLabelText('Inquiry (optional)') as HTMLInputElement).value).toContain('#15'));
  expect((screen.getByLabelText(/^Customer/) as HTMLInputElement).value).toBe('Sita');
  expect((screen.getByLabelText('Lead employee') as HTMLInputElement).value).toBe('Sam Engineer');
  expect((screen.getByLabelText('Site location') as HTMLInputElement).value).toBe('Main street');

  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok: true, json: async () => [{display_name: 'Market Road', lat: '27.700012345678', lon: '85.3000'}],
  }));
  fireEvent.click(screen.getByRole('button', {name: 'Choose site location on map'}));
  fireEvent.change(screen.getByLabelText('Search map area'),{target:{value:'Market'}});
  fireEvent.click(screen.getByRole('button', {name: 'Search map'}));
  fireEvent.click(await screen.findByRole('button', {name: /Market Road/}));

  fireEvent.change(screen.getByLabelText('Title'), {target: {value: 'Kitchen site visit'}});
  fireEvent.change(screen.getByLabelText('Scheduled activity'), {target: {value: 'Project issue'}});
  fireEvent.change(screen.getByLabelText('Starts'), {target: {value: '2026-12-13T10:00'}});
  fireEvent.click(screen.getByRole('button', {name: 'Save schedule'}));

  await waitFor(() => expect(mutate).toHaveBeenCalledWith('work', expect.objectContaining({
    customer: 7, branch: 1, inquiry: 15, project: 22, assigned_employee: 3,
    location: 'Market Road', latitude: '27.700012', longitude: '85.3000',
  })));
},10000);


it.each([['general', 'General work'], ['event', 'Calendar event']])('schedules %s without a customer, project or inquiry', async (kind, workType) => {
  render(<CalendarPage/>);
  fireEvent.click(await screen.findByRole('button', {name: 'Schedule'}));
  fireEvent.change(screen.getByLabelText('Schedule type'), {target: {value: kind}});
  expect(screen.queryByLabelText('Customer (optional)')).toBeNull();
  expect(screen.queryByLabelText('Inquiry (optional)')).toBeNull();
  expect(screen.queryByLabelText('Project (optional)')).toBeNull();
  fireEvent.change(screen.getByLabelText('Title'), {target: {value: 'Team planning'}});
  fireEvent.click(screen.getByRole('button', {name: 'Save schedule'}));
  await waitFor(() => expect(mutate).toHaveBeenCalledWith('work', expect.objectContaining({title: 'Team planning', work_type: workType, customer: null, project: null, inquiry: null})));
});
