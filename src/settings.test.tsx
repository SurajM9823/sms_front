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
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {status, headers: {'Content-Type': 'application/json'}});

beforeEach(() => { window.history.replaceState(null, '', '/');
  config = {provider: 'sparrow', provider_name: 'Sparrow SMS', api_endpoint: 'https://api.sparrowsms.com/v2/sms/', sender_id: 'School', enabled: true, has_token: true, can_manage: true, updated_at: null};
  requests = []; attempts = []; testStatus = 'Queued'; creditsFail = false; testNetworkFail = false; localStorage.clear();
  vi.stubGlobal('crypto', {randomUUID: vi.fn(() => 'a0e9d645-9137-4a78-b921-1bc0f829de38')});
  vi.stubGlobal('fetch', vi.fn(async (input: string, options?: RequestInit) => {
    const path = new URL(String(input), 'http://localhost').pathname;
    const method = options?.method || 'GET'; const body = options?.body ? JSON.parse(String(options.body)) : {};
    requests.push({path, method, body});
    if (path === '/api/auth/me/') return json({user});
    if (path === '/api/auth/csrf/') return json({csrfToken: 'csrf-token'});
    if (path === '/api/workspace/sales/') return json({results: [], count: 0, page: 1, page_size: 100, total_pages: 1});
    if (path === '/api/workspace/bootstrap/') return json({permissions: {manage_branches: true, manage_employees: true, view_all_branches: true}, branches: [], employees: [], roles: [], designations: []});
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
});

it('uses saved backend organization and branch names for the default test message',async()=>{
  config={...config,organization_name:'Saved backend organization',branch_name:'Saved backend branch'};
  await openSettings();
  await waitFor(()=>expect((screen.getByLabelText('Test message') as HTMLTextAreaElement).value).toBe('Test message from Saved backend organization - Saved backend branch.'));
});
