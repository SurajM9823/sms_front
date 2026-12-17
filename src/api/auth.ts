export interface AuthUser {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  email: string;
  user_type: string;
  is_employee: boolean;
  read_only?: boolean;
  role: {id: number; name: string} | null;
  organization: {id: number; name: string; email?: string; phone?: string; address?: string} | null;
  branch: {id: number; name: string; code: string} | null;
  employee: {designation: {id: number; name: string}; phone: string; joined_on: string | null; address: string} | null;
}

export const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
let workspaceOrganization: number | null = null;
let identityVersion = 0;
try {workspaceOrganization=Number(sessionStorage.getItem('workspace-organization')) || null;} catch { /* Storage may be unavailable. */ }
export function activeOrganizationId() {return workspaceOrganization;}
export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}/auth/${path}/`, {
    ...options, credentials: 'include', cache: 'no-store',
    headers: {Accept: 'application/json', ...options.headers},
  });
  if (response.status === 204 && response.ok) return undefined as T;
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new ApiError('The authentication API is unavailable. Check the backend deployment and /api proxy.', response.status);
  }
  const data = await response.json();
  if (!response.ok) throw new ApiError(data.error || 'Request failed. Please retry.', response.status);
  return data;
}

function validateUser(data: {user: AuthUser}, activate = true): AuthUser {
  if (!data.user || typeof data.user.id !== 'number' || typeof data.user.username !== 'string') {
    throw new Error('The server returned an invalid user profile.');
  }
  if(activate){
    workspaceOrganization = data.user.organization?.id ?? null;
    try {if(workspaceOrganization)sessionStorage.setItem('workspace-organization',String(workspaceOrganization));else sessionStorage.removeItem('workspace-organization');}catch { /* Session still works without browser storage. */ }
  }
  return data.user;
}
export async function switchOrganization(organization: number): Promise<AuthUser> {
  ++identityVersion;
  const token = await csrfToken();
  const data=await request<{user: AuthUser}>('organization', {
    method: 'POST', headers: {'Content-Type': 'application/json', 'X-CSRFToken': token},
    body: JSON.stringify({organization}),
  });
  ++identityVersion;
  return validateUser(data);
}
export async function currentUser(): Promise<AuthUser> {
  const version=identityVersion;
  const data=await request<{user: AuthUser}>('me', workspaceOrganization?{headers:{'X-Organization-ID':String(workspaceOrganization)}}:{});
  return validateUser(data,version===identityVersion);
}
export async function csrfToken(): Promise<string> {
  return (await request<{csrfToken: string}>('csrf')).csrfToken;
}
export async function signIn(username: string, password: string): Promise<AuthUser> {
  ++identityVersion;
  const token = await csrfToken();
  const data=await request<{user: AuthUser}>('login', {
    method: 'POST', headers: {'Content-Type': 'application/json', 'X-CSRFToken': token},
    body: JSON.stringify({username, password}),
  });
  ++identityVersion;
  return validateUser(data);
}
export async function signOut(): Promise<void> {
  ++identityVersion;
  const token = await csrfToken();
  let subscription: PushSubscription | null = null;
  if ('serviceWorker' in navigator) {
    try {subscription = await (await navigator.serviceWorker.getRegistration('/'))?.pushManager?.getSubscription() || null;} catch { /* Logout still works without browser push. */ }
  }
  await request<void>('logout', {method: 'POST', headers: {'X-CSRFToken': token, 'Content-Type':'application/json'},
    body: JSON.stringify({push_endpoint:subscription?.endpoint || ''})});
  workspaceOrganization = null;
  ++identityVersion;
  try {sessionStorage.removeItem('workspace-organization');} catch { /* Optional browser storage. */ }
  try {
    await subscription?.unsubscribe();
    const registration = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration('/') : undefined;
    (await registration?.getNotifications() || []).forEach(notice=>notice.close());
  } catch { /* Server subscription has already been removed. */ }
}
