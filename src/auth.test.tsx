// @vitest-environment jsdom
import React from 'react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import App from './App';
import type {AuthUser} from './api/auth';

const user: AuthUser = {
  id: 42, username: 'branch-user', first_name: 'Ram', last_name: 'Sharma', email: 'ram@example.com',
  user_type: 'branch_user', is_employee: true, role: {id: 3, name: 'Custom teacher'},
  organization: {id: 1, name: 'Real organization'}, branch: {id: 7, name: 'Real branch', code: 'main'},
  employee: {designation: {id: 9, name: 'Senior teacher'}, phone: '9800000000', joined_on: null, address: ''},
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {status, headers: {'Content-Type': 'application/json'}});
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => { window.history.replaceState(null, '', '/'); vi.stubGlobal('fetch', fetchMock); localStorage.clear(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); fetchMock.mockReset(); });

async function submitLogin() {
  fireEvent.change(screen.getByLabelText('Username'), {target: {value: 'branch-user'}});
  fireEvent.change(screen.getByLabelText('Password'), {target: {value: 'real-password'}});
  fireEvent.click(screen.getByRole('button', {name: 'Sign in'}));
}

describe('session authentication', () => {
  it('toggles login password visibility without clearing its value', async () => {
    fetchMock.mockResolvedValue(json({error: 'Authentication required.'}, 401));
    render(<App />);
    const password = await screen.findByLabelText('Password') as HTMLInputElement;
    fireEvent.change(password, {target: {value: 'secret-password'}});
    fireEvent.click(screen.getByRole('button', {name: 'Show password'}));
    expect(password.type).toBe('text');
    expect(password.value).toBe('secret-password');
    expect(screen.getByRole('button', {name: 'Hide password'}).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', {name: 'Hide password'}));
    expect(password.type).toBe('password');
    expect(password.value).toBe('secret-password');
  });

  it('does not mount the dashboard before the session is checked, even with a cached demo user', async () => {
    localStorage.setItem('everest_ops_sms_state_v3', JSON.stringify({activeUserId: 'demo-admin', users: [{id: 'demo-admin'}]}));
    let respond!: (response: Response) => void;
    fetchMock.mockImplementation(() => new Promise(resolve => { respond = resolve; }));
    render(<App />);
    expect(screen.getByRole('status').textContent).toContain('Checking your session');
    expect(screen.queryByRole('heading', {name: 'Dashboard'})).toBeNull();
    respond(json({error: 'Authentication required.'}, 401));
    await screen.findByRole('heading', {name: 'Sign in to SMS'});
    expect(screen.queryByRole('heading', {name: 'Dashboard'})).toBeNull();
  });

  it('logs in with CSRF and cookies, opens the real profile and logs out', async () => {
    fetchMock.mockImplementation(async (url, options) => {
      if (String(url).endsWith('/me/')) return json({error: 'Authentication required.'}, 401);
      if (String(url).endsWith('/csrf/')) return json({csrfToken: 'fresh-token'});
      if (String(url).endsWith('/login/')) {
        expect(options?.credentials).toBe('include');
        expect(options?.headers).toMatchObject({'X-CSRFToken': 'fresh-token'});
        expect(JSON.parse(String(options?.body))).toEqual({username: 'branch-user', password: 'real-password'});
        return json({user});
      }
      expect(String(url)).toBe('/api/auth/logout/');
      expect(options?.method).toBe('POST');
      expect(options?.headers).toMatchObject({'X-CSRFToken': 'fresh-token'});
      return new Response(null, {status: 204});
    });
    render(<App />);
    await screen.findByLabelText('Username');
    await submitLogin();
    await screen.findByRole('heading', {name: 'Dashboard'});
    expect(screen.queryByText('Switch Portal Account (Branch & Role Test)')).toBeNull();
    fireEvent.click(screen.getAllByRole('link', {name: 'My profile'})[0]);
    await screen.findByRole('heading', {name: 'My profile'});
    expect(screen.getByText('Senior teacher')).toBeTruthy();
    expect(screen.getByText('Custom teacher')).toBeTruthy();
    expect(screen.getByText('ram@example.com')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: 'Account menu'}));
    fireEvent.click(screen.getByRole('button', {name: 'Sign out'}));
    await screen.findByRole('heading', {name: 'Sign in to SMS'});
    expect(screen.queryByRole('heading', {name: 'Dashboard'})).toBeNull();
    expect(Object.keys(localStorage).some(key => /password|sessionid|token/i.test(key))).toBe(false);
  });

  it('restores an existing server session and supports owners without employee profiles', async () => {
    fetchMock.mockResolvedValue(json({user: {...user, user_type: 'organization_owner', branch: null, employee: null, role: null}}));
    render(<App />);
    await screen.findByRole('heading', {name: 'Dashboard'});
    expect(screen.queryByLabelText('Password')).toBeNull();
    fireEvent.click(screen.getAllByRole('link', {name: 'My profile'})[0]);
    await screen.findByRole('heading', {name: 'My profile'});
    expect(screen.queryByText('Designation')).toBeNull();
    expect(screen.getByText('organization owner')).toBeTruthy();
  });

  it('shows invalid credentials without opening the dashboard', async () => {
    fetchMock.mockImplementation(async url => String(url).endsWith('/csrf/') ? json({csrfToken: 'token'}) : json({error: 'Invalid username or password.'}, 401));
    render(<App />);
    await screen.findByLabelText('Username');
    await submitLogin();
    expect((await screen.findByRole('alert')).textContent).toBe('Invalid username or password.');
    expect(screen.queryByRole('heading', {name: 'Dashboard'})).toBeNull();
  });

  it('fails closed on network errors and retries the session check', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Network unavailable'));
    render(<App />);
    expect((await screen.findByRole('alert')).textContent).toContain('Network unavailable');
    expect(screen.queryByRole('heading', {name: 'Dashboard'})).toBeNull();
    fetchMock.mockResolvedValueOnce(json({error: 'Authentication required.'}, 401));
    fireEvent.click(screen.getByRole('button', {name: 'Retry connection'}));
    await screen.findByRole('heading', {name: 'Sign in to SMS'});
  });

  it('rejects HTML responses from a missing backend API', async () => {
    fetchMock.mockResolvedValue(new Response('<html>SPA fallback</html>', {headers: {'Content-Type': 'text/html'}}));
    render(<App />);
    expect((await screen.findByRole('alert')).textContent).toContain('authentication API is unavailable');
    expect(screen.queryByRole('heading', {name: 'Dashboard'})).toBeNull();
  });

  it('keeps the session visible and reports failed logout', async () => {
    fetchMock.mockImplementation(async url => {
      if (String(url).endsWith('/me/')) return json({user});
      if (String(url).endsWith('/csrf/')) return json({csrfToken: 'token'});
      return json({error: 'CSRF verification failed.'}, 403);
    });
    render(<App />);
    await screen.findByRole('heading', {name: 'Dashboard'});
    fireEvent.click(screen.getByRole('button', {name: 'Account menu'}));
    fireEvent.click(screen.getByRole('button', {name: 'Sign out'}));
    await waitFor(() => expect(screen.getAllByRole('alert').some(alert=>alert.textContent==='CSRF verification failed.')).toBe(true));
    expect(screen.getByRole('heading', {name: 'Dashboard'})).toBeTruthy();
  });
});

it('keeps a requested page through sign-in', async () => {
  window.history.replaceState(null, '', '/profile');
  fetchMock.mockImplementation(async input => {
    const path = String(input);
    if (path.endsWith('/me/')) return json({error: 'Authentication required.'}, 401);
    if (path.endsWith('/csrf/')) return json({csrfToken: 'token'});
    if (path.endsWith('/login/')) return json({user});
    if (path.includes('bootstrap')) return json({permissions: {manage_branches: false, manage_employees: false, view_all_branches: false}, branches: [], employees: [], roles: [], designations: []});
    return json({results: [], total_pages: 1});
  });
  render(<App />);
  await screen.findByLabelText('Username');
  expect(window.location.pathname).toBe('/profile');
  await submitLogin();
  await screen.findByRole('heading', {name: 'My profile'});
  expect(window.location.pathname).toBe('/profile');
  expect(screen.queryByRole('heading', {name: 'Dashboard'})).toBeNull();
});
