import {navigationHref} from '../../navigation';
import React from 'react';
import {
  LayoutDashboard,
  MessageSquareText,
  MessageCircle,
  Users,
  TrendingUp,
  FolderKanban,
  ClipboardList,
  UserCheck,
  Building2,
  FileBarChart2,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import { NavSection } from '../../types';
import { useApp } from '../../context/AppContext';
import { useChat } from '../../context/ChatContext';

export const NAV_ITEMS: {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'chat', label: 'Chat', icon: MessageCircle },
  { id: 'sms', label: 'SMS Management', icon: MessageSquareText },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'sales', label: 'Sales', icon: TrendingUp },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'work', label: 'Tasks & Site Visits', icon: ClipboardList },
  { id: 'employees', label: 'Employees', icon: UserCheck },
  { id: 'branches', label: 'Branches', icon: Building2 },
  { id: 'reports', label: 'Reports', icon: FileBarChart2 },
  { id: 'profile', label: 'My profile', icon: UserCheck },
  { id: 'settings', label: 'Settings', icon: Settings },
];

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) => {
  const { activeNav, navigate, state } = useApp();
  const {unreadCount} = useChat();

  const handleSelect = (id: NavSection) => {
    navigate(id);
    onCloseMobile();
  };

  const brandInitials = state.company.name
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  const renderNavList = (isCollapsed: boolean) => (
    <nav className="flex-1 px-2 py-2.5 space-y-0.5 overflow-y-auto">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = activeNav === item.id;
        return (
          <a
            key={item.id}
            href={navigationHref(item.id)}
            aria-current={isActive ? 'page' : undefined}
            onClick={event => {
              if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
              event.preventDefault(); handleSelect(item.id);
            }}
            title={isCollapsed ? item.label : undefined}
            className={`w-full flex items-center gap-2.5 px-2.5 h-9 rounded-[6px] text-[13px] font-medium transition-colors whitespace-nowrap ${
              isActive
                ? 'bg-[#1E3A8A] text-white'
                : 'text-slate-700 hover:bg-slate-100 hover:text-[#0F172A]'
            } ${isCollapsed ? 'justify-center px-0' : ''}`}
          >
            <Icon
              className={`w-[17px] h-[17px] shrink-0 ${
                isActive ? 'text-white' : 'text-slate-500'
              }`}
            />
            {!isCollapsed && <span className="truncate">{item.label}</span>}
            {item.id === 'chat' && unreadCount > 0 && (
              <span className={`ml-auto min-w-5 rounded-full px-1.5 py-0.5 text-center text-[10px] font-semibold ${isActive ? 'bg-white/20 text-white' : 'bg-blue-100 text-blue-800'}`}>
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </a>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Desktop fixed collapsible sidebar */}
      <aside
        className={`hidden lg:flex flex-col fixed inset-y-0 left-0 z-30 bg-white border-r border-slate-200 transition-[width] duration-150 no-print ${
          collapsed ? 'w-[60px]' : 'w-[228px]'
        }`}
      >
        <div
          className={`h-13 border-b border-slate-200 flex items-center shrink-0 ${
            collapsed ? 'justify-center px-2' : 'justify-between px-3.5'
          }`}
        >
          <button
            type="button"
            onClick={() => handleSelect('dashboard')}
            className="flex items-center gap-2.5 min-w-0 text-left"
          >
            {state.company.logoDataUrl ? (
              <img
                src={state.company.logoDataUrl}
                alt={state.company.name}
                className="w-7 h-7 rounded-[5px] object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-7 h-7 rounded-[5px] bg-[#1E3A8A] text-white text-[11px] font-semibold flex items-center justify-center shrink-0">
                {brandInitials}
              </div>
            )}
            {!collapsed && (
              <span className="text-[13.5px] font-semibold text-[#0F172A] truncate">
                {state.company.name}
              </span>
            )}
          </button>
          {!collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              className="p-1 text-slate-400 hover:text-[#0F172A] hover:bg-slate-100 rounded-[5px]"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        {renderNavList(collapsed)}

        {collapsed && (
          <div className="p-2 border-t border-slate-200 flex justify-center">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              className="p-1.5 text-slate-500 hover:text-[#0F172A] hover:bg-slate-100 rounded-[5px]"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </div>
        )}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[248px] max-w-[82vw] bg-white h-full border-r border-slate-200 flex flex-col shadow-xl">
            <div className="h-13 px-3.5 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-[5px] bg-[#1E3A8A] text-white text-[11px] font-semibold flex items-center justify-center shrink-0">
                  {brandInitials}
                </div>
                <span className="text-[14px] font-semibold text-[#0F172A] truncate">
                  {state.company.name}
                </span>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="p-1 text-slate-500 hover:text-[#0F172A] rounded-[5px]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderNavList(false)}
          </aside>
        </div>
      )}
    </>
  );
};
