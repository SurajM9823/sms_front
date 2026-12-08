// @vitest-environment jsdom
import React from 'react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import App from './App';
import type {AuthUser} from './api/auth';
import type {Workspace, BranchRecord, EmployeeRecord} from './api/workspace';

const branch: BranchRecord = {id: 1, name: 'Actual campus', code: 'actual', phone: '9800000000', email: '', address: 'Kathmandu', manager_name: '', status: 'Active', employee_count: 1, admin: null};
const employee: EmployeeRecord = {id: 11, employee_code: 'EMP1', first_name: 'Real', last_name: 'Teacher', full_name: 'Real Teacher', email: 'real@example.com', username: 'teacher', user_id: 7, branch: {id: 1, name: branch.name}, role: {id: 2, name: 'Employee'}, designation: {id: 3, name: 'Teacher'}, phone: '9800000000', department: 'Education', joined_on: '2026-01-01', date_of_birth: '1990-12-01', daily_report_required: true, address: '', status: 'Active'};
let user: AuthUser;
let workspace: Workspace;
let rows: BranchRecord[];
let employees: EmployeeRecord[];
let requests: {url: URL; method: string; body: Record<string, unknown>}[];
let onMutate: (path: string, body: Record<string, unknown>) => void;
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {status, headers: {'Content-Type': 'application/json'}});
function directory<T>(results: T[], url: URL) {
  const size = Number(url.searchParams.get('page_size') || 15), page = Number(url.searchParams.get('page') || 1);
  return {results: results.slice((page - 1) * size, page * size), count: results.length, page, page_size: size, total_pages: Math.max(1, Math.ceil(results.length / size))};
}
beforeEach(() => {
  user = {id: 7, username: 'admin', first_name: 'Actual', last_name: 'Admin', email: '', user_type: 'organization_owner', is_employee: false, branch: null, organization: {id: 1, name: 'Our school'}, employee: null, role: null};
  workspace = {permissions: {manage_branches: true, manage_employees: true, view_all_branches: true}, branches: [{id: 1, name: branch.name, status: 'Active'}, {id: 2, name: 'Second campus', status: 'Active'}], roles: [{id: 2, name: 'Employee'}], designations: [{id: 3, name: 'Teacher'}], employees: [{id: 11, name: employee.full_name, branch_id: 1, user_id: 7, status: 'Active'}]};
  rows = [branch]; employees = [employee]; requests = []; onMutate = () => {};
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async (input: string, options?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost'); const method = options?.method || 'GET';
    const body = options?.body ? JSON.parse(String(options.body)) : {};
    requests.push({url, method, body});
    if (url.pathname === '/api/auth/me/') return json({user});
    if (url.pathname === '/api/auth/csrf/') return json({csrfToken: 'token'});
    if (url.pathname === '/api/workspace/bootstrap/') return json(workspace);
    if (url.pathname === '/api/workspace/customers/' && method === 'GET') return json(directory([
      {id: 41, name: 'Sita Home', mobile: '9800000001', branch: {id: 1, name: branch.name}, customer_type: 'Homeowner', company: '', email: '', address: 'Kathmandu', delivery_address: 'New building', notes: '', status: 'Active', created_at: '2026-12-08T00:00:00Z', updated_at: '2026-12-08T00:00:00Z'},
    ], url));
    if (url.searchParams.get('format')) return new Response('export', {headers: {'Content-Type': url.searchParams.get('format') === 'print' ? 'text/html' : 'application/octet-stream'}});
    if (method !== 'GET') {onMutate(url.pathname, body); return json({id: 11, ...body});}
    if (url.pathname === '/api/workspace/branches/') {
      let filtered = rows.filter(row => row.name.toLowerCase().includes((url.searchParams.get('search') || '').toLowerCase()));
      if (url.searchParams.get('status') !== 'all') filtered = filtered.filter(row => row.status === url.searchParams.get('status'));
      return json(directory(filtered, url));
    }
    if (url.pathname === '/api/workspace/employees/') return json(directory(employees, url));
    if (url.pathname === '/api/workspace/available-users/') return json({results: [{id: 9, username: 'existing', first_name: 'Existing', last_name: 'User', email: '', branch_id: 1}, {id: 99, username: 'other-branch-user', first_name: 'Other', last_name: 'Branch', email: '', branch_id: 2}]});
    if (url.pathname.includes('/reports/')) return json(directory([], url));
    throw new Error(`Unexpected request: ${url}`);
  }));
  Object.defineProperty(URL, 'createObjectURL', {value: vi.fn(() => 'blob:export'), configurable: true});
  Object.defineProperty(URL, 'revokeObjectURL', {value: vi.fn(), configurable: true});
});
afterEach(() => {cleanup(); vi.unstubAllGlobals();});
async function navigate(name: string, heading: string) {
  render(<App />); await screen.findByRole('heading', {name: 'Dashboard'});
  fireEvent.click(screen.getAllByRole('button', {name})[0]);
  await screen.findByRole('heading', {name: heading});
  await waitFor(() => expect(screen.queryByText('Loading records...')).toBeNull());
}

