// @vitest-environment jsdom
import React from 'react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {act, cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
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
let followUpCompleted = false;
let followUpCancelled = false;
let inquiryStage = 'New Inquiry';
let saleRecorded = false;
let interactionRecorded = false;
let inquiryProjects: {id:number;name:string;status:string}[] = [];
let overviewFails = false;
let overviewHasFinalized = true;
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {status, headers: {'Content-Type': 'application/json'}});
function directory<T>(results: T[], url: URL) {
  const size = Number(url.searchParams.get('page_size') || 15), page = Number(url.searchParams.get('page') || 1);
  return {results: results.slice((page - 1) * size, page * size), count: results.length, page, page_size: size, total_pages: Math.max(1, Math.ceil(results.length / size))};
}
beforeEach(() => { window.history.replaceState(null, '', '/');
  user = {id: 7, username: 'admin', first_name: 'Actual', last_name: 'Admin', email: '', user_type: 'organization_owner', is_employee: false, branch: null, organization: {id: 1, name: 'Our school'}, employee: null, role: null};
  workspace = {permissions: {manage_branches: true, manage_employees: true, view_all_branches: true}, branches: [{id: 1, name: branch.name, status: 'Active'}, {id: 2, name: 'Second campus', status: 'Active'}], roles: [{id: 2, name: 'Employee'}], designations: [{id: 3, name: 'Teacher'}], employees: [{id: 11, name: employee.full_name, branch_id: 1, user_id: 7, status: 'Active'}]};
  rows = [branch]; employees = [employee]; requests = []; onMutate = () => {};
  localStorage.clear();
  followUpCompleted = false;
  followUpCancelled = false;
  inquiryStage = 'New Inquiry';
  saleRecorded = false;
  interactionRecorded = false;
  inquiryProjects = [];
  overviewFails = false; overviewHasFinalized = true;
  vi.stubGlobal('fetch', vi.fn(async (input: string, options?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost'); const method = options?.method || 'GET';
    const body = options?.body && !(typeof FormData !== 'undefined' && options.body instanceof FormData) ? JSON.parse(String(options.body)) : {};
    requests.push({url, method, body});
    if (url.hostname === 'nominatim.openstreetmap.org') return json([{display_name: 'Thamel, Kathmandu, Nepal', lat: '27.7152', lon: '85.3123'}]);
    if (url.pathname === '/api/auth/me/') return json({user});
    if (url.pathname === '/api/auth/csrf/') return json({csrfToken: 'token'});
    if (url.pathname === '/api/workspace/inventory/products/') return json(directory([{id:1,name:'Bathroom tiles',sku:'BT1',unit:'box',selling_price:'5000.00',quantity:'100',stocks:[],version:0,category:null,active:true,reorder_level:'0'}],url));
    if (url.pathname === '/api/workspace/bootstrap/') return json(workspace);
    if (url.pathname === '/api/workspace/calendar/events/') return json({results:[],count:0,truncated:false,timezone:'Asia/Kathmandu'});
    if (url.pathname === '/api/workspace/dashboard/') {
      const section=url.searchParams.get('section');
      if(section==='overview') return overviewFails?json({error:'Unable to load dashboard.'},503):json({scope:'Organization',departments:[],cards:[{key:'new_customers',label:'New customers',value:3,previous:1,change:'200.0'},{key:'sales',label:'Recorded sales · NPR',value:'15000.50',previous:'10000.00',change:'50.0'}]});
      if(section==='sales')return json({total:'15000.50',count:2,trend:[],branches:[],categories:[]});
      if(section==='crm')return json({stages:[],sources:[],conversion:{won:overviewHasFinalized?2:0,lost:overviewHasFinalized?1:0,rate:overviewHasFinalized?'66.7':null},followups:{statuses:[],outcomes:[],completion_rate:null,rescheduled:0}});
      if(section==='projects')return json({health:[],attention:[],health_truncated:false});
      if(section==='operations')return json({today:'2026-12-12',counts:{'Overdue tasks':1},alerts:[],missing:[]});
      if(section==='customers')return json({recent:[],active:[],repeat_customers:0,multiple_inquiries:0,lost_opportunities:0});
      if(section==='communications')return json({sms_available:false});
      return json({...directory([],url),columns:[]});
    }
    if (url.pathname === '/api/workspace/crm/overview/') return overviewFails ? json({error: 'Unable to load the CRM overview. Please retry.'}, 503) : json({
      period: {from: url.searchParams.get('from'), to: url.searchParams.get('to')}, branch: null, generated_at: '2026-12-09T00:00:00Z',
      customers_registered: 3, inquiries_registered: 5, stages: [{stage: 'Won', count: overviewHasFinalized ? 2 : 0}, {stage: 'Lost', count: overviewHasFinalized ? 1 : 0}, {stage: 'Contacted', count: 2}],
      conversion: {won: overviewHasFinalized ? 2 : 0, lost: overviewHasFinalized ? 1 : 0, eligible: overviewHasFinalized ? 3 : 0, rate: overviewHasFinalized ? '66.7' : null},
      sales: {count: 2, total: '15000.50'}, follow_ups: {pending: 4, overdue: 1, upcoming: [], oldest_overdue: []}, recent_sales: [], recent_activities: [],
    });
    if (url.pathname === '/api/workspace/customers/41/' && method === 'GET') return json({id: 41, name: 'Sita Home', mobile: '9800000001', branch: {id: 1, name: branch.name}, customer_type: 'Homeowner', company: '', email: '', address: 'Kathmandu', delivery_address: 'New building', notes: '', status: 'Active', created_at: '2026-12-08T00:00:00Z', updated_at: '2026-12-08T00:00:00Z', can_edit: true});
    if (url.pathname === '/api/workspace/sales/' && method === 'GET') return json(directory(saleRecorded ? [
      {id: 111, customer: {id: 41, name: 'Sita Home', mobile: '9800000001'}, inquiry: {id: 71, status: 'Won', requirements: 'Bathroom tiles'}, branch: {id: 1, name: branch.name}, employee: {id: 11, name: 'Real Teacher'}, date: '2026-12-09', reference: 'INV-111', amount: '5000.00', notes: 'Bathroom tiles purchase', recorded_by: 'Actual Admin', created_at: '2026-12-09T00:00:00Z'},
    ] : [], url));
    if (url.pathname === '/api/workspace/follow-ups/' && method === 'GET') return json(directory([
      {id: 81, inquiry_id: 71, customer_id: 41, customer_name: 'Sita Home', customer_mobile: '9800000001', branch: {id: 1, name: branch.name},
       action: 'Call', due_at: '2020-01-01T00:00:00Z', priority: 'High', notes: 'Discuss tiles', assigned_employee: {id: 11, name: 'Real Teacher'},
       status: followUpCancelled ? 'Cancelled' : followUpCompleted ? 'Completed' : 'Pending', overdue: !followUpCompleted && !followUpCancelled, outcome: followUpCompleted ? 'Customer interested' : '', outcome_notes: followUpCompleted ? 'Quotation requested' : '',
       created_by: 'Actual Admin', completed_by: followUpCompleted ? 'Actual Admin' : null, completed_at: followUpCompleted ? '2026-12-09T00:00:00Z' : null, previous_id: null, version: 0, can_complete: !followUpCompleted && !followUpCancelled,
       can_reschedule: !followUpCompleted && !followUpCancelled, can_cancel: !followUpCompleted && !followUpCancelled, cancelled_by: followUpCancelled ? 'Actual Admin' : null, cancelled_at: followUpCancelled ? '2026-12-09T00:00:00Z' : null, cancellation_reason: followUpCancelled ? 'Customer postponed the work' : ''},
    ], url));
    if (url.pathname === '/api/workspace/follow-ups/81/history/' && method === 'GET') return json(directory([
      {id: 91, kind: 'Rescheduled', old_due_at: '2020-01-01T00:00:00Z', new_due_at: '2030-01-01T00:00:00Z', old_status: 'Pending', new_status: 'Pending', reason: 'Customer requested another time', changed_by: 'Actual Admin', changed_at: '2026-12-09T00:00:00Z'},
    ], url));
    if (url.pathname === '/api/workspace/inquiries/' && method === 'GET') return json(directory([
      {id: 71, can_record_sale: true, can_convert_project: !inquiryProjects.length && inquiryStage !== 'Lost', projects: inquiryProjects, sales_count: saleRecorded ? 1 : 0, sales_total: saleRecorded ? '5000.00' : '0.00', can_schedule: inquiryStage !== 'Lost', can_update_stage: user.user_type === 'organization_owner' && inquiryStage !== 'Won', version: 0, loss_reason: inquiryStage === 'Lost' ? 'Price too high' : '', pending_follow_up_count: 2, customer_id: 41, customer_name: 'Sita Home', customer_mobile: '9800000001', customer_site_address: 'New building', branch: {id: 1, name: branch.name}, source: 'Phone inquiry', requirements: 'Bathroom tiles', interested_in: 'Tiles', status: inquiryStage, registered_by: 'Actual Admin', assigned_employee: {id: 11, name: 'Real Teacher'}, assigned_employees: [{id:11,name:'Real Teacher'}], estimated_value: '5000.00', next_follow_up: null, created_at: '2026-12-09T00:00:00Z'},
    ], url));
    if (url.pathname === '/api/workspace/inquiries/71/stage-history/' && method === 'GET') return json(directory([
      {id: 101, from_stage: 'New Inquiry', to_stage: 'Contacted', reason: 'Customer requirements discussed', loss_reason: '', changed_by: 'Actual Admin', changed_at: '2026-12-09T00:00:00Z'},
    ], url));
    if (url.pathname.endsWith('/activities/') && method === 'GET') return json(directory([
      {id: 72, inquiry_id: 71, activity_type: 'Phone call', notes: 'Bathroom tiles', branch: {id: 1, name: branch.name}, recorded_by: 'Actual Admin', occurred_at: '2026-12-09T00:00:00Z'},
      ...(interactionRecorded ? [{id: 121, inquiry_id: null, activity_type: 'Meeting', notes: 'Discussed delivery timing', branch: {id: 1, name: branch.name}, recorded_by: 'Actual Admin', occurred_at: '2026-12-09T00:00:00Z', created_at: '2026-12-09T00:00:00Z', is_initial: false}] : []),
    ], url));
    if (url.pathname === '/api/workspace/product-categories/' && method === 'GET') return json({results: [{id: 1, name: 'Tiles'}, {id: 2, name: 'Marble'}]});
    if (url.pathname === '/api/workspace/customer-types/' && method === 'GET') return json({results: ['Homeowner', 'Contractor', 'Architect', 'Interior Designer', 'Builder / Developer', 'Dealer / Retailer', 'Business']});
    if (url.pathname === '/api/workspace/customers/' && method === 'GET') return json(directory([
      {id: 41, can_edit: user.user_type === 'organization_owner', name: 'Sita Home', mobile: '9800000001', branch: {id: 1, name: branch.name}, customer_type: 'Homeowner', company: '', email: '', address: 'Kathmandu', delivery_address: 'New building', notes: '', status: 'Active', created_at: '2026-12-08T00:00:00Z', updated_at: '2026-12-08T00:00:00Z'},
    ], url));
    if (url.searchParams.get('format')) return new Response('export', {headers: {'Content-Type': url.searchParams.get('format') === 'print' ? 'text/html' : 'application/octet-stream'}});
    if (url.pathname === '/api/workspace/inquiries/71/convert-project/' && method === 'POST') {
      onMutate(url.pathname, body);
      inquiryProjects = [{id: 201, name: 'Sita Home - Tiles', status: 'Planned'}];
      return json({created: true, project: {id: 201, name: 'Sita Home - Tiles'}}, 201);
    }
    if (url.pathname === '/api/workspace/work/' && method === 'POST') {
      onMutate(url.pathname, body);
      return json({id: 301, ...body}, 201);
    }
    if (url.pathname === '/api/workspace/work/301/attachments/' && method === 'POST') return json({id: 401, name: 'visit.pdf'}, 201);
    if (method !== 'GET') {onMutate(url.pathname, body); return json({id: 11, ...body});}
    if (url.pathname === '/api/workspace/branches/') {
      let filtered = rows.filter(row => row.name.toLowerCase().includes((url.searchParams.get('search') || '').toLowerCase()));
      if (url.searchParams.get('status') !== 'all') filtered = filtered.filter(row => row.status === url.searchParams.get('status'));
      return json(directory(filtered, url));
    }
    if (url.pathname === '/api/workspace/employees/') return json(directory(employees, url));
    if (url.pathname === '/api/workspace/available-users/') return json({results: [{id: 9, username: 'existing', first_name: 'Existing', last_name: 'User', email: '', branch_id: 1}, {id: 99, username: 'other-branch-user', first_name: 'Other', last_name: 'Branch', email: '', branch_id: 2}]});
    if (url.pathname.includes('/reports/')) return json(directory([], url));
    if (url.pathname === '/api/workspace/custom-forms/') return json(directory([], url));
    throw new Error(`Unexpected request: ${url}`);
  }));
  Object.defineProperty(URL, 'createObjectURL', {value: vi.fn(() => 'blob:export'), configurable: true});
  Object.defineProperty(URL, 'revokeObjectURL', {value: vi.fn(), configurable: true});
});
afterEach(() => {cleanup(); vi.unstubAllGlobals();});
async function navigate(name: string, heading: string) {
  render(<App />); await screen.findByRole('heading', {name: 'Dashboard'});
  fireEvent.click(screen.getAllByRole('link', {name})[0]);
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

describe('report section navigation', () => {
  it('uses a dropdown to switch report sections', async () => {
    await navigate('Reports', 'Reports');
    const section = screen.getByLabelText('Report section') as HTMLSelectElement;
    expect(section.value).toBe('overview');
    fireEvent.change(section, {target: {value: 'customers'}});
    await waitFor(() => expect(window.location.pathname).toBe('/reports/customers'));
    expect((screen.getByLabelText('Report section') as HTMLSelectElement).value).toBe('customers');
    expect(screen.queryByRole('button', {name: 'Overall overview'})).toBeNull();
  });
  it('opens the employee daily work report with today selected and searchable employees', async () => {
    await navigate('Reports', 'Reports');
    fireEvent.change(screen.getByLabelText('Report section'), {target: {value: 'employee-work'}});
    await waitFor(() => expect(window.location.pathname).toBe('/reports/employee-work'));
    expect(await screen.findByLabelText('Find employee')).toBeTruthy();
    const today = new Date();
    const day = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
    await waitFor(() => expect(requests.some(request =>
      request.url.pathname === '/api/workspace/reports/overview/' &&
      request.url.searchParams.get('section') === 'employee-work' &&
      request.url.searchParams.get('from') === day &&
      request.url.searchParams.get('to') === day,
    )).toBe(true));
    fireEvent.change(screen.getByLabelText('Find employee'), {target: {value: 'Real'}});
    fireEvent.change(screen.getByLabelText('Report employee'), {target: {value: '11'}});
    fireEvent.click(screen.getByRole('button', {name: 'Apply report filters'}));
    await waitFor(() => expect(requests.some(request =>
      request.url.pathname === '/api/workspace/reports/overview/' &&
      request.url.searchParams.get('section') === 'employee-work' &&
      request.url.searchParams.get('employee') === '11',
    )).toBe(true));
  });
});

describe('persistent customers', () => {
  it('shows saved customer details and submits edits to the API', async () => {
    await navigate('Customers', 'Customers');
    fireEvent.click(screen.getByRole('button', {name: 'View'}));
    expect(within(screen.getByRole('dialog')).getByText('New building')).toBeTruthy();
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

describe('searchable customer types', () => {
  it('searches existing types and adds a reusable custom type inline', async () => {
    await navigate('Customers', 'Customers');
    fireEvent.click(screen.getByRole('button', {name: 'Add Customer'}));
    const modal = screen.getByRole('dialog');
    const input = within(modal).getByRole('combobox', {name: 'Customer type'});
    fireEvent.change(input, {target: {value: 'Interior'}});
    expect(within(modal).getByRole('option', {name: 'Interior Designer'})).toBeTruthy();
    fireEvent.click(within(modal).getByRole('option', {name: 'Interior Designer'}));
    expect((input as HTMLInputElement).value).toBe('Interior Designer');
    fireEvent.change(input, {target: {value: 'Plumbing Installer'}});
    fireEvent.click(within(modal).getByRole('option', {name: 'Add custom type: Plumbing Installer'}));
    await within(modal).findByText('Customer type "Plumbing Installer" added.');
    expect(requests.some(request => request.url.pathname === '/api/workspace/customer-types/' && request.method === 'POST' && request.body.name === 'Plumbing Installer')).toBe(true);
    expect((input as HTMLInputElement).value).toBe('Plumbing Installer');
    fireEvent.focus(input);
    expect(within(modal).queryByRole('option', {name: 'Add custom type: Plumbing Installer'})).toBeNull();
  });
  it('shows creation failures and keeps the typed custom name', async () => {
    onMutate = () => {throw new Error('Unable to add type. Retry.');};
    await navigate('Customers', 'Customers');
    fireEvent.click(screen.getByRole('button', {name: 'Add Customer'}));
    const modal = screen.getByRole('dialog');
    const input = within(modal).getByRole('combobox', {name: 'Customer type'});
    fireEvent.change(input, {target: {value: 'Installer'}});
    fireEvent.keyDown(input, {key: 'Enter'});
    await within(modal).findByRole('alert');
    expect(within(modal).getByText('Unable to add type. Retry.')).toBeTruthy();
    expect((input as HTMLInputElement).value).toBe('Installer');
  });
});

describe('shared customer directory', () => {
  it('lets branch users search other branches without exposing edit actions', async () => {
    user = {...user, user_type: 'branch_user', branch: {id: 2, name: 'Second campus', code: 'second'}};
    workspace.customer_branches = [...workspace.branches];
    workspace.branches = [workspace.branches[1]];
    workspace.permissions = {manage_branches: false, manage_employees: false, view_all_branches: false};
    await navigate('Customers', 'Customers');
    expect(requests.some(request => request.url.pathname === '/api/workspace/customers/' && request.url.searchParams.get('branch') === 'all')).toBe(true);
    expect(screen.getByRole('button', {name: 'Sita Home'})).toBeTruthy();
    expect(screen.queryByRole('button', {name: 'Edit'})).toBeNull();
    fireEvent.change(screen.getByLabelText('Customer branch'), {target: {value: '1'}});
    await waitFor(() => expect(requests.some(request => request.url.pathname === '/api/workspace/customers/' && request.url.searchParams.get('branch') === '1')).toBe(true));
    fireEvent.click(screen.getByRole('button', {name: 'View'}));
    expect(screen.queryByRole('button', {name: 'Edit Customer'})).toBeNull();
    expect(screen.getByText(/Contact the registering branch/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: 'Close drawer'}));
    fireEvent.click(screen.getByRole('button', {name: 'Add Customer'}));
    const modal = screen.getByRole('dialog');
    expect((within(modal).getByLabelText('Branch') as HTMLSelectElement).value).toBe('2');
    expect(within(modal).queryByRole('option', {name: 'Actual campus'})).toBeNull();
  });
});

it('reuses another branch customer in Sales while retaining the sale branch', async () => {
  user = {...user, user_type: 'branch_user', branch: {id: 2, name: 'Second campus', code: 'second'}};
  workspace.customer_branches = [...workspace.branches];
  workspace.branches = [workspace.branches[1]];
  workspace.permissions = {manage_branches: false, manage_employees: false, view_all_branches: false};
  await navigate('Sales', 'Sales');
  fireEvent.click(screen.getByRole('button', {name: 'Record Sale'}));
  const dialog = screen.getByRole('dialog');
  const search = within(dialog).getByLabelText('Find sale customer');
  fireEvent.focus(search);
  const choice = await within(dialog).findByRole('button', {name: /Sita Home/});
  expect(choice.textContent).toContain('9800000001');
  fireEvent.click(choice);
  expect((within(dialog).getByLabelText('Selling branch') as HTMLSelectElement).value).toBe('2');
});

describe('inquiry registration and history', () => {
  it('registers an inquiry for an existing shared customer with employee assignment', async () => {
    await navigate('Customers', 'Customers');
    fireEvent.click(screen.getByRole('button', {name: 'Record Inquiry'}));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(await within(dialog).findByRole('button', {name: /Sita Home.*9800000001/}));
    fireEvent.change(within(dialog).getByLabelText('Inquiry branch'), {target: {value: '1'}});
    fireEvent.click(within(dialog).getByRole('button', {name: 'Assigned employees'}));
    fireEvent.click(within(dialog).getByRole('checkbox', {name: 'Real Teacher'}));
    fireEvent.change(within(dialog).getByLabelText('How did this interaction happen?'), {target: {value: 'Phone inquiry'}});
    fireEvent.change(within(dialog).getByLabelText('Customer requirements'), {target: {value: 'Bathroom tiles'}});
    fireEvent.click(within(dialog).getByRole('button', {name: 'Save Inquiry'}));
    await screen.findByText('Inquiry and initial interaction saved successfully.');
    const request = requests.find(request => request.url.pathname === '/api/workspace/inquiries/' && request.method === 'POST');
    expect(request?.body.customer_id).toBe(41);
    expect(request?.body.assigned_employees).toEqual([11]);
    expect(request?.body.source).toBe('Phone inquiry');
    expect(request?.body.request_id).toBeTruthy();
    expect(request?.body.new_customer).toBeUndefined();
  });
  it('keeps new customer and inquiry input on failure and reuses the retry reference', async () => {
    onMutate = () => {throw new Error('Please check the mobile number.');};
    await navigate('Customers', 'Customers');
    fireEvent.click(screen.getByRole('button', {name: 'Record Inquiry'}));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByLabelText('New customer'));
    fireEvent.change(within(dialog).getByLabelText('Customer name'), {target: {value: 'New Person'}});
    fireEvent.change(within(dialog).getByLabelText('Mobile number'), {target: {value: '9800000009'}});
    fireEvent.change(within(dialog).getByLabelText('Inquiry branch'), {target: {value: '1'}});
    fireEvent.change(within(dialog).getByLabelText('How did this interaction happen?'), {target: {value: 'Employee site visit'}});
    fireEvent.change(within(dialog).getByLabelText('Customer requirements'), {target: {value: 'Site measurement'}});
    fireEvent.click(within(dialog).getByRole('button', {name: 'Save Inquiry'}));
    await within(dialog).findByText('Please check the mobile number.');
    expect((within(dialog).getByLabelText('Customer name') as HTMLInputElement).value).toBe('New Person');
    fireEvent.click(within(dialog).getByRole('button', {name: 'Save Inquiry'}));
    await waitFor(() => expect(requests.filter(request => request.url.pathname === '/api/workspace/inquiries/' && request.method === 'POST').length).toBe(2));
    const attempts = requests.filter(request => request.url.pathname === '/api/workspace/inquiries/' && request.method === 'POST');
    expect(attempts[0].body.request_id).toBe(attempts[1].body.request_id);
    expect(attempts[0].body.new_customer).toEqual({name: 'New Person', mobile: '9800000009', customer_type: 'Homeowner', address: '', email: ''});
  });
  it('shows persistent inquiry and actual interaction history on the customer profile', async () => {
    await navigate('Customers', 'Customers');
    fireEvent.click(screen.getByRole('button', {name: 'View'}));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', {name: 'Inquiries'}));
    await within(dialog).findByText(/Registered by Actual Admin/);
    expect(within(dialog).getByRole('cell', {name: /Phone inquiry/})).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', {name: 'Activity History'}));
    await within(dialog).findByRole('cell', {name: /Phone call/});
    expect(within(dialog).queryByRole('cell', {name: /Showroom visit/})).toBeNull();
  });
});

describe('persistent follow-up workflow', () => {
  it('converts an inquiry into a linked project and exposes the project link', async () => {
    await navigate('Customers', 'Customers');
    fireEvent.click(screen.getByRole('button', {name: 'Inquiries'}));
    fireEvent.click(await screen.findByRole('button', {name: 'Convert to project'}));
    await screen.findByText('Project created from inquiry #71.');
    expect(requests.some(request => request.url.pathname === '/api/workspace/inquiries/71/convert-project/' && request.method === 'POST')).toBe(true);
    expect(await screen.findByRole('button', {name: 'Open project #201'})).toBeTruthy();
  });
  it('plans a site visit in the inquiry page with customer and inquiry prefilled', async () => {
    await navigate('Customers', 'Customers');
    fireEvent.click(screen.getByRole('button', {name: 'Inquiries'}));
    fireEvent.click(await screen.findByRole('button', {name: 'Plan site visit / work'}));
    const dialog = screen.getByRole('dialog');
    expect((within(dialog).getByLabelText('Customer') as HTMLInputElement).value).toContain('Sita Home');
    expect((within(dialog).getByLabelText('Title') as HTMLInputElement).value).toBe('Site visit for inquiry #71');
    expect((within(dialog).getByLabelText('Site location') as HTMLInputElement).value).toBe('New building');
    fireEvent.click(within(dialog).getByRole('button', {name: 'Choose site location on map'}));
    fireEvent.change(within(dialog).getByLabelText('Search map area'), {target: {value: 'Thamel Kathmandu'}});
    fireEvent.click(within(dialog).getByRole('button', {name: 'Search map'}));
    fireEvent.click(await within(dialog).findByRole('button', {name: /Thamel, Kathmandu, Nepal/}));
    expect((within(dialog).getByLabelText('Site location') as HTMLInputElement).value).toBe('Thamel, Kathmandu, Nepal');
    fireEvent.change(within(dialog).getByLabelText('Visit photos or documents'), {target: {files: [
      new File(['%PDF-1.4 plan one'], 'plan-one.pdf', {type: 'application/pdf'}),
      new File(['%PDF-1.4 plan two'], 'plan-two.pdf', {type: 'application/pdf'}),
    ]}});
    fireEvent.click(within(dialog).getByRole('button', {name: 'Schedule site visit'}));
    await screen.findByText('Site visit #301 scheduled and linked to inquiry #71.');
    expect(window.location.pathname).toBe('/inquiries');
    const request = requests.find(item => item.url.pathname === '/api/workspace/work/' && item.method === 'POST');
    expect(request?.body.customer).toBe(41);
    expect(request?.body.inquiry).toBe(71);
    expect(request?.body.branch).toBe(1);
    expect(request?.body.assigned_employee).toBe(11);
    expect(request?.body.instructions).toBe('Bathroom tiles');
    expect(request?.body.latitude).toBe('27.7152');
    expect(request?.body.longitude).toBe('85.3123');
    expect(requests.filter(item => item.url.pathname === '/api/workspace/work/301/attachments/' && item.method === 'POST')).toHaveLength(2);
  });
  it('schedules an inquiry action with date, priority and employee', async () => {
    await navigate('Customers', 'Customers');
    fireEvent.click(screen.getByRole('button', {name: 'Inquiries'}));
    fireEvent.click(await screen.findByRole('button', {name: 'Schedule follow-up'}));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Follow-up date and time'), {target: {value: '2030-01-01T10:00'}});
    fireEvent.change(within(dialog).getByLabelText('Priority'), {target: {value: 'High'}});
    fireEvent.click(within(dialog).getByRole('button', {name: 'Save Follow-up'}));
    await screen.findByText('Follow-up scheduled successfully.');
    const saved = requests.find(request => request.url.pathname === '/api/workspace/follow-ups/' && request.method === 'POST');
    expect(saved?.body.inquiry).toBe(71);
    expect(saved?.body.priority).toBe('High');
    expect(saved?.body.assigned_employee).toBe('11');
    expect(saved?.body.request_id).toBeTruthy();
  });
  it('shows overdue work and requires an outcome before completion', async () => {
    onMutate = path => {if (path.endsWith('/complete/')) followUpCompleted = true;};
    await navigate('Customers', 'Customers');
    fireEvent.click(screen.getByRole('button', {name: 'Follow-ups'}));
    fireEvent.change(await screen.findByLabelText('Follow-up status'), {target: {value: 'Overdue'}});
    await screen.findByText(/Overdue.*High/);
    fireEvent.click(screen.getByRole('button', {name: 'Complete'}));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', {name: 'Complete Follow-up'}));
    expect(requests.some(request => request.url.pathname.endsWith('/complete/'))).toBe(false);
    fireEvent.change(within(dialog).getByLabelText('Follow-up outcome'), {target: {value: 'Customer interested'}});
    fireEvent.change(within(dialog).getByLabelText('Outcome notes'), {target: {value: 'Quotation requested'}});
    fireEvent.click(within(dialog).getByRole('button', {name: 'Complete Follow-up'}));
    await screen.findByText('Follow-up completed and customer history updated.');
    expect(requests.some(request => request.url.pathname === '/api/workspace/follow-ups/81/complete/' && request.body.outcome_notes === 'Quotation requested')).toBe(true);
  });
  it('keeps completion notes and next action when saving fails', async () => {
    onMutate = () => {throw new Error('Unable to complete follow-up. Please retry.');};
    await navigate('Customers', 'Customers');
    fireEvent.click(screen.getByRole('button', {name: 'Follow-ups'}));
    fireEvent.click(await screen.findByRole('button', {name: 'Complete'}));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Follow-up outcome'), {target: {value: 'Needs site visit'}});
    fireEvent.change(within(dialog).getByLabelText('Outcome notes'), {target: {value: 'Measurement required'}});
    fireEvent.click(within(dialog).getByLabelText('Schedule next follow-up'));
    fireEvent.change(within(dialog).getByLabelText('Next action'), {target: {value: 'Site visit'}});
    fireEvent.change(within(dialog).getByLabelText('Follow-up date and time'), {target: {value: '2030-01-01T10:00'}});
    fireEvent.click(within(dialog).getByRole('button', {name: 'Complete Follow-up'}));
    await within(dialog).findByText('Unable to complete follow-up. Please retry.');
    expect((within(dialog).getByLabelText('Outcome notes') as HTMLTextAreaElement).value).toBe('Measurement required');
    expect((within(dialog).getByLabelText('Next action') as HTMLSelectElement).value).toBe('Site visit');
    expect(screen.queryByText('Follow-up completed and customer history updated.')).toBeNull();
  });
});

describe('follow-up schedule changes', () => {
  it('reschedules with a reason and the displayed record version', async () => {
    await navigate('Customers', 'Customers');
    fireEvent.click(screen.getByRole('button', {name: 'Follow-ups'}));
    fireEvent.click(await screen.findByRole('button', {name: 'Reschedule'}));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('New follow-up date and time'), {target: {value: '2030-01-01T11:00'}});
    fireEvent.change(within(dialog).getByLabelText('Reason for rescheduling'), {target: {value: 'Customer requested another time'}});
    fireEvent.click(within(dialog).getByRole('button', {name: 'Save New Schedule'}));
    await screen.findByText('Follow-up rescheduled. Previous schedule preserved in history.');
    const request = requests.find(request => request.url.pathname === '/api/workspace/follow-ups/81/reschedule/' && request.method === 'POST');
    expect(request?.body.version).toBe(0);
    expect(request?.body.reason).toBe('Customer requested another time');
    expect(request?.body.request_id).toBeTruthy();
  });
  it('requires a cancellation reason and retains cancelled work', async () => {
    onMutate = path => {if (path.endsWith('/cancel/')) followUpCancelled = true;};
    await navigate('Customers', 'Customers');
    fireEvent.click(screen.getByRole('button', {name: 'Follow-ups'}));
    fireEvent.click(await screen.findByRole('button', {name: 'Cancel Follow-up'}));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', {name: 'Confirm Cancellation'}));
    expect(requests.some(request => request.url.pathname.endsWith('/cancel/'))).toBe(false);
    fireEvent.change(within(dialog).getByLabelText('Reason for cancellation'), {target: {value: 'Customer postponed the work'}});
    fireEvent.click(within(dialog).getByRole('button', {name: 'Confirm Cancellation'}));
    await screen.findByText('Follow-up cancelled. History preserved.');
    fireEvent.change(screen.getByLabelText('Follow-up status'), {target: {value: 'Cancelled'}});
    await screen.findByText('Customer postponed the work');
    expect(screen.queryByRole('button', {name: 'Complete'})).toBeNull();
    expect(screen.queryByRole('button', {name: 'Reschedule'})).toBeNull();
  });
  it('shows date-change history and keeps a failed change reason for retry', async () => {
    await navigate('Customers', 'Customers');
    fireEvent.click(screen.getByRole('button', {name: 'Follow-ups'}));
    fireEvent.click(await screen.findByRole('button', {name: 'Change History'}));
    const history = screen.getByRole('dialog');
    await within(history).findByText('Customer requested another time');
    expect(within(history).getByText('Rescheduled')).toBeTruthy();
    fireEvent.click(within(history).getByRole('button', {name: 'Close drawer'}));
    onMutate = () => {throw new Error('This follow-up changed. Refresh and retry.');};
    fireEvent.click(screen.getByRole('button', {name: 'Reschedule'}));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('New follow-up date and time'), {target: {value: '2030-01-01T11:00'}});
    fireEvent.change(within(dialog).getByLabelText('Reason for rescheduling'), {target: {value: 'Customer requested another time'}});
    fireEvent.click(within(dialog).getByRole('button', {name: 'Save New Schedule'}));
    await within(dialog).findByText('This follow-up changed. Refresh and retry.');
    expect((within(dialog).getByLabelText('Reason for rescheduling') as HTMLTextAreaElement).value).toBe('Customer requested another time');
  });
});

describe('inquiry progress and loss tracking', () => {
  it('updates a stage with notes and displays stage history', async () => {
    onMutate = (path, body) => {if (path.endsWith('/stage/')) inquiryStage = String(body.status);};
    await navigate('Customers', 'Customers');
    fireEvent.click(screen.getByRole('button', {name: 'Inquiries'}));
    fireEvent.click(await screen.findByRole('button', {name: 'Update Stage'}));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('New inquiry stage'), {target: {value: 'Contacted'}});
    fireEvent.change(within(dialog).getByLabelText('Reason / progress notes'), {target: {value: 'Customer requirements discussed'}});
    fireEvent.click(within(dialog).getByRole('button', {name: 'Save Stage'}));
    await screen.findByText('Inquiry stage updated. History preserved.');
    const request = requests.find(request => request.url.pathname === '/api/workspace/inquiries/71/stage/' && request.method === 'POST');
    expect(request?.body.status).toBe('Contacted');
    expect(request?.body.version).toBe(0);
    expect(request?.body.request_id).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: 'Stage History'}));
    await within(screen.getByRole('dialog')).findByText('Customer requirements discussed');
  });
  it('requires a loss reason and warns that existing follow-ups remain active', async () => {
    onMutate = (path, body) => {if (path.endsWith('/stage/')) inquiryStage = String(body.status);};
    await navigate('Customers', 'Customers');
    fireEvent.click(screen.getByRole('button', {name: 'Inquiries'}));
    fireEvent.click(await screen.findByRole('button', {name: 'Update Stage'}));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('New inquiry stage'), {target: {value: 'Lost'}});
    fireEvent.change(within(dialog).getByLabelText('Reason / progress notes'), {target: {value: 'Price outside the customer budget'}});
    expect(within(dialog).getByText(/2 pending follow-up/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', {name: 'Save Stage'}));
    expect(requests.some(request => request.url.pathname.endsWith('/stage/'))).toBe(false);
    fireEvent.change(within(dialog).getByLabelText('Lost reason'), {target: {value: 'Price too high'}});
    fireEvent.click(within(dialog).getByRole('button', {name: 'Save Stage'}));
    await screen.findByText('Inquiry stage updated. History preserved.');
    await screen.findByText('Lost: Price too high');
    expect(screen.queryByRole('button', {name: 'Schedule follow-up'})).toBeNull();
    expect(requests.some(request => request.url.pathname.endsWith('/stage/') && request.body.loss_reason === 'Price too high')).toBe(true);
  });
  it('preserves progress notes on error and filters inquiry stages', async () => {
    onMutate = () => {throw new Error('This inquiry changed. Refresh and retry.');};
    await navigate('Customers', 'Customers');
    fireEvent.click(screen.getByRole('button', {name: 'Inquiries'}));
    fireEvent.change(await screen.findByLabelText('Inquiry stage'), {target: {value: 'On Hold'}});
    await waitFor(() => expect(requests.some(request => request.url.pathname === '/api/workspace/inquiries/' && request.url.searchParams.get('status') === 'On Hold')).toBe(true));
    fireEvent.click(await screen.findByRole('button', {name: 'Update Stage'}));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).queryByRole('option', {name: 'Won'})).toBeNull();
    fireEvent.change(within(dialog).getByLabelText('New inquiry stage'), {target: {value: 'On Hold'}});
    fireEvent.change(within(dialog).getByLabelText('Reason / progress notes'), {target: {value: 'Customer postponed construction'}});
    fireEvent.click(within(dialog).getByRole('button', {name: 'Save Stage'}));
    await within(dialog).findByText('This inquiry changed. Refresh and retry.');
    expect((within(dialog).getByLabelText('Reason / progress notes') as HTMLTextAreaElement).value).toBe('Customer postponed construction');
  });
});

