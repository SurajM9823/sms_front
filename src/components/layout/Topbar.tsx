import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Menu,
  Search,
  Bell,
  Building2,
  ChevronDown,
  AlertCircle,
  Cake,
  ClipboardList,
  Check,
  Settings,
  MessageSquareWarning,
  Shield,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { NAV_ITEMS } from './Sidebar';
import { getDaysUntilBirthday, toDateKey } from '../../utils/formatters';

interface TopbarProps {
  onOpenMobileMenu: () => void;
}

export const Topbar: React.FC<TopbarProps> = ({ onOpenMobileMenu }) => {
  const {
    state,
    activeNav,
    selectedCustomerId,
    navigate,
    currentUser,
    currentPermissions,
    effectiveBranchId,
    setSelectedBranchFilter,
    getBranchName,
    getHolidayStatus,
    switchActiveUser,
  } = useApp();

  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) setSearchFocused(false);
      if (notifRef.current && !notifRef.current.contains(target)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(target)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', onOutsideClick);
    return () => document.removeEventListener('mousedown', onOutsideClick);
  }, []);

  const currentNavLabel = NAV_ITEMS.find((n) => n.id === activeNav)?.label ?? 'Dashboard';
  const activeCustomer = selectedCustomerId
    ? state.customers.find((c) => c.id === selectedCustomerId)
    : undefined;

  const branchScoped = (branchId: string) =>
    effectiveBranchId === 'all' || branchId === effectiveBranchId;

  const todayKey = toDateKey();
  const todayHoliday = getHolidayStatus(todayKey);

  // Live alerts for notification bell (respects branch isolation, compulsory reports, holidays, and open inquiries)
  const alerts = useMemo(() => {
    const openInquiries = state.visits.filter(
      (v) =>
        v.entryType === 'Inquiry' &&
        (v.inquiryStatus === 'Open' || !v.inquiryStatus) &&
        branchScoped(v.branchId)
    );

    const failedSmsCount = state.smsLogs.filter(
      (s) => s.status === 'Failed (Demo)' && branchScoped(s.branchId)
    ).length;

    const todayBirthdays = state.employees.filter(
      (e) =>
        e.status === 'Active' &&
        branchScoped(e.branchId) &&
        getDaysUntilBirthday(e.dateOfBirth) === 0
    );

    const submittedTodayIds = new Set(
      state.dailyReports.filter((r) => r.date === todayKey).map((r) => r.employeeId)
    );

    const missingDailyReports =
      state.generalSettings.dailyReportDeadlineEnabled && !todayHoliday.isHoliday
        ? state.employees.filter(
            (e) =>
              e.status === 'Active' &&
              e.dailyReportRequired &&
              branchScoped(e.branchId) &&
              !submittedTodayIds.has(e.id)
          )
        : [];

    return {
      openInquiries,
      failedSmsCount,
      todayBirthdays,
      missingDailyReports,
      totalCount:
        (openInquiries.length > 0 ? 1 : 0) +
        (failedSmsCount > 0 ? 1 : 0) +
        (todayBirthdays.length > 0 ? 1 : 0) +
        (missingDailyReports.length > 0 ? 1 : 0),
    };
  }, [
    state.visits,
    state.smsLogs,
    state.employees,
    state.dailyReports,
    state.generalSettings.dailyReportDeadlineEnabled,
    todayHoliday.isHoliday,
    todayKey,
    effectiveBranchId,
  ]);

  // Global quick search results
  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return { customers: [], employees: [], sales: [] };
    return {
      customers: state.customers
        .filter(
          (c) =>
            branchScoped(c.branchId) &&
            (c.name.toLowerCase().includes(q) || c.mobile.includes(q))
        )
        .slice(0, 4),
      employees: state.employees
        .filter(
          (e) =>
            branchScoped(e.branchId) &&
            (e.fullName.toLowerCase().includes(q) ||
              e.mobile.includes(q) ||
              e.designation.toLowerCase().includes(q))
        )
        .slice(0, 3),
      sales: state.sales
        .filter(
          (s) =>
            branchScoped(s.branchId) &&
            (s.referenceNumber.toLowerCase().includes(q) ||
              s.customerName.toLowerCase().includes(q))
        )
        .slice(0, 3),
    };
  }, [query, state.customers, state.employees, state.sales, effectiveBranchId]);

  const hasSearchHits =
    searchResults.customers.length > 0 ||
    searchResults.employees.length > 0 ||
    searchResults.sales.length > 0;

  const userInitials = currentUser.name
    .split(' ')
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
    .toUpperCase();

  return (
    <header className="h-13 bg-white border-b border-slate-200 sticky top-0 z-20 px-4 lg:px-6 flex items-center justify-between gap-3 no-print">
      {/* Left: Mobile menu + Breadcrumb / Page Title */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open menu"
          className="lg:hidden p-1.5 -ml-1.5 text-slate-700 hover:bg-slate-100 rounded-[6px]"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-1.5 text-[13.5px] min-w-0">
          <span className="font-semibold text-[#0F172A] truncate">{currentNavLabel}</span>
          {activeCustomer && (
            <>
              <span className="text-slate-400">/</span>
              <span className="text-slate-700 truncate">{activeCustomer.name}</span>
            </>
          )}
        </div>
      </div>

      {/* Right: Search + Branch Selector + Notifications + Profile */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {/* Global Search */}
        <div ref={searchRef} className="relative hidden md:block w-[220px] xl:w-[270px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onFocus={() => setSearchFocused(true)}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search customers, staff, ref..."
            className="w-full h-8 pl-8 pr-2.5 text-[12.5px] text-[#0F172A] bg-slate-50 border border-slate-200 rounded-[6px] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#1E3A8A]"
          />
          {searchFocused && query.trim().length > 0 && (
            <div className="absolute right-0 mt-1.5 w-[310px] bg-white border border-slate-200 rounded-[6px] shadow-lg py-1.5 z-40">
              {!hasSearchHits ? (
                <div className="px-3 py-3 text-[12.5px] text-slate-500">No matching records.</div>
              ) : (
                <>
                  {searchResults.customers.length > 0 && (
                    <div>
                      <div className="px-3 py-1 text-[11px] font-medium text-slate-500">
                        Customers
                      </div>
                      {searchResults.customers.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            navigate('customers', 'list', c.id);
                            setQuery('');
                            setSearchFocused(false);
                          }}
                          className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center justify-between gap-2"
                        >
                          <span className="text-[12.5px] font-medium text-[#0F172A] truncate">
                            {c.name}
                          </span>
                          <span className="text-[11.5px] text-slate-500 font-mono-num shrink-0">
                            {c.mobile}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.employees.length > 0 && (
                    <div className="mt-1 pt-1 border-t border-slate-100">
                      <div className="px-3 py-1 text-[11px] font-medium text-slate-500">
                        Employees
                      </div>
                      {searchResults.employees.map((e) => (
                        <button
                          key={e.id}
                          type="button"
                          onClick={() => {
                            navigate('employees', 'list');
                            setQuery('');
                            setSearchFocused(false);
                          }}
                          className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center justify-between gap-2"
                        >
                          <span className="text-[12.5px] font-medium text-[#0F172A] truncate">
                            {e.fullName}
                          </span>
                          <span className="text-[11.5px] text-slate-500 truncate">
                            {e.designation}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.sales.length > 0 && (
                    <div className="mt-1 pt-1 border-t border-slate-100">
                      <div className="px-3 py-1 text-[11px] font-medium text-slate-500">Sales</div>
                      {searchResults.sales.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            navigate('sales');
                            setQuery('');
                            setSearchFocused(false);
                          }}
                          className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center justify-between gap-2"
                        >
                          <span className="text-[12.5px] font-medium text-[#0F172A] truncate">
                            {s.customerName}
                          </span>
                          <span className="text-[11.5px] text-slate-500 font-mono-num shrink-0">
                            {s.referenceNumber}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Branch Selector (Only Organization Admin can switch branches) */}
        <div className="hidden sm:flex items-center gap-1.5">
          <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          {currentPermissions.viewAllBranches ? (
            <select
              aria-label="Current branch filter"
              value={effectiveBranchId}
              onChange={(e) => setSelectedBranchFilter(e.target.value)}
              className="h-8 pl-2 pr-6 text-[12.5px] font-medium text-[#0F172A] bg-white border border-slate-300 rounded-[6px] focus:outline-none focus:border-[#1E3A8A]"
            >
              <option value="all">All Branches</option>
              {state.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          ) : (
            <span className="text-[12.5px] font-medium text-slate-700 px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-[6px] whitespace-nowrap">
              {getBranchName(effectiveBranchId)}
            </span>
          )}
        </div>

        {/* Notifications */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((v) => !v);
              setProfileOpen(false);
            }}
            aria-label="Alerts and notifications"
            className="relative h-8 w-8 flex items-center justify-center rounded-[6px] text-slate-600 hover:text-[#0F172A] hover:bg-slate-100 transition-colors"
          >
            <Bell className="w-[17px] h-[17px]" />
            {alerts.totalCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#B91C1C] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                {alerts.totalCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-1.5 w-[320px] bg-white border border-slate-200 rounded-[6px] shadow-lg z-40">
              <div className="px-3.5 py-2.5 border-b border-slate-200 flex items-center justify-between">
                <span className="text-[13px] font-semibold text-[#0F172A]">Operational Alerts</span>
                <span className="text-[11.5px] text-slate-500 tabular-nums">
                  {alerts.totalCount} active
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {alerts.totalCount === 0 ? (
                  <div className="px-3.5 py-5 text-center text-[12.5px] text-slate-500">
                    All clear. No pending alerts.
                  </div>
                ) : (
                  <>
                    {alerts.openInquiries.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          navigate('customers', 'visits');
                          setNotifOpen(false);
                        }}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-start gap-2.5"
                      >
                        <MessageSquareWarning className="w-4 h-4 text-[#1E3A8A] shrink-0 mt-0.5" />
                        <div>
                          <p className="text-[12.5px] font-medium text-[#0F172A]">
                            {alerts.openInquiries.length} open customer inquir
                            {alerts.openInquiries.length > 1 ? 'ies' : 'y'}
                          </p>
                          <p className="text-[11.5px] text-slate-500 truncate max-w-[240px]">
                            {alerts.openInquiries
                              .slice(0, 2)
                              .map((i) => i.customerName)
                              .join(', ')}
                          </p>
                        </div>
                      </button>
                    )}

                    {alerts.failedSmsCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          navigate('sms', 'history');
                          setNotifOpen(false);
                        }}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-start gap-2.5"
                      >
                        <AlertCircle className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />
                        <div>
                          <p className="text-[12.5px] font-medium text-[#0F172A]">
                            {alerts.failedSmsCount} failed SMS record
                            {alerts.failedSmsCount > 1 ? 's' : ''}
                          </p>
                          <p className="text-[11.5px] text-slate-500">
                            Open SMS History to review or retry
                          </p>
                        </div>
                      </button>
                    )}

                    {alerts.todayBirthdays.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          navigate('employees', 'birthdays');
                          setNotifOpen(false);
                        }}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-start gap-2.5"
                      >
                        <Cake className="w-4 h-4 text-[#1E3A8A] shrink-0 mt-0.5" />
                        <div>
                          <p className="text-[12.5px] font-medium text-[#0F172A]">
                            {alerts.todayBirthdays.length} employee birthday
                            {alerts.todayBirthdays.length > 1 ? 's' : ''} today
                          </p>
                          <p className="text-[11.5px] text-slate-500">
                            {alerts.todayBirthdays.map((e) => e.fullName).join(', ')}
                          </p>
                        </div>
                      </button>
                    )}

                    {alerts.missingDailyReports.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          navigate('employees', 'daily');
                          setNotifOpen(false);
                        }}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-start gap-2.5"
                      >
                        <ClipboardList className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                        <div>
                          <p className="text-[12.5px] font-medium text-[#0F172A]">
                            {alerts.missingDailyReports.length} missing compulsory daily report
                            {alerts.missingDailyReports.length > 1 ? 's' : ''}
                          </p>
                          <p className="text-[11.5px] text-slate-500">
                            {alerts.missingDailyReports
                              .slice(0, 3)
                              .map((e) => e.fullName)
                              .join(', ')}
                          </p>
                        </div>
                      </button>
                    )}
                  </>
                )}
              </div>
              {todayHoliday.isHoliday && (
                <div className="px-3.5 py-2 border-t border-slate-100 bg-slate-50 text-[11.5px] text-slate-600">
                  {todayHoliday.reason} — daily report alerts paused.
                </div>
              )}
            </div>
          )}
        </div>

        {/* User Profile Menu */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((v) => !v);
              setNotifOpen(false);
            }}
            className="h-8 pl-1.5 pr-2 rounded-[6px] border border-slate-200 hover:bg-slate-50 flex items-center gap-2 transition-colors"
          >
            <span className="w-6 h-6 rounded-[4px] bg-[#1E3A8A] text-white text-[11px] font-semibold flex items-center justify-center shrink-0">
              {userInitials}
            </span>
            <span className="hidden sm:inline text-[12.5px] font-medium text-[#0F172A] max-w-[125px] truncate">
              {currentUser.name}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-1.5 w-[275px] bg-white border border-slate-200 rounded-[6px] shadow-lg z-40 py-1">
              <div className="px-3.5 py-2.5 border-b border-slate-100">
                <p className="text-[13px] font-semibold text-[#0F172A] truncate">
                  {currentUser.name}
                </p>
                <p className="text-[11.5px] text-slate-500 truncate flex items-center gap-1 mt-0.5">
                  <Shield className="w-3 h-3 text-[#1E3A8A] shrink-0" />
                  <span>
                    {currentUser.role} · {getBranchName(currentUser.branchId)}
                  </span>
                </p>
              </div>

              <div className="px-3.5 pt-2 pb-1 text-[11px] font-medium text-slate-500">
                Switch Portal Account (Branch &amp; Role Test)
              </div>
              <div className="max-h-56 overflow-y-auto">
                {state.users
                  .filter((u) => u.status === 'Active')
                  .map((u) => {
                    const selected = u.id === currentUser.id;
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => {
                          switchActiveUser(u.id);
                          setProfileOpen(false);
                        }}
                        className="w-full px-3.5 py-1.5 text-left hover:bg-slate-50 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-[12.5px] font-medium text-[#0F172A] truncate">
                            {u.name}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {u.role} · {getBranchName(u.branchId)}
                          </p>
                        </div>
                        {selected && <Check className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0" />}
                      </button>
                    );
                  })}
              </div>

              <div className="border-t border-slate-100 mt-1 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    navigate('settings');
                    setProfileOpen(false);
                  }}
                  className="w-full px-3.5 py-2 text-left text-[12.5px] text-slate-700 hover:bg-slate-50 hover:text-[#0F172A] flex items-center gap-2"
                >
                  <Settings className="w-3.5 h-3.5 text-slate-500" />
                  <span>Application Settings</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