describe('server-backed branch and employee pages', () => {
  it('hides every branch-management action for a branch administrator', async () => {
    user = {...user, user_type: 'branch_user', branch: {id: 1, name: branch.name, code: 'actual'}};
    workspace.permissions = {manage_branches: false, manage_employees: true, view_all_branches: false}; workspace.branches = [workspace.branches[0]];
    await navigate('Branches', 'Branches');
    expect(screen.queryByRole('button', {name: 'Add Branch'})).toBeNull();
    expect(screen.queryByRole('button', {name: 'Add admin'})).toBeNull();
    expect(screen.queryByRole('button', {name: 'Edit'})).toBeNull();
    expect(within(screen.getByRole('table')).getByText('Actual campus')).toBeTruthy();
  });

  it('uses server search, filters and pagination, resetting the page when filters change', async () => {
    rows = Array.from({length: 20}, (_, i) => ({...branch, id: i + 1, name: `Campus ${i}`}));
    await navigate('Branches', 'Branches');
    fireEvent.click(screen.getByRole('button', {name: 'Next'}));
    await waitFor(() => expect(requests.some(request => request.url.pathname.endsWith('/branches/') && request.url.searchParams.get('page') === '2')).toBe(true));
    fireEvent.change(screen.getByLabelText('Search branches'), {target: {value: 'Campus 1'}});
    await waitFor(() => {const last = requests.filter(request => request.url.pathname.endsWith('/branches/')).at(-1)!; expect(last.url.searchParams.get('search')).toBe('Campus 1'); expect(last.url.searchParams.get('page')).toBe('1');});
    fireEvent.change(screen.getByLabelText('Branch status filter'), {target: {value: 'Inactive'}});
    await waitFor(() => expect(requests.at(-1)?.url.searchParams.get('status')).toBe('Inactive'));
  });

  it('creates a branch with real administrator credentials in one request', async () => {
    await navigate('Branches', 'Branches');
    fireEvent.click(screen.getByRole('button', {name: 'Add Branch'}));
    const dialog = screen.getByRole('dialog');
    for (const [label, value] of Object.entries({name: 'New campus', code: 'new', Username: 'newadmin', 'First name': 'New', Password: 'Strong-password-8924', 'Confirm password': 'Strong-password-8924'})) fireEvent.change(within(dialog).getByLabelText(label), {target: {value}});
    fireEvent.click(within(dialog).getByRole('button', {name: 'Save branch'}));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const request = requests.find(request => request.method === 'POST' && request.url.pathname === '/api/workspace/branches/')!;
    expect(request.body.name).toBe('New campus');
    expect(request.body.admin).toMatchObject({username: 'newadmin', password1: 'Strong-password-8924'});
  });

  it('prints the complete filtered server result instead of just the displayed page', async () => {
    await navigate('Branches', 'Branches');
    fireEvent.change(screen.getByLabelText('Search branches'), {target: {value: 'Actual'}});
    await waitFor(() => expect(screen.queryByText('Loading records...')).toBeNull());
    fireEvent.click(screen.getByRole('button', {name: 'Print / PDF'}));
    await waitFor(() => expect(requests.some(request => request.url.searchParams.get('format') === 'print' && request.url.searchParams.get('search') === 'Actual' && !request.url.searchParams.has('page'))).toBe(true));
    document.querySelectorAll('iframe').forEach(frame => frame.remove());
  });

  it('automatically creates an employee login and sends the selected branch, role and designation', async () => {
    user = {...user, user_type: 'branch_user', branch: {id: 1, name: branch.name, code: 'actual'}};
    workspace.permissions = {manage_branches: false, manage_employees: true, view_all_branches: false}; workspace.branches = [workspace.branches[0]];
    await navigate('Employees', 'Employees');
    fireEvent.click(screen.getByRole('button', {name: 'Add employee'}));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByLabelText('Login account mode').getAttribute('value')).not.toBe('none');
    fireEvent.change(within(dialog).getByLabelText('Role'), {target: {value: '2'}});
    fireEvent.change(within(dialog).getByLabelText('Designation'), {target: {value: '3'}});
    for (const [label, value] of Object.entries({Username: 'newemployee', 'First name': 'New', Password: 'Strong-password-8924', 'Confirm password': 'Strong-password-8924'})) fireEvent.change(within(dialog).getByLabelText(label), {target: {value}});
    fireEvent.click(within(dialog).getByRole('button', {name: 'Create employee and user'}));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const request = requests.find(request => request.method === 'POST' && request.url.pathname.endsWith('/employees/'))!;
    expect(request.body).toMatchObject({branch: '1', role: '2', designation: '3', username: 'newemployee'});
    expect(JSON.stringify(localStorage)).not.toContain('Strong-password-8924');
  });

  it('allows linking only accounts displayed for the selected employee branch', async () => {
    await navigate('Employees', 'Employees'); fireEvent.click(screen.getByRole('button', {name: 'Add employee'}));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Employee branch'), {target: {value: '1'}});
    fireEvent.change(within(dialog).getByLabelText('Login account mode'), {target: {value: 'existing'}});
    await within(dialog).findByRole('option', {name: 'existing - Existing User'});
    expect(within(dialog).queryByRole('option', {name: /other-branch-user/})).toBeNull();
    expect(within(dialog).queryByLabelText('Password')).toBeNull();
  });

  it('saves and immediately selects a custom designation', async () => {
    onMutate = (path, body) => {if (path.endsWith('/lookups/designations/')) workspace = {...workspace, designations: [...workspace.designations, {id: 11, name: String(body.name)}]};};
    await navigate('Employees', 'Employees'); fireEvent.click(screen.getByRole('button', {name: 'Add employee'}));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Search Designation'), {target: {value: 'Librarian'}});
    fireEvent.click(within(dialog).getByRole('button', {name: 'Add custom: Librarian'}));
    await waitFor(() => expect((within(dialog).getByLabelText('Designation') as HTMLSelectElement).value).toBe('11'));
  });

  it('keeps ordinary employees in read-only directory mode', async () => {
    user = {...user, user_type: 'branch_user', branch: {id: 1, name: branch.name, code: 'actual'}};
    workspace.permissions = {manage_branches: false, manage_employees: false, view_all_branches: false}; workspace.branches = [workspace.branches[0]];
    await navigate('Employees', 'Employees');
    expect(screen.queryByRole('button', {name: 'Add employee'})).toBeNull();
    expect(screen.queryByRole('button', {name: 'Edit'})).toBeNull();
    expect(screen.queryByLabelText('Branches')).toBeNull();
    expect(screen.getByText('Real Teacher')).toBeTruthy();
  });

  it('loads real report and birthday filters instead of local reports', async () => {
    await navigate('Employees', 'Employees');
    fireEvent.click(screen.getByRole('button', {name: 'Birthdays'}));
    fireEvent.change(screen.getByLabelText('Birthday month'), {target: {value: '2'}});
    await waitFor(() => expect(requests.some(request => request.url.searchParams.get('month') === '2' && request.url.searchParams.get('birthday') === 'true')).toBe(true));
    fireEvent.click(screen.getByRole('button', {name: 'Daily reports'}));
    await waitFor(() => expect(requests.some(request => request.url.pathname === '/api/workspace/reports/daily/')).toBe(true));
    fireEvent.change(screen.getByLabelText('Report status'), {target: {value: 'missing'}});
    await waitFor(() => expect(requests.some(request => request.url.pathname === '/api/workspace/reports/missing/')).toBe(true));
  });
});