describe('customer inquiry sales connection', () => {
  it('records a linked sale from an inquiry and shows the conversion and linked purchases', async () => {
    onMutate = path => {if (path.endsWith('/sales/')) {saleRecorded = true; inquiryStage = 'Won';}};
    await navigate('Customers', 'Customers');
    fireEvent.click(screen.getByRole('button', {name: 'Inquiries'}));
    fireEvent.click(await screen.findByRole('button', {name: 'Record Sale'}));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Sita Home')).toBeTruthy();
    expect(within(dialog).getByText(/Linked inquiry #71/)).toBeTruthy();
    expect(within(dialog).queryByLabelText('Related inquiry')).toBeNull();
    fireEvent.change(within(dialog).getByLabelText('Selling branch'), {target: {value: '1'}});
    fireEvent.change(within(dialog).getByLabelText('External invoice / reference'), {target: {value: 'INV-111'}});
    fireEvent.focus(within(dialog).getByLabelText('Add inventory product'));
    fireEvent.click(await within(dialog).findByRole('option',{name:/BT1.*Bathroom tiles/}));
    fireEvent.click(within(dialog).getByRole('button', {name: 'Save Sale'}));
    await screen.findByText('Sale saved. Linked inquiry is Won. Review any remaining follow-ups.');
    const request = requests.find(request => request.url.pathname === '/api/workspace/sales/' && request.method === 'POST');
    expect(request?.body.customer).toBe(41);
    expect(request?.body.inquiry).toBe('71');
    expect(request?.body.request_id).toBeTruthy();
    await screen.findByText(/#71.*Won/);
    expect(screen.queryByRole('button', {name: 'Update Stage'})).toBeNull();
    fireEvent.click(screen.getByRole('button', {name: 'Linked Sales'}));
    await within(screen.getByRole('dialog')).findByText('INV-111');
  });
  it('records an explicitly selected direct purchase from the customer profile', async () => {
    await navigate('Customers', 'Customers');
    fireEvent.click(screen.getByRole('button', {name: 'View'}));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', {name: 'Record Sale'}));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(await within(dialog).findByLabelText('Related inquiry'), {target: {value: 'direct'}});
    fireEvent.change(within(dialog).getByLabelText('Selling branch'), {target: {value: '1'}});
    fireEvent.change(within(dialog).getByLabelText('External invoice / reference'), {target: {value: 'INV-DIRECT'}});
    fireEvent.focus(within(dialog).getByLabelText('Add inventory product'));
    fireEvent.click(await within(dialog).findByRole('option',{name:/BT1.*Bathroom tiles/}));
    fireEvent.change(within(dialog).getByLabelText('Bathroom tiles unit price'),{target:{value:'2000'}});
    await waitFor(() => expect((within(dialog).getByRole('button', {name: 'Save Sale'}) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(within(dialog).getByRole('button', {name: 'Save Sale'}));
    await screen.findByText('Direct sale saved.');
    const request = requests.find(request => request.url.pathname === '/api/workspace/sales/' && request.method === 'POST');
    expect(request?.body.customer).toBe(41);
    expect(request?.body.inquiry).toBeNull();
  });
  it('keeps sale fields after failure and reuses the request reference on retry', async () => {
    onMutate = () => {throw new Error('This invoice reference is already recorded.');};
    await navigate('Customers', 'Customers');
    fireEvent.click(screen.getByRole('button', {name: 'Inquiries'}));
    fireEvent.click(await screen.findByRole('button', {name: 'Record Sale'}));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Selling branch'), {target: {value: '1'}});
    fireEvent.change(within(dialog).getByLabelText('External invoice / reference'), {target: {value: 'INV-DUPLICATE'}});
    fireEvent.focus(within(dialog).getByLabelText('Add inventory product'));
    fireEvent.click(await within(dialog).findByRole('option',{name:/BT1.*Bathroom tiles/}));
    fireEvent.change(within(dialog).getByLabelText('Bathroom tiles unit price'),{target:{value:'2000'}});
    fireEvent.click(within(dialog).getByRole('button', {name: 'Save Sale'}));
    await within(dialog).findByText('This invoice reference is already recorded.');
    expect((within(dialog).getByLabelText('External invoice / reference') as HTMLInputElement).value).toBe('INV-DUPLICATE');
    fireEvent.click(within(dialog).getByRole('button', {name: 'Save Sale'}));
    await waitFor(() => expect(requests.filter(request => request.url.pathname === '/api/workspace/sales/' && request.method === 'POST').length).toBe(2));
    const attempts = requests.filter(request => request.url.pathname === '/api/workspace/sales/' && request.method === 'POST');
    expect(attempts[0].body.request_id).toBe(attempts[1].body.request_id);
  });
  it('shows saved sales and opens the linked customer inquiry from Sales', async () => {
    saleRecorded = true; inquiryStage = 'Won';
    await navigate('Sales', 'Sales');
    await screen.findByText('INV-111');
    fireEvent.click(screen.getByRole('button', {name: /#71.*Won/}));
    await screen.findByRole('heading', {name: 'Customers'});
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByText(/#71.*Won/);
    expect(requests.some(request => request.url.pathname === '/api/workspace/inquiries/' && request.url.searchParams.get('customer') === '41')).toBe(true);
  });
});

describe('customer interaction logging', () => {
  async function openInteraction() {
    await navigate('Customers', 'Customers');
    fireEvent.click(screen.getByRole('button', {name: 'View'}));
    const profile = screen.getByRole('dialog');
    fireEvent.click(within(profile).getByRole('button', {name: 'Activity History'}));
    fireEvent.click(await within(profile).findByRole('button', {name: 'Record Interaction'}));
    const dialogs = screen.getAllByRole('dialog');
    return {profile, dialog: dialogs[dialogs.length - 1]};
  }
  it('records a later interaction against the existing inquiry without registering again', async () => {
    const {profile, dialog} = await openInteraction();
    fireEvent.change(within(dialog).getByLabelText('Recording branch'), {target: {value: '1'}});
    fireEvent.change(within(dialog).getByLabelText('Interaction type'), {target: {value: 'Phone call'}});
    await within(dialog).findByRole('option', {name: /#71/});
    fireEvent.change(within(dialog).getByLabelText('Related inquiry (optional)'), {target: {value: '71'}});
    fireEvent.change(within(dialog).getByLabelText('Interaction notes / outcome'), {target: {value: 'Discussed delivery timing'}});
    fireEvent.click(within(dialog).getByRole('button', {name: 'Save Interaction'}));
    await within(profile).findByText('Interaction recorded in customer history.');
    const saved = requests.find(request => request.url.pathname === '/api/workspace/customers/41/activities/' && request.method === 'POST');
    expect(saved?.body.inquiry).toBe('71');
    expect(saved?.body.activity_type).toBe('Phone call');
    expect(saved?.body.request_id).toBeTruthy();
    expect(requests.some(request => request.url.pathname === '/api/workspace/inquiries/' && request.method === 'POST')).toBe(false);
  });
  it('shows a general customer interaction without labelling it as a purchase', async () => {
    onMutate = path => {if (path.endsWith('/activities/')) interactionRecorded = true;};
    const {profile, dialog} = await openInteraction();
    fireEvent.change(within(dialog).getByLabelText('Recording branch'), {target: {value: '1'}});
    fireEvent.change(within(dialog).getByLabelText('Interaction type'), {target: {value: 'Meeting'}});
    fireEvent.change(within(dialog).getByLabelText('Interaction notes / outcome'), {target: {value: 'Discussed delivery timing'}});
    await waitFor(() => expect((within(dialog).getByRole('button', {name: 'Save Interaction'}) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(within(dialog).getByRole('button', {name: 'Save Interaction'}));
    await within(profile).findByText('Interaction recorded in customer history.');
    await within(profile).findByText('Discussed delivery timing');
    expect(within(profile).getByText(/General customer interaction/)).toBeTruthy();
    expect(within(profile).queryByText('Direct purchase')).toBeNull();
    expect(requests.find(request => request.url.pathname.endsWith('/activities/') && request.method === 'POST')?.body.inquiry).toBeNull();
  });
  it('preserves interaction notes and request reference on failure', async () => {
    onMutate = () => {throw new Error('The interaction cannot be in the future.');};
    const {dialog} = await openInteraction();
    fireEvent.change(within(dialog).getByLabelText('Recording branch'), {target: {value: '1'}});
    fireEvent.change(within(dialog).getByLabelText('Interaction type'), {target: {value: 'Site visit'}});
    fireEvent.change(within(dialog).getByLabelText('Interaction notes / outcome'), {target: {value: 'Measured the bathroom'}});
    await waitFor(() => expect((within(dialog).getByRole('button', {name: 'Save Interaction'}) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(within(dialog).getByRole('button', {name: 'Save Interaction'}));
    await within(dialog).findByText('The interaction cannot be in the future.');
    expect((within(dialog).getByLabelText('Interaction notes / outcome') as HTMLTextAreaElement).value).toBe('Measured the bathroom');
    fireEvent.click(within(dialog).getByRole('button', {name: 'Save Interaction'}));
    await waitFor(() => expect(requests.filter(request => request.url.pathname.endsWith('/activities/') && request.method === 'POST').length).toBe(2));
    const attempts = requests.filter(request => request.url.pathname.endsWith('/activities/') && request.method === 'POST');
    expect(attempts[0].body.request_id).toBe(attempts[1].body.request_id);
  });
  it('filters activity history by type and notes', async () => {
    await navigate('Customers', 'Customers');
    fireEvent.click(screen.getByRole('button', {name: 'View'}));
    const profile = screen.getByRole('dialog');
    fireEvent.click(within(profile).getByRole('button', {name: 'Activity History'}));
    fireEvent.change(await within(profile).findByLabelText('Activity type filter'), {target: {value: 'Phone call'}});
    fireEvent.change(within(profile).getByLabelText('Search activity notes'), {target: {value: 'Bathroom'}});
    await waitFor(() => expect(requests.some(request => request.url.pathname.endsWith('/activities/') && request.url.searchParams.get('type') === 'Phone call' && request.url.searchParams.get('search') === 'Bathroom')).toBe(true));
  });
  it('closes only the interaction form on Escape and keeps the profile open', async () => {
    const {profile} = await openInteraction();
    expect(screen.getAllByRole('dialog').length).toBe(2);
    fireEvent.keyDown(window, {key: 'Escape'});
    expect(screen.getAllByRole('dialog').length).toBe(1);
    expect(within(profile).getByRole('button', {name: 'Record Interaction'})).toBeTruthy();
  });
});

describe('live CRM overview', () => {
  it('shows saved summary values and separates finalized conversion from pending work', async () => {
    render(<App />);
    await screen.findByText('66.7%');
    expect(within(screen.getByRole('button', {name: /New customers/})).getByText('3')).toBeTruthy();
    expect(within(screen.getByRole('button', {name: /Recorded sales · NPR/})).getByText('15000.50')).toBeTruthy();
    expect(screen.getByRole('button', {name: /Overdue tasks\s*1/})).toBeTruthy();
    expect(screen.getByLabelText('Dashboard calendar')).toBeTruthy();
    expect(screen.queryByText('Sent (Demo)')).toBeNull();
  });
  it('filters the overview and opens overdue work directly', async () => {
    render(<App />);
    await screen.findByText('66.7%');
    fireEvent.change(screen.getByLabelText('Dashboard branch'), {target: {value: '2'}});
    fireEvent.change(screen.getByLabelText('From date'), {target: {value: '2026-01-01'}});
    await waitFor(() => expect(requests.some(request => request.url.pathname === '/api/workspace/dashboard/' && request.url.searchParams.get('branch') === '2' && request.url.searchParams.get('from') === '2026-01-01')).toBe(true));
    fireEvent.click(await screen.findByRole('button', {name: /Overdue tasks\s*1/}));
    await screen.findByRole('heading', {name: 'Dashboard records'});
    await waitFor(() => expect(requests.some(request => request.url.searchParams.get('metric') === 'overdue_tasks'&&request.url.searchParams.get('branch')==='2')).toBe(true));
  });
  it('shows N/A when there are no finalized inquiries', async () => {
    overviewHasFinalized = false;
    render(<App />);
    await screen.findByText('Unavailable');
    expect(screen.queryByText('0.0%')).toBeNull();
  });
  it('clears stale figures on failure and recovers with retry', async () => {
    render(<App />);
    await screen.findByText('66.7%');
    overviewFails = true;
    fireEvent.click(screen.getByRole('button', {name: 'Refresh'}));
    await screen.findByText('Unable to load dashboard.');
    expect(screen.queryByRole('button', {name: /Recorded sales · NPR/})).toBeNull();
    overviewFails = false;
    fireEvent.click(screen.getByRole('button', {name: 'Refresh'}));
    await screen.findByText('66.7%');
  });
});


describe('URL navigation', () => {
  it('keeps the current page and employee tab when the app is remounted', async () => {
    const first = render(<App />);
    await screen.findByRole('heading', {name: 'Dashboard'});
    fireEvent.click(screen.getByRole('link', {name: 'Employees'}));
    await screen.findByRole('heading', {name: 'Employees'});
    expect(window.location.pathname).toBe('/employees');
    fireEvent.click(screen.getByRole('button', {name: 'Daily reports'}));
    await waitFor(() => expect(window.location.pathname).toBe('/employees/daily'));
    first.unmount();
    render(<App />);
    await screen.findByRole('heading', {name: 'Employees'});
    await waitFor(() => expect(requests.some(r => r.url.pathname === '/api/workspace/reports/daily/')).toBe(true));
    expect(window.location.pathname).toBe('/employees/daily');
  });

  it('opens a customer detail URL directly and restores its tab after refresh', async () => {
    window.history.replaceState(null, '', '/customers/41/activities');
    const first = render(<App />);
    await screen.findByRole('dialog', {name: 'Sita Home'});
    expect(await screen.findByRole('button', {name: 'Record Interaction'})).toBeTruthy();
    expect(window.location.pathname).toBe('/customers/41/activities');
    first.unmount();
    render(<App />);
    await screen.findByRole('dialog', {name: 'Sita Home'});
    expect(await screen.findByRole('button', {name: 'Record Interaction'})).toBeTruthy();
  });

  it('uses browser Back and Forward to restore pages', async () => {
    render(<App />);
    await screen.findByRole('heading', {name: 'Dashboard'});
    fireEvent.click(screen.getByRole('link', {name: 'Customers'}));
    await screen.findByRole('heading', {name: 'Customers'});
    fireEvent.click(screen.getByRole('link', {name: 'Branches'}));
    await screen.findByRole('heading', {name: 'Branches'});
    await act(async () => {window.history.back();});
    await screen.findByRole('heading', {name: 'Customers'});
    expect(window.location.pathname).toBe('/customers');
    await act(async () => {window.history.forward();});
    await screen.findByRole('heading', {name: 'Branches'});
    expect(window.location.pathname).toBe('/branches');
  });

  it('restores an inquiry list deep link and uses a distinct URL for follow-ups', async () => {
    window.history.replaceState(null, '', '/inquiries');
    render(<App />);
    await screen.findByRole('heading', {name: 'Customers'});
    await screen.findAllByText('Bathroom tiles');
    fireEvent.click(screen.getByRole('button', {name: /^Follow-ups$/}));
    expect(window.location.pathname).toBe('/follow-ups');
  });

  it('shows a missing-page message for an unknown URL', async () => {
    window.history.replaceState(null, '', '/not-a-workspace-page');
    render(<App />);
    await screen.findByRole('heading', {name: 'Page not found'});
    expect(screen.queryByRole('heading', {name: 'Dashboard'})).toBeNull();
  });
});
