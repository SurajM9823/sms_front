import {useSyncExternalStore} from 'react';
import type {NavSection} from './types';

export const pagePaths: Record<NavSection, string> = {
<<<<<<< HEAD
  dashboard: '/dashboard', calendar: '/calendar', chat: '/chat', notifications: '/notifications', documents: '/documents', forms: '/forms', customers: '/customers', sales: '/sales', inventory:'/inventory',
  projects: '/projects', projectReports: '/project-reports', employees: '/employees',
=======
  dashboard: '/dashboard', calendar: '/calendar', chat: '/chat', notifications: '/notifications', documents: '/documents', forms: '/forms', customers: '/customers', sales: '/sales',
  projects: '/projects', projectReports: '/project-reports', employees: '/employees', leave: '/leave',
>>>>>>> 69054b0eedd4e4511dda825ddc5e162f13444765
  branches: '/branches', reports: '/reports', sms: '/sms', profile: '/profile', settings: '/settings',
  work: '/work', siteVisits: '/site-visits',
};
const tabs: Partial<Record<NavSection, string[]>> = {
  customers: ['inquiries', 'followups', 'overdue', 'overview', 'activities', 'sales'],
  employees: ['list', 'birthdays', 'daily', 'field'],
  leave: ['my', 'approvals', 'calendar', 'balances'],
  sms: ['campaigns', 'automation', 'history', 'templates', 'gateway', 'schedule'],
  settings: ['gateway', 'roles', 'general', 'leave'],
  reports: ['overview', 'performance', 'custom-forms', 'customers', 'inquiries', 'visits', 'sales', 'sms', 'daily', 'field', 'branchwise', 'projects', 'work', 'employee-work', 'site-visits', 'followups'],
};
export interface NavigationRoute {
  section: NavSection;
  subTab?: string;
  selectedCustomerId?: string;
  projectId?: number;
  workId?: number;
  customFormId?: number;
  formMode?: 'design'|'new'|'report';
  submissionId?: number;
  found: boolean;
}
export function readRoute(address = window.location.pathname + window.location.search): NavigationRoute {
  const url = new URL(address, window.location.origin);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  if (path === '/') return {section: 'dashboard', found: true};
  const submission = path.match(/^\/forms\/submissions\/([1-9]\d*)$/);
  if (submission) return {section:'forms',submissionId:Number(submission[1]),found:true};
  const form = path.match(/^\/forms\/([1-9]\d*)\/(design|new|report)$/);
  if (form) return {section:'forms',customFormId:Number(form[1]),formMode:form[2] as NavigationRoute['formMode'],found:true};
  if (path === '/inquiries') return {section: 'customers', subTab: 'inquiries', found: true};
  if (path === '/follow-ups') return {section: 'customers', subTab: url.searchParams.get('status') === 'overdue' ? 'overdue' : 'followups', found: true};
  const project = path.match(/^\/projects\/([1-9]\d*)$/);
  if (project) return {section: 'projects', projectId: Number(project[1]), found: true};
  const work = path.match(/^\/work\/([1-9]\d*)$/);
  if (work) return {section: 'work', workId: Number(work[1]), found: true};
  const customer = path.match(/^\/customers\/([1-9]\d*)(?:\/(overview|inquiries|activities|followups|sales))?$/);
  if (customer) return {section: 'customers', selectedCustomerId: customer[1], subTab: customer[2], found: true};
  for (const [section, base] of Object.entries(pagePaths) as [NavSection, string][]) {
    if (path === base) return {section, found: true};
    const subTab = path.startsWith(base + '/') ? path.slice(base.length + 1) : '';
    if (subTab && tabs[section]?.includes(subTab)) return {section, subTab, found: true};
  }
  return {section: 'dashboard', found: false};
}
export function navigationHref(section: NavSection, subTab?: string, customerId?: string | null) {
  if (section === 'customers') {
    if (customerId && /^[1-9]\d*$/.test(customerId)) return `/customers/${customerId}${subTab && tabs.customers?.includes(subTab) ? '/' + subTab : ''}`;
    if (subTab === 'inquiries') return '/inquiries';
    if (subTab === 'followups' || subTab === 'overdue') return '/follow-ups' + (subTab === 'overdue' ? '?status=overdue' : '');
  }
  return pagePaths[section] + (subTab && tabs[section]?.includes(subTab) ? '/' + subTab : '');
}
export function visitUrl(path: string, replace = false) {
  if (window.location.pathname + window.location.search === path) return;
  window.history[replace ? 'replaceState' : 'pushState'](null, '', path);
  window.dispatchEvent(new Event('workspace-navigation'));
}
export function navigatePage(section: NavSection, subTab?: string, customerId?: string | null) {
  visitUrl(navigationHref(section, subTab, customerId));
}
function subscribe(listener: () => void) {
  window.addEventListener('popstate', listener);
  window.addEventListener('workspace-navigation', listener);
  return () => {
    window.removeEventListener('popstate', listener);
    window.removeEventListener('workspace-navigation', listener);
  };
}
export function useRoute() {
  const address = useSyncExternalStore(subscribe, () => window.location.pathname + window.location.search);
  return readRoute(address);
}
