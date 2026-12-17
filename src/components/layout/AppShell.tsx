import React, { useState } from 'react';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { ToastContainer } from '../ui/ToastContainer';
import {useAuth} from '../../context/AuthContext';

interface AppShellProps {
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const {user}=useAuth();

  return (
    <div className="min-h-screen bg-[#F5F6F8] text-[#0F172A]">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div
        className={`flex flex-col min-h-screen transition-[margin] duration-150 ${
          sidebarCollapsed ? 'lg:ml-[60px]' : 'lg:ml-[228px]'
        }`}
      >
        <Topbar onOpenMobileMenu={() => setMobileMenuOpen(true)} />
        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
          {children}
          {user?.read_only&&<div role="status" className="mt-3 rounded border border-amber-200 bg-amber-50 p-2 text-xs">Reporting access · Changes are disabled for this organization.</div>}
        </main>
      </div>

      <ToastContainer />
    </div>
  );
};
