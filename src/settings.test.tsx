// @vitest-environment jsdom
import React from 'react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import App from './App';

const user = {id: 7, username: 'owner', first_name: 'School', last_name: 'Owner', email: '', user_type: 'organization_owner', is_employee: false, branch: null, organization: {id: 1, name: 'Real School', phone: '01-1234567', address: 'Real address'}, employee: null, role: null};
let config: {provider: string; provider_name: string; api_endpoint: string; sender_id: string; enabled: boolean; has_token: boolean; can_manage: boolean; updated_at: string | null; organization_name?: string; branch_name?: string};
let requests: {path: string; method: string; body: Record<string, unknown>}[];
let attempts: unknown[];
let testStatus: string;
let creditsFail: boolean;
let testNetworkFail: boolean;
let campaignFail: boolean;
type TestAutomationRule = {trigger: string; label: string; audience: string; enabled: boolean; template: string; delay_minutes: number; lead_minutes: number; send_hour: number};
let automationRules: TestAutomationRule[];
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {status, headers: {'Content-Type': 'application/json'}});

beforeEach(() => { window.history.replaceState(null, '', '/');
  config = {provider: 'sparrow', provider_name: 'Sparrow SMS', api_endpoint: 'https://api.sparrowsms.com/v2/sms/', sender_id: 'School', enabled: true, has_token: true, can_manage: true, updated_at: null};
  requests = []; attempts = []; testStatus = 'Queued'; creditsFail = false; testNetworkFail = false; campaignFail = false; localStorage.clear();
  automationRules = [
    {trigger: 'customer_registered', label: 'Customer Welcome', audience: 'Customer', enabled: false, template: 'Welcome {customer_name}', delay_minutes: 0, lead_minutes: 60, send_hour: 9},
    {trigger: 'birthday', label: 'Employee Birthday', audience: 'Employee', enabled: true, template: 'Happy birthday {employee_name}', delay_minutes: 0, lead_minutes: 60, send_hour: 9},
  ];
  vi.stubGlobal('crypto', {randomUUID: vi.fn(() => 'a0e9d645-9137-4a78-b921-1bc0f829de38')});
  vi.stubGlobal('fetch', vi.fn(async (input: string, options?: RequestInit) => {
    const requestUrl = new URL(String(input), 'http://localhost');
    const path = requestUrl.pathname;
    const method = options?.method || 'GET'; const body = options?.body ? JSON.parse(String(options.body)) : {};
    requests.push({path, method, body});
    if (path === '/api/auth/me/') return json({user});
    if (path === '/api/auth/csrf/') return json({csrfToken: 'csrf-token'});
    if (path === '/api/workspace/sales/') return json({results: [], count: 0, page: 1, page_size: 100, total_pages: 1});
    if (path === '/api/workspace/bootstrap/') return json({permissions: {manage_branches: true, manage_employees: true, view_all_branches: true}, branches: [], employees: [], roles: [], designations: []});
    if (path === '/api/workspace/schedules/effective/') return json({
      effective: {source: 'default', branch: null, weekly_off_days: [], is_active: false, daily_report_deadline_enabled: true, daily_report_deadline_time: '18:00', auto_birthday_sms_time: '09:00', updated_at: null, updated_by: null},
      organization_schedule: {id: null, scope: 'organization', branch: null, weekly_off_days: [], daily_report_deadline_enabled: true, daily_report_deadline_time: '18:00', auto_birthday_sms_time: '09:00', is_active: true, exists: false, created_at: null, updated_at: null, updated_by: null},
      branch_schedule: null,
      branch_schedules: [],
      today_status: {date: '2026-12-13', weekday_code: 'sun', weekday_label: 'Sunday', is_working_day: true, is_holiday: false, is_weekly_off: false, holiday: null, reason: 'Working day'},
      permissions: {can_manage_org: true, can_manage_branch: true, manageable_branch_ids: []},
      weekdays: [{code: 'sun', label: 'Sunday'}, {code: 'mon', label: 'Monday'}, {code: 'tue', label: 'Tuesday'}, {code: 'wed', label: 'Wednesday'}, {code: 'thu', label: 'Thursday'}, {code: 'fri', label: 'Friday'}, {code: 'sat', label: 'Saturday'}],
    });
    if (path === '/api/workspace/holidays/' && method === 'GET') return json({results: [], count: 0, page: 1, page_size: 15, total_pages: 1});
    if (path === '/api/workspace/customers/') return json({results: [{id: 21, name: 'Campaign Customer', mobile: '9800000021', address: '', notes: '', branch: {id: 1}, created_at: '2026-12-11T00:00:00Z'}], count: 1, page: 1, page_size: 100, total_pages: 1});
    if (path === '/api/workspace/employees/') return json({results: [{id: 31, employee_code: 'E31', first_name: 'Campaign', last_name: 'Employee', full_name: 'Campaign Employee', email: '', username: 'campaign.employee', user_id: 41, branch: {id: 1, name: 'Main'}, role: null, designation: {id: 1, name: 'Staff'}, phone: '9800000031', department: '', joined_on: null, date_of_birth: null, daily_report_required: false, address: '', status: 'Active'}], count: 1, page: 1, page_size: 100, total_pages: 1});
    if (path === '/api/workspace/sms/rules/') {
      if (method === 'PATCH') automationRules = automationRules.map(rule => rule.trigger === body.trigger ? {...rule, ...body} : rule);
      return json({results: automationRules, placeholders: ['customer_name', 'employee_name'], timezone: 'Asia/Kathmandu'});
    }
    if (path === '/api/workspace/sms/messages/' && method === 'GET') {
      const allMessages = Array.from({length: 32}, (_, index) => ({
        id: index + 1, campaign_id: 55, trigger: 'manual', recipient: `980000${String(index + 1).padStart(4, '0')}`,
        recipient_name: `Recipient ${index + 1}`, message: `Campaign message ${index + 1}`, scheduled_at: '2026-12-11T10:00:00Z',
        status: 'Queued', detail: '', sender_id: 'School', sms_count: 1, created_at: '2026-12-11T09:00:00Z',
        processed_at: '2026-12-11T10:00:00Z', attempts: 1, retryable: false, branch: 'Main',
      }));
      const page = Number(requestUrl.searchParams.get('page') || 1);
      return json({results: allMessages.slice((page - 1) * 15, page * 15), count: 32, page, page_size: 15, total_pages: 3, summary: {Queued: 32}});
    }
    if (path === '/api/workspace/sms/messages/' && method === 'POST') return campaignFail ? json({error: 'Sparrow sender is not approved.'}, 400) : json({created: 2, campaign_id: 55}, 201);
    if (path === '/api/workspace/sms/queue/') return json({worker: {online: false}, gateway: {ready: true, error: ''}, campaigns: [{id: 55, counts: {Pending: 2}}]});
    if (path === '/api/workspace/sms/settings/') {
      if (method === 'PATCH') config = {...config, sender_id: body.sender_id, enabled: body.enabled, has_token: body.clear_token ? false : config.has_token || !!body.token};
      return json(config);
    }
    if (path === '/api/workspace/sms/credits/') return creditsFail ? json({error: 'Sparrow rejected the API token.'}, 502) : json({credits_available: '50.5', credits_consumed: '10'});
    if (path === '/api/workspace/sms/attempts/') return json({results: attempts, count: attempts.length, page: 1, page_size: 15, total_pages: 1});
    if (path === '/api/workspace/sms/test/') {
      if (testNetworkFail) {testNetworkFail = false; throw new TypeError('Connection lost');}
      const attempt = {id: 1, ...body, sender_id: 'School', status: testStatus, detail: testStatus === 'Queued' ? 'Sparrow accepted the message. Handset delivery is not confirmed.' : 'The outcome is unknown. Check Sparrow before sending again.', sms_count: testStatus === 'Queued' ? 1 : null, created_at: '2026-12-08T10:00:00Z'};
      attempts = [attempt]; return json(attempt);
    }
    throw new Error(`Unexpected request: ${path}`);
  }));
});
afterEach(() => {cleanup(); vi.unstubAllGlobals();});
async function openSettings() {
  render(<App />); await screen.findByRole('heading', {name: 'Dashboard'});
  fireEvent.click(screen.getAllByRole('link', {name: 'Settings'})[0]);
  await screen.findByRole('heading', {name: 'Sparrow SMS configuration'});
}