describe('persistent customers', () => {
  it('shows saved customer details and submits edits to the API', async () => {
    await navigate('Customers', 'Customers');
    fireEvent.click(screen.getByRole('button', {name: 'View'}));
    expect(screen.getByText('New building')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: 'Edit Customer'}));
    const modal = screen.getByRole('dialog');
    fireEvent.change(within(modal).getByLabelText('Customer name'), {target: {value: 'Sita Updated'}});
    fireEvent.click(within(modal).getByRole('button', {name: 'Save Changes'}));
    await screen.findByText('Customer updated successfully.');
    expect(requests.some(request => request.method === 'PATCH' && request.url.pathname === '/api/workspace/customers/41/' && request.body.name === 'Sita Updated')).toBe(true);
  });
  it('preserves entered fields and displays save errors', async () => {
    onMutate = () => {throw new Error('A customer with this mobile number already exists.');};
    await navigate('Customers', 'Customers');
    fireEvent.click(screen.getByRole('button', {name: 'Add Customer'}));
    const modal = screen.getByRole('dialog');
    fireEvent.change(within(modal).getByLabelText('Customer name'), {target: {value: 'Duplicate'}});
    fireEvent.change(within(modal).getByLabelText('Mobile number'), {target: {value: '+9779800000001'}});
    fireEvent.change(within(modal).getByLabelText('Branch'), {target: {value: '1'}});
    fireEvent.click(within(modal).getByRole('button', {name: 'Add Customer'}));
    await within(modal).findByText('A customer with this mobile number already exists.');
    expect((within(modal).getByLabelText('Customer name') as HTMLInputElement).value).toBe('Duplicate');
    expect(screen.queryByText('Customer added successfully.')).toBeNull();
  });
});
