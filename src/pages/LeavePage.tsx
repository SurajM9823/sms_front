import React, {useCallback, useEffect, useState} from 'react';
import {get, LeaveOptionsResponse, LeaveSummaryResponse} from '../api/workspace';
import {Button} from '../components/ui/Button';
import {PageHeader} from '../components/ui/PageHeader';
import {Tabs, TabOption} from '../components/ui/Tabs';
import {useApp} from '../context/AppContext';
import {LeaveApprovalsTab} from './LeaveApprovalsTab';
import {LeaveBalancesTab} from './LeaveBalancesTab';
import {LeaveCalendarTab} from './LeaveCalendarTab';
import {MyLeaveTab} from './MyLeaveTab';

type LeaveTab = 'my' | 'approvals' | 'calendar' | 'balances';

export const LeavePage: React.FC = () => {
  const {activeSubTab, navigate} = useApp();
  const [options, setOptions] = useState<LeaveOptionsResponse | null>(null);
  const [summary, setSummary] = useState<LeaveSummaryResponse | null>(null);

  const loadMeta = useCallback(() => {
    get<LeaveOptionsResponse>('leave/options').then(setOptions).catch(() => {});
    get<LeaveSummaryResponse>('leave/summary').then(setSummary).catch(() => {});
  }, []);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  const tab: LeaveTab =
    activeSubTab === 'approvals' || activeSubTab === 'calendar' || activeSubTab === 'balances' || activeSubTab === 'my'
      ? activeSubTab
      : 'my';

  const canReview = Boolean(options?.permissions.can_review_leaves || options?.permissions.can_manage_balances);
  const canManageLeaveSettings = Boolean(
    options?.permissions.can_manage_types || options?.permissions.can_manage_assignments,
  );
  const tabList: TabOption[] = [
    {id: 'my', label: 'My Leave', count: summary && summary.my_pending > 0 ? summary.my_pending : undefined},
    ...(canReview
      ? [{id: 'approvals', label: 'Leave Approvals', count: summary?.total_pending_queue}]
      : []),
    {id: 'calendar', label: 'Leave Calendar'},
    {id: 'balances', label: 'Leave Balances & History'},
    ...(canManageLeaveSettings ? [{id: 'settings', label: 'Leave Settings'}] : []),
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Leave Management"
        description={
          canReview
            ? 'Apply for full/half-day leave, review team approvals, track team leave calendars, and audit balance ledgers.'
            : 'Apply for full/half-day leave, track your leave calendar, and review your balances and history.'
        }
      />

      <Tabs
        activeTab={tab}
        onChange={(id) => {
          if (id === 'settings') {
            navigate('settings', 'leave');
            return;
          }
          navigate('leave', id);
        }}
        tabs={tabList}
      />

      {tab === 'my' && <MyLeaveTab onChanged={loadMeta} />}
      {tab === 'approvals' &&
        (options && !canReview ? (
          <div className="bg-white border border-slate-200 rounded-[6px] p-5 space-y-3">
            <h2 className="text-[15px] font-semibold text-[#0F172A]">Approver Access Required</h2>
            <p className="text-[13px] text-slate-600">
              Leave Approvals is available to authorized approvers, branch administrators, and organization owners.
            </p>
            <Button size="sm" onClick={() => navigate('leave', 'my')}>
              Go to My Leave
            </Button>
          </div>
        ) : canReview ? (
          <LeaveApprovalsTab onChanged={loadMeta} />
        ) : null)}
      {tab === 'calendar' && <LeaveCalendarTab />}
      {tab === 'balances' && <LeaveBalancesTab />}
    </div>
  );
};
