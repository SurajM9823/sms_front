import React,{useEffect,useState} from 'react';
import {useRoute} from './navigation';
import {AuthProvider, useAuth} from './context/AuthContext';
import {WorkspaceProvider} from './context/WorkspaceContext';
import {AuthGate} from './components/AuthGate';
import {ProfilePage} from './pages/ProfilePage';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/layout/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { CalendarPage } from './pages/CalendarPage';
import { SmsManagementPage } from './pages/SmsManagementPage';
import { WorkPage } from './pages/WorkPage';
import { SiteVisitsPage } from './pages/SiteVisitsPage';
import { CustomersPage } from './pages/CustomersPage';
import {InventoryPage} from './pages/InventoryPage';
import { SalesPage } from './pages/SalesPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { ProjectReportsPage } from './pages/ProjectReportsPage';
import { EmployeesPage } from './pages/EmployeesPage';
import { LeavePage } from './pages/LeavePage';
import { BranchesPage } from './pages/BranchesPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { ChatPage } from './pages/ChatPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { CustomFormsPage } from './pages/CustomFormsPage';
import { ChatProvider } from './context/ChatContext';
import {OrganizationsPage} from './pages/OrganizationsPage';

const ActivePageRouter: React.FC = () => {
  const { activeNav } = useApp();

  const route = useRoute();
  if (!route.found) return <div className="space-y-4 p-6"><h1 className="text-2xl font-semibold">Page not found</h1><p>This address does not match a workspace page.</p><a className="text-blue-800 underline" href="/dashboard">Go to dashboard</a></div>;
  switch (activeNav) {
    case 'organizations':
      return <OrganizationsPage />;
    case 'forms':
      return <CustomFormsPage />;
    case 'profile':
      return <ProfilePage />;
    case 'chat':
      return <ChatPage />;
    case 'notifications':
      return <NotificationsPage />;
    case 'documents':
      return <DocumentsPage />;
    case 'dashboard':
      return <DashboardPage />;
    case 'calendar':
      return <CalendarPage />;
    case 'sms':
      return <SmsManagementPage />;
    case 'work':
      return <WorkPage />;
    case 'siteVisits':
      return <SiteVisitsPage />;
    case 'customers':
      return <CustomersPage />;
    case 'inventory':
      return <InventoryPage/>;
    case 'sales':
      return <SalesPage />;
    case 'projects':
      return <ProjectsPage />;
    case 'projectReports':
      return <ProjectReportsPage />;
    case 'employees':
      return <EmployeesPage />;
    case 'leave':
      return <LeavePage />;
    case 'branches':
      return <BranchesPage />;
    case 'reports':
      return <ReportsPage />;
    case 'settings':
      return <SettingsPage />;
    default:
      return <DashboardPage />;
  }
};

function AuthenticatedWorkspace() {
  const {user,selectOrganization} = useAuth();
  useRoute();
  const [selectionError,setSelectionError]=useState('');
  const requested=new URLSearchParams(window.location.search).get('workspace_organization');
  const organization=requested&&/^[1-9]\d*$/.test(requested)?Number(requested):null;
  const switchNeeded=organization!==null&&organization!==user?.organization?.id;
  useEffect(()=>{
    if(!switchNeeded)return;
    let current=true;
    void selectOrganization(organization!,window.location.pathname+window.location.search).catch(e=>{if(current)setSelectionError(e.message);});
    return()=>{current=false;};
  },[organization,switchNeeded]);
  if(switchNeeded)return <div className="p-6">{selectionError?<><p role="alert">{selectionError}</p><a href="/dashboard">Return to dashboard</a></>:<p role="status">Opening organization…</p>}</div>;
  return (
    <WorkspaceProvider key={`${user!.id}:${user!.organization?.id}:${user!.branch?.id}:${user!.user_type}:${user!.read_only}`}><AppProvider>
      <ChatProvider>
        <AppShell>
          <ActivePageRouter />
        </AppShell>
      </ChatProvider>
    </AppProvider></WorkspaceProvider>
  );
}

export default function App() {
  return <AuthProvider><AuthGate><AuthenticatedWorkspace /></AuthGate></AuthProvider>;
}
