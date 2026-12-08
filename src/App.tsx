import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/layout/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { SmsManagementPage } from './pages/SmsManagementPage';
import { CustomersPage } from './pages/CustomersPage';
import { SalesPage } from './pages/SalesPage';
import { EmployeesPage } from './pages/EmployeesPage';
import { BranchesPage } from './pages/BranchesPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';

const ActivePageRouter: React.FC = () => {
  const { activeNav } = useApp();

  switch (activeNav) {
    case 'dashboard':
      return <DashboardPage />;
    case 'sms':
      return <SmsManagementPage />;
    case 'customers':
      return <CustomersPage />;
    case 'sales':
      return <SalesPage />;
    case 'employees':
      return <EmployeesPage />;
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

export default function App() {
  return (
    <AppProvider>
      <AppShell>
        <ActivePageRouter />
      </AppShell>
    </AppProvider>
  );
}