describe('SMS settings and trimmed settings navigation', () => {
  it('removes company/user management while retaining roles and general/holiday panels', async () => {
    await openSettings();
    expect(screen.queryByRole('tab', {name: 'Company Profile'})).toBeNull();
    expect(screen.queryByRole('tab', {name: 'User Management'})).toBeNull();
    fireEvent.click(screen.getByRole('tab', {name: 'Roles & Permissions'}));
    expect(screen.getByRole('heading', {name: 'Organization Admin'})).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', {name: 'General & Holidays'}));
    expect(screen.getByRole('button', {name: 'Save General Settings'})).toBeTruthy();
    expect(screen.getByRole('heading', {name: 'Public & Custom Holidays'})).toBeTruthy();
  });

  it('saves a replacement token only to the backend and clears the input', async () => {
    await openSettings();
    const input = screen.getByLabelText('API token') as HTMLInputElement;
    expect(input.value).toBe('');
    fireEvent.change(input, {target: {value: 'test-only-browser-secret'}});
    fireEvent.click(screen.getByRole('button', {name: 'Save SMS settings'}));
    await screen.findByText('SMS settings saved.');
    expect(input.value).toBe('');
    const request = requests.find(request => request.path.endsWith('/sms/settings/') && request.method === 'PATCH')!;
    expect(request.body.token).toBe('test-only-browser-secret');
    expect(Object.values(localStorage).join('')).not.toContain('test-only-browser-secret');
  });

  it('keeps SMS credentials and test-send controls unavailable to branch users', async () => {
    config.can_manage = false;
    await openSettings();
    expect(screen.queryByLabelText('API token')).toBeNull();
    expect(screen.queryByRole('button', {name: 'Save SMS settings'})).toBeNull();
    expect(screen.queryByRole('button', {name: 'Send test SMS'})).toBeNull();
    expect(requests.some(request => request.path.endsWith('/sms/attempts/'))).toBe(false);
  });

  it('checks actual backend credits without sending a message', async () => {
    await openSettings();
    fireEvent.click(screen.getByRole('button', {name: 'Check Sparrow credits'}));
    await screen.findByText('Available credits: 50.5');
    expect(requests.find(request => request.path.endsWith('/sms/credits/'))?.method).toBe('POST');
    expect(requests.some(request => request.path.endsWith('/sms/test/'))).toBe(false);
  });

  it('sends one explicit test with an idempotency key and shows queued rather than delivered', async () => {
    await openSettings();
    expect((screen.getByLabelText('Recipient mobile') as HTMLInputElement).value).toBe('');
    fireEvent.change(screen.getByLabelText('Recipient mobile'), {target: {value: '9841000000'}});
    fireEvent.change(screen.getByLabelText('Test message'), {target: {value: 'A test from our school'}});
    fireEvent.click(screen.getByRole('button', {name: 'Send test SMS'}));
    await screen.findAllByText('Sparrow accepted the message. Handset delivery is not confirmed.');
    const request = requests.find(request => request.path.endsWith('/sms/test/'))!;
    expect(request.body).toEqual({recipient: '9841000000', message: 'A test from our school', request_id: 'a0e9d645-9137-4a78-b921-1bc0f829de38'});
    expect(screen.queryByText('Delivered')).toBeNull();
  });

  it('reports provider errors and unknown outcomes honestly', async () => {
    creditsFail = true; testStatus = 'Unknown';
    await openSettings();
    fireEvent.click(screen.getByRole('button', {name: 'Check Sparrow credits'}));
    await screen.findByText('Sparrow rejected the API token.');
    await waitFor(() => expect((screen.getByRole('button', {name: 'Send test SMS'}) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.change(screen.getByLabelText('Recipient mobile'), {target: {value: '9841000000'}});
    fireEvent.click(screen.getByRole('button', {name: 'Send test SMS'}));
    await screen.findAllByText('The outcome is unknown. Check Sparrow before sending again.');
    expect(screen.queryByText('Queued')).toBeNull();
  });

  it('reuses the same request ID after a lost response instead of sending a duplicate', async () => {
    testNetworkFail = true; await openSettings();
    fireEvent.change(screen.getByLabelText('Recipient mobile'), {target: {value: '9841000000'}});
    fireEvent.click(screen.getByRole('button', {name: 'Send test SMS'}));
    await screen.findByText('Connection lost');
    fireEvent.click(screen.getByRole('button', {name: 'Send test SMS'}));
    await screen.findAllByText('Sparrow accepted the message. Handset delivery is not confirmed.');
    expect(crypto.randomUUID).toHaveBeenCalledTimes(1);
    const sends = requests.filter(request => request.path.endsWith('/sms/test/'));
    expect(sends[0].body.request_id).toBe(sends[1].body.request_id);
  });

  it('disables tests until changed settings are saved and token removal disables the gateway', async () => {
    await openSettings();
    fireEvent.change(screen.getByLabelText('Approved sender ID'), {target: {value: 'NewSchool'}});
    expect((screen.getByRole('button', {name: 'Send test SMS'}) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', {name: 'Remove saved token when saving'}));
    expect((screen.getByLabelText('Enable live SMS') as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByRole('button', {name: 'Save SMS settings'}));
    await screen.findByText('SMS settings saved.');
    const request = requests.find(request => request.method === 'PATCH')!;
    expect(request.body.clear_token).toBe(true);
    expect(request.body.enabled).toBe(false);
  });

  it('loads live customer and employee recipients and reports worker queue status without demo delivery claims', async () => {
    render(<App />);
    await screen.findByRole('heading', {name: 'Dashboard'});
    fireEvent.click(screen.getAllByRole('link', {name: 'SMS Management'})[0]);
    await waitFor(() => expect(requests.some(request => request.path === '/api/workspace/customers/')).toBe(true));
    await waitFor(() => expect(requests.some(request => request.path === '/api/workspace/employees/')).toBe(true));
    await screen.findByText('Campaign Customer');
    await screen.findByText('Campaign Employee');
    fireEvent.click(screen.getByRole('checkbox', {name: /Send to all \(2\)/}));
    fireEvent.click(screen.getByRole('button', {name: 'Send SMS (2)'}));
    fireEvent.click(screen.getByRole('button', {name: 'Send to 2'}));
    await screen.findByText('SMS worker offline. Messages will stay pending until the worker starts.');
    expect(requests.find(request => request.path.endsWith('/sms/messages/') && request.method === 'POST')?.body).toMatchObject({
      audience: 'selected',
      recipients: ['9800000021', '9800000031'],
      message: expect.any(String),
      request_id: expect.any(String),
    });
    expect(screen.queryByText(/Delivered \(Demo\)/)).toBeNull();
  });

  it('loads all server SMS history pages and supports next, previous, and go to page', async () => {
    render(<App />);
    await screen.findByRole('heading', {name: 'Dashboard'});
    fireEvent.click(screen.getAllByRole('link', {name: 'SMS Management'})[0]);
    fireEvent.click(await screen.findByRole('tab', {name: /SMS History/}));
    await screen.findByText('Recipient 1');
    expect(screen.getByText('1–15')).toBeTruthy();
    expect(screen.getAllByText('32').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', {name: 'Next'}));
    await screen.findByText('Recipient 16');
    fireEvent.change(screen.getByRole('spinbutton', {name: 'Go to page number'}), {target: {value: '3'}});
    fireEvent.click(screen.getByRole('button', {name: 'Go'}));
    await screen.findByText('Recipient 31');
    expect(screen.getByText('31–32')).toBeTruthy();
    expect((screen.getByRole('button', {name: 'Next'}) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', {name: 'Previous'}));
    await screen.findByText('Recipient 16');
  });

  it('surfaces live campaign errors and does not report simulated delivery', async () => {
    campaignFail = true;
    render(<App />);
    await screen.findByRole('heading', {name: 'Dashboard'});
    fireEvent.click(screen.getAllByRole('link', {name: 'SMS Management'})[0]);
    await screen.findByText('Campaign Customer');
    await screen.findByText('Campaign Employee');
    fireEvent.click(screen.getByRole('checkbox', {name: /Send to all \(2\)/}));
    fireEvent.click(screen.getByRole('button', {name: 'Send SMS (2)'}));
    fireEvent.click(screen.getByRole('button', {name: 'Send to 2'}));
    await screen.findByText(/Sparrow sender is not approved/);
    expect(screen.queryByText(/Campaign completed \(Demo\)/)).toBeNull();
    expect(requests.filter(request => request.path.endsWith('/sms/messages/') && request.method === 'POST')).toHaveLength(1);
  });

  it('blocks bulk campaigns that require sale-specific amount or reference values', async () => {
    render(<App />);
    await screen.findByRole('heading', {name: 'Dashboard'});
    fireEvent.click(screen.getAllByRole('link', {name: 'SMS Management'})[0]);
    await screen.findByText('Campaign Customer');
    fireEvent.click(screen.getByRole('checkbox', {name: /Send to all \(2\)/}));
    fireEvent.change(screen.getByLabelText('Message Text'), {target: {value: 'Purchase {amount}, reference {reference_number}'}});
    expect(screen.getByRole('alert').textContent).toContain('sale-recorded automation');
    expect((screen.getByRole('button', {name: 'Send SMS (2)'}) as HTMLButtonElement).disabled).toBe(true);
    expect(requests.filter(request => request.path.endsWith('/sms/messages/') && request.method === 'POST')).toHaveLength(0);
  });

  it('loads persistent automation settings and saves toggle changes to the backend', async () => {
    render(<App />);
    await screen.findByRole('heading', {name: 'Dashboard'});
    fireEvent.click(screen.getAllByRole('link', {name: 'SMS Management'})[0]);
    fireEvent.click(await screen.findByRole('tab', {name: /Automation/}));
    await waitFor(() => expect(requests.some(request => request.path.endsWith('/sms/rules/'))).toBe(true));
    const birthdayToggle = await screen.findByRole('switch', {name: 'Toggle Employee Birthday'});
    expect(birthdayToggle.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('switch', {name: 'Toggle Customer Welcome'}));
    fireEvent.click(screen.getAllByRole('button', {name: 'Save Rule'})[0]);
    await waitFor(() => expect(requests.some(request => request.path.endsWith('/sms/rules/') && request.method === 'PATCH')).toBe(true));
    const patch = requests.find(request => request.path.endsWith('/sms/rules/') && request.method === 'PATCH')!;
    expect(patch.body).toMatchObject({trigger: 'customer_registered', enabled: true});
  });
});

it('uses saved backend organization and branch names for the default test message',async()=>{
  config={...config,organization_name:'Saved backend organization',branch_name:'Saved backend branch'};
  await openSettings();
  await waitFor(()=>expect((screen.getByLabelText('Test message') as HTMLTextAreaElement).value).toBe('Test message from Saved backend organization - Saved backend branch.'));
});
