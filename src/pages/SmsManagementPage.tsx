import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Send,
  Eye,
  Plus,
  Pencil,
  Info,
  CheckSquare,
  Square,
  Download,
  Printer,
  Users,
} from 'lucide-react';
import { ApiError } from '../api/auth';
import { Directory, EmployeeRecord, exportRecords, get, mutate } from '../api/workspace';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/ui/PageHeader';
import { Tabs } from '../components/ui/Tabs';
import { Button } from '../components/ui/Button';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { DateRangeFilter } from '../components/ui/DateRangeFilter';
import { PaginationBar, usePagination } from '../components/ui/Pagination';
import { PrintHeader } from '../components/ui/PrintHeader';
import {
  Field,
  SearchInput,
  ToggleSwitch,
  inputBaseClass,
  textareaBaseClass,
} from '../components/ui/FormControls';
import { SmsTemplate, SmsType } from '../types';
import {
  SMS_VARIABLES,
  formatDateShort,
  formatDateTimeShort,
  renderSmsTemplate,
} from '../utils/formatters';

type SmsTab = 'campaigns' | 'automation' | 'history' | 'templates';
type AudienceType = 'all_people' | 'customers' | 'employees';

interface CampaignRecipient {
  id: string;
  name: string;
  mobile: string;
  branchId: string;
  kind: 'Customer' | 'Employee';
  meta: string;
}

interface CampaignCustomerRecord {
  id: number;
  name: string;
  mobile: string;
  branch: { id: number };
}

interface CampaignQueueStatus {
  worker: { online: boolean };
  gateway: { ready: boolean; error: string };
  campaigns: { id: number; counts: Record<string, number> }[];
}

interface SmsHistoryRecord {
  id: number;
  campaign_id: number | null;
  trigger: string;
  recipient: string;
  recipient_name: string;
  message: string;
  scheduled_at: string;
  status: string;
  detail: string;
  sender_id: string;
  sms_count: number | null;
  created_at: string;
  processed_at: string | null;
  attempts: number;
  retryable: boolean;
  branch: string;
}

interface SmsHistoryResponse extends Directory<SmsHistoryRecord> {
  summary: Record<string, number>;
}

interface AutomationRule {
  trigger: string;
  label: string;
  audience: string;
  enabled: boolean;
  template: string;
  delay_minutes: number;
  lead_minutes: number;
  send_hour: number;
}

interface AutomationRulesResponse {
  results: AutomationRule[];
  placeholders: string[];
  timezone: string;
}

const AUTOMATION_DETAILS: Record<string, string> = {
  customer_registered: 'Queue a welcome message when an active customer is registered.',
  inquiry_registered: 'Queue a confirmation when an inquiry is registered.',
  sale_recorded: 'Queue a purchase confirmation when a sale is recorded.',
  showroom_visit: 'Queue a thank-you message when a showroom visit is recorded.',
  site_visit: 'Queue a message when a site visit is recorded.',
  birthday: 'Schedule one employee birthday message each year at the configured hour.',
  joining_anniversary: 'Schedule one employee work-anniversary message each year.',
  followup_due: 'Remind the assigned employee before a pending follow-up is due.',
  followup_overdue: 'Remind the assigned employee and branch managers about overdue follow-ups.',
  work_assigned: 'Notify assigned employees when work is assigned, reassigned, or rescheduled.',
  work_returned: 'Notify the assigned employee when work is returned for correction.',
  work_approved: 'Notify the assigned employee when work is approved.',
  work_overdue: 'Notify assigned employees and branch managers about overdue work.',
  project_phase: 'Notify the assigned employee when a project phase changes.',
};

const DAILY_AUTOMATION_TRIGGERS = new Set([
  'birthday', 'joining_anniversary', 'followup_overdue', 'work_overdue',
]);

async function getAllPages<T>(path: string, query: Record<string, string>, signal: AbortSignal) {
  const results: T[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    const data = await get<Directory<T>>(path, { ...query, page, page_size: 100 }, signal);
    results.push(...data.results);
    totalPages = data.total_pages;
    page += 1;
  } while (page <= totalPages && !signal.aborted);
  return results;
}

function AutomationRuleCard({
  rule,
  placeholders,
  timezone,
  onSave,
}: {
  rule: AutomationRule;
  placeholders: string[];
  timezone: string;
  onSave: (rule: AutomationRule) => Promise<void>;
}) {
  const [draft, setDraft] = useState(rule);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    setDraft(rule);
    setSaved(false);
  }, [rule]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(rule);

  const save = async () => {
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      await onSave(draft);
      setSaved(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to save this automation rule.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-[6px] p-4 flex flex-col justify-between gap-3.5">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-[14px] font-semibold text-[#0F172A]">{rule.label}</h3>
            <p className="text-[12.5px] text-slate-600 mt-0.5 leading-snug">
              {AUTOMATION_DETAILS[rule.trigger] || `Send to ${rule.audience.toLowerCase()} when this event occurs.`}
            </p>
            <p className="text-[11.5px] text-slate-500 mt-1">Recipient: {rule.audience}</p>
          </div>
          <ToggleSwitch
            checked={draft.enabled}
            disabled={saving}
            ariaLabel={`Toggle ${rule.label}`}
            onChange={(enabled) => setDraft((current) => ({ ...current, enabled }))}
          />
        </div>

        <Field label="Message Template">
          <textarea
            rows={3}
            maxLength={1000}
            value={draft.template}
            disabled={saving}
            onChange={(event) => setDraft((current) => ({ ...current, template: event.target.value }))}
            className={textareaBaseClass}
          />
          <p className="mt-1 text-[11px] text-slate-500">
            Available variables: {placeholders.map((item) => `{${item}}`).join(', ')}
          </p>
        </Field>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Delay after event (minutes)">
            <input
              type="number"
              min={0}
              max={43200}
              value={draft.delay_minutes}
              disabled={saving}
              onChange={(event) => setDraft((current) => ({ ...current, delay_minutes: Number(event.target.value) }))}
              className={inputBaseClass}
            />
          </Field>
          {rule.trigger === 'followup_due' && (
            <Field label="Reminder lead time (minutes)">
              <input
                type="number"
                min={1}
                max={10080}
                value={draft.lead_minutes}
                disabled={saving}
                onChange={(event) => setDraft((current) => ({ ...current, lead_minutes: Number(event.target.value) }))}
                className={inputBaseClass}
              />
            </Field>
          )}
          {DAILY_AUTOMATION_TRIGGERS.has(rule.trigger) && (
            <Field label={`Daily send hour (0–23, ${timezone})`}>
              <input
                type="number"
                min={0}
                max={23}
                value={draft.send_hour}
                disabled={saving}
                onChange={(event) => setDraft((current) => ({ ...current, send_hour: Number(event.target.value) }))}
                className={inputBaseClass}
              />
            </Field>
          )}
        </div>
      </div>

      <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
        <StatusBadge status={draft.enabled ? 'Enabled' : 'Disabled'} />
        <div className="flex items-center gap-2">
          {error && <span role="alert" className="text-xs text-red-700">{error}</span>}
          {saved && <span role="status" className="text-xs text-green-700">Saved</span>}
          <Button size="sm" variant={dirty ? 'primary' : 'secondary'} disabled={saving || !dirty} onClick={() => void save()}>
            {saving ? 'Saving...' : 'Save Rule'}
          </Button>
        </div>
      </div>
    </div>
  );
}

export const SmsManagementPage: React.FC = () => {
  const {
    state,
    activeSubTab, navigate,
    effectiveBranchId,
    currentPermissions,
    getBranchName,
    sendCampaignSms,
    addTemplate,
    updateTemplate,
    toggleTemplateEnabled,
  } = useApp();

  const tab: SmsTab = ['campaigns', 'automation', 'history', 'templates'].includes(activeSubTab || '') ? activeSubTab as SmsTab : 'campaigns';
  const [gateway, setGateway] = useState<{ enabled: boolean; has_token: boolean; sender_id: string; provider_name: string } | null>(null);
  const [gatewayLoading, setGatewayLoading] = useState(true);
  const [gatewayError, setGatewayError] = useState('');
  const [gatewayRetry, setGatewayRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setGatewayLoading(true);
    setGatewayError('');
    get<{ enabled: boolean; has_token: boolean; sender_id: string; provider_name: string }>('sms/settings', {}, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setGateway(data); })
      .catch((error) => { if (!controller.signal.aborted) setGatewayError(error instanceof Error ? error.message : 'Unable to load SMS gateway settings.'); })
      .finally(() => { if (!controller.signal.aborted) setGatewayLoading(false); });
    return () => controller.abort();
  }, [gatewayRetry]);
  const setTab = (tab: SmsTab) => navigate('sms', tab);

  // --- Campaign State ---
  const [recipientDirectory, setRecipientDirectory] = useState<{ customers: CampaignCustomerRecord[]; employees: EmployeeRecord[] }>({ customers: [], employees: [] });
  const [recipientsLoading, setRecipientsLoading] = useState(true);
  const [recipientsError, setRecipientsError] = useState('');
  const [recipientsRetry, setRecipientsRetry] = useState(0);
  const [audienceType, setAudienceType] = useState<AudienceType>('all_people');
  const [campaignBranch, setCampaignBranch] = useState<string>(
    effectiveBranchId === 'all' ? 'all' : effectiveBranchId
  );
  const [recipientSearch, setRecipientSearch] = useState('');
  const [sendToAllMode, setSendToAllMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [campaignMessage, setCampaignMessage] = useState(
    'Dear {recipient_name}, thank you for staying connected with {company_name} ({branch_name}).'
  );
  const [confirmSendOpen, setConfirmSendOpen] = useState(false);
  const [campaignSending, setCampaignSending] = useState(false);
  const [campaignSendError, setCampaignSendError] = useState('');
  const campaignRequest = useRef<{ fingerprint: string; requestId: string } | null>(null);
  const [lastCampaignResult, setLastCampaignResult] = useState<{
    mode: 'demo' | 'live';
    sentCount: number;
    failedCount: number;
    timestamp: string;
    campaignId?: number;
    counts?: Record<string, number>;
    workerOnline?: boolean;
    gatewayError?: string;
    statusError?: string;
  } | null>(null);
  const [automationRules, setAutomationRules] = useState<AutomationRulesResponse | null>(null);
  const [automationRulesLoading, setAutomationRulesLoading] = useState(true);
  const [automationRulesError, setAutomationRulesError] = useState('');
  const [automationRetry, setAutomationRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setRecipientsLoading(true);
    setRecipientsError('');
    Promise.all([
      getAllPages<CampaignCustomerRecord>('customers', { status: 'Active' }, controller.signal),
      getAllPages<EmployeeRecord>('employees', { status: 'Active' }, controller.signal),
    ])
      .then(([customers, employees]) => {
        if (!controller.signal.aborted) setRecipientDirectory({ customers, employees });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setRecipientsError(error instanceof Error ? error.message : 'Unable to load SMS recipients.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setRecipientsLoading(false);
      });
    return () => controller.abort();
  }, [recipientsRetry]);

  useEffect(() => {
    if (!currentPermissions.viewAllBranches) {
      setAutomationRulesLoading(false);
      return;
    }
    const controller = new AbortController();
    setAutomationRulesLoading(true);
    setAutomationRulesError('');
    get<AutomationRulesResponse>('sms/rules', {}, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setAutomationRules(data); })
      .catch((error) => { if (!controller.signal.aborted) setAutomationRulesError(error instanceof Error ? error.message : 'Unable to load automation rules.'); })
      .finally(() => { if (!controller.signal.aborted) setAutomationRulesLoading(false); });
    return () => controller.abort();
  }, [automationRetry, currentPermissions.viewAllBranches]);

  const saveAutomationRule = async (rule: AutomationRule) => {
    const updated = await mutate<AutomationRulesResponse>('sms/rules', rule, 'PATCH');
    setAutomationRules(updated);
  };

  const liveCampaignId = lastCampaignResult?.mode === 'live' ? lastCampaignResult.campaignId : undefined;
  useEffect(() => {
    if (!liveCampaignId) return;
    const controller = new AbortController();
    const refresh = () => {
      get<CampaignQueueStatus>('sms/queue', { campaign: String(liveCampaignId) }, controller.signal)
        .then((status) => {
          if (controller.signal.aborted) return;
          const campaign = status.campaigns.find((row) => row.id === liveCampaignId);
          setLastCampaignResult((current) => current?.campaignId === liveCampaignId
            ? {
                ...current,
                counts: campaign?.counts ?? current.counts,
                workerOnline: status.worker.online,
                gatewayError: status.gateway.ready ? '' : status.gateway.error || 'The SMS gateway is not ready.',
                statusError: '',
              }
            : current);
        })
        .catch((error) => {
          if (!controller.signal.aborted) {
            setLastCampaignResult((current) => current?.campaignId === liveCampaignId
              ? { ...current, statusError: error instanceof Error ? error.message : 'Unable to refresh campaign status.' }
              : current);
          }
        });
    };
    refresh();
    const timer = window.setInterval(refresh, 5000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [liveCampaignId]);

  useEffect(() => {
    if (!currentPermissions.viewAllBranches) {
      setCampaignBranch(effectiveBranchId);
    } else if (effectiveBranchId !== 'all') {
      setCampaignBranch(effectiveBranchId);
    } else {
      setCampaignBranch((current) => current === 'all' || state.branches.some((branch) => branch.id === current) ? current : 'all');
    }
  }, [effectiveBranchId, currentPermissions.viewAllBranches, state.branches]);

  // Full recipient pool scoped by role + selected branch + audience (Customers, Employees, or All People)
  const fullAudiencePool = useMemo<CampaignRecipient[]>(() => {
    const customerList: CampaignRecipient[] = recipientDirectory.customers.map((c) => ({
      id: `cust:${c.id}`,
      name: c.name,
      mobile: c.mobile,
      branchId: String(c.branch.id),
      kind: 'Customer',
      meta: `Customer · ${getBranchName(String(c.branch.id))}`,
    }));

    const employeeList: CampaignRecipient[] = recipientDirectory.employees
      .filter((e) => e.status === 'Active')
      .map((e) => ({
        id: `emp:${e.id}`,
        name: e.full_name,
        mobile: e.phone,
        branchId: String(e.branch.id),
        kind: 'Employee',
        meta: `Employee (${e.designation.name}) · ${getBranchName(String(e.branch.id))}`,
      }));

    let combined: CampaignRecipient[];
    if (audienceType === 'customers') {
      combined = customerList;
    } else if (audienceType === 'employees') {
      combined = employeeList;
    } else {
      // Combine Customers + Active Employees, deduplicating identical mobile numbers
      const seenMobiles = new Set<string>();
      combined = [];
      for (const item of [...customerList, ...employeeList]) {
        const key = item.mobile.replace(/\D/g, '');
        if (key && seenMobiles.has(key)) continue;
        if (key) seenMobiles.add(key);
        combined.push(item);
      }
    }

    return combined.filter((item) => {
      if (!currentPermissions.viewAllBranches && item.branchId !== effectiveBranchId) {
        return false;
      }
      if (campaignBranch !== 'all' && item.branchId !== campaignBranch) {
        return false;
      }
      return true;
    });
  }, [
    audienceType,
    recipientDirectory,
    campaignBranch,
    effectiveBranchId,
    currentPermissions.viewAllBranches,
    getBranchName,
  ]);

  const availableRecipients = useMemo(() => {
    const q = recipientSearch.trim().toLowerCase();
    if (!q) return fullAudiencePool;
    return fullAudiencePool.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.mobile.includes(q) ||
        item.meta.toLowerCase().includes(q)
    );
  }, [fullAudiencePool, recipientSearch]);

  const recipientPagination = usePagination(availableRecipients, 15);

  const selectedRecipientObjects = useMemo(() => {
    if (sendToAllMode) {
      return fullAudiencePool;
    }
    const idSet = new Set(selectedIds);
    return fullAudiencePool.filter((r) => idSet.has(r.id));
  }, [sendToAllMode, fullAudiencePool, selectedIds]);

  const toggleRecipient = (id: string) => {
    if (sendToAllMode) {
      setSendToAllMode(false);
      setSelectedIds(fullAudiencePool.map((r) => r.id).filter((x) => x !== id));
      return;
    }
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSelectAllMatching = () => {
    const allIds = availableRecipients.map((r) => r.id);
    const allSelected =
      sendToAllMode || (allIds.length > 0 && allIds.every((id) => selectedIds.includes(id)));
    if (allSelected) {
      setSendToAllMode(false);
      setSelectedIds((prev) => prev.filter((id) => !allIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...allIds])));
    }
  };

  const campaignVariableChips = useMemo(() => {
    if (audienceType === 'all_people') {
      return ['{recipient_name}', '{company_name}', '{branch_name}', '{date}'];
    }
    if (audienceType === 'customers') {
      return ['{recipient_name}', '{customer_name}', '{company_name}', '{branch_name}', '{date}'];
    }
    return ['{recipient_name}', '{employee_name}', '{company_name}', '{branch_name}', '{date}'];
  }, [audienceType]);
  const campaignHasSalePlaceholders = /\{(?:amount|reference|reference_number)(?:[!:][^{}]*)?\}/.test(campaignMessage);
  const campaignSalePlaceholderMessage = 'Sale placeholders {amount}, {reference} and {reference_number} need a sale record. For personalized values, enable the sale-recorded automation; for a bulk campaign, replace them with fixed text or remove them.';

  const audienceCounts = useMemo(() => {
    let customers = 0;
    let employees = 0;
    for (const r of selectedRecipientObjects) {
      if (r.kind === 'Customer') customers += 1;
      else employees += 1;
    }
    return { customers, employees };
  }, [selectedRecipientObjects]);

  const campaignPreviews = useMemo(() => {
    const sourcePool =
      selectedRecipientObjects.length > 0 ? selectedRecipientObjects : availableRecipients;
    const sampleCustomer = sourcePool.find((r) => r.kind === 'Customer');
    const sampleEmployee = sourcePool.find((r) => r.kind === 'Employee');

    const renderFor = (rec: CampaignRecipient) =>
      renderSmsTemplate(campaignMessage, {
        recipient_name: rec.name,
        customer_name: rec.name,
        employee_name: rec.name,
        company_name: state.company.name,
        branch_name: getBranchName(rec.branchId),
      });

    const items: { label: string; kind: 'Customer' | 'Employee'; text: string }[] = [];
    if (sampleCustomer && (audienceType !== 'employees' || audienceCounts.customers > 0)) {
      items.push({
        label: `Customer · ${sampleCustomer.name}`,
        kind: 'Customer',
        text: renderFor(sampleCustomer),
      });
    }
    if (sampleEmployee && (audienceType !== 'customers' || audienceCounts.employees > 0)) {
      items.push({
        label: `Employee · ${sampleEmployee.name}`,
        kind: 'Employee',
        text: renderFor(sampleEmployee),
      });
    }
    if (items.length === 0) {
      items.push({
        label: 'Sample Recipient',
        kind: audienceType === 'employees' ? 'Employee' : 'Customer',
        text: renderSmsTemplate(campaignMessage, {
          recipient_name: audienceType === 'employees' ? 'Sunita Gurung' : 'Aarav Shrestha',
          customer_name: 'Aarav Shrestha',
          employee_name: 'Sunita Gurung',
          company_name: state.company.name,
          branch_name: getBranchName(campaignBranch),
        }),
      });
    }
    return items;
  }, [
    campaignMessage,
    selectedRecipientObjects,
    availableRecipients,
    audienceType,
    audienceCounts.customers,
    audienceCounts.employees,
    state.company.name,
    getBranchName,
    campaignBranch,
  ]);

  const handleConfirmCampaignSend = async () => {
    if (campaignSending) return;
    setCampaignSendError('');
    if (campaignHasSalePlaceholders) {
      setCampaignSendError(campaignSalePlaceholderMessage);
      setConfirmSendOpen(false);
      return;
    }
    if (gatewayLoading) {
      setCampaignSendError('Wait for SMS gateway settings to finish loading before sending.');
      setConfirmSendOpen(false);
      return;
    }
    if (gatewayError || !gateway) {
      setCampaignSendError(`Cannot verify SMS gateway settings: ${gatewayError || 'settings are unavailable.'}`);
      setConfirmSendOpen(false);
      return;
    }
    setCampaignSending(true);
    if (gateway.enabled && gateway.has_token) {
      const payload = {
        audience: 'selected',
        recipients: selectedRecipientObjects.map((r) => r.mobile),
        message: campaignMessage,
        branch: campaignBranch === 'all' ? null : campaignBranch,
        scheduled_at: null,
      };
      const fingerprint = JSON.stringify(payload);
      if (!campaignRequest.current || campaignRequest.current.fingerprint !== fingerprint) {
        campaignRequest.current = { fingerprint, requestId: crypto.randomUUID() };
      }
      try {
        const result = await mutate<{ created: number; campaign_id: number }>('sms/messages', {
          ...payload,
          request_id: campaignRequest.current.requestId,
        });
        campaignRequest.current = null;
        setLastCampaignResult({
          mode: 'live',
          sentCount: result.created,
          failedCount: 0,
          campaignId: result.campaign_id,
          timestamp: new Date().toISOString(),
        });
        window.dispatchEvent(new Event('sms-queue-updated'));
      } catch (error) {
        const detail = error instanceof Error ? error.message : 'Request failed.';
        setCampaignSendError(error instanceof ApiError && error.status >= 400 && error.status < 500
          ? `SMS campaign was rejected before new messages were queued: ${detail}`
          : `Live SMS could not be confirmed: ${detail} Check SMS history before retrying.`);
        setConfirmSendOpen(false);
        setCampaignSending(false);
        return;
      }
    } else {
      const result = sendCampaignSms({
        recipients: selectedRecipientObjects.map((r) => ({
          id: r.id.split(':')[1] ?? r.id,
          name: r.name,
          mobile: r.mobile,
          branchId: r.branchId,
        })),
        messageTemplate: campaignMessage,
        branchId: campaignBranch === 'all' ? state.branches[0]?.id ?? 'br-ktm' : campaignBranch,
      });
      campaignRequest.current = null;
      setLastCampaignResult({
        mode: 'demo',
        ...result,
        timestamp: new Date().toISOString(),
      });
    }
    setConfirmSendOpen(false);
    setSendToAllMode(false);
    setSelectedIds([]);
    setCampaignSending(false);
  };

  // --- SMS History Filters ---
  const [histSearch, setHistSearch] = useState('');
  const [histFrom, setHistFrom] = useState('');
  const [histTo, setHistTo] = useState('');
  const [histType, setHistType] = useState<string>('all');
  const [histBranch, setHistBranch] = useState<string>(effectiveBranchId);
  const [histStatus, setHistStatus] = useState<string>('all');
  const [historyData, setHistoryData] = useState<SmsHistoryResponse | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [historyRetry, setHistoryRetry] = useState(0);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPageSize] = useState(15);
  const [viewingSms, setViewingSms] = useState<SmsHistoryRecord | null>(null);

  useEffect(() => {
    setHistBranch(effectiveBranchId);
  }, [effectiveBranchId]);

  useEffect(() => {
    if (tab !== 'history' || !currentPermissions.viewAllBranches) return;
    const controller = new AbortController();
    setHistoryLoading(true);
    setHistoryError('');
    get<SmsHistoryResponse>('sms/messages', {
      page: historyPage,
      page_size: historyPageSize,
      from: histFrom,
      to: histTo,
      branch: histBranch,
      search: histSearch.trim(),
      trigger: histType === 'all' ? '' : histType,
      status: histStatus === 'all' ? '' : histStatus,
    }, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setHistoryData(data);
        if (data.page !== historyPage) setHistoryPage(data.page);
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setHistoryData(null);
          setHistoryError(error instanceof Error ? error.message : 'Unable to load SMS history.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setHistoryLoading(false);
      });
    return () => controller.abort();
  }, [tab, currentPermissions.viewAllBranches, historyPage, historyPageSize, histFrom, histTo, histBranch, histSearch, histType, histStatus, historyRetry]);

  useEffect(() => {
    if (tab !== 'history' || !currentPermissions.viewAllBranches) return;
    const refresh = () => setHistoryRetry((value) => value + 1);
    const timer = window.setInterval(refresh, 5000);
    window.addEventListener('sms-queue-updated', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('sms-queue-updated', refresh);
    };
  }, [tab, currentPermissions.viewAllBranches]);

  const templatesPagination = usePagination(state.templates, 15);

  const historySummary = useMemo(() => {
    const summary = historyData?.summary ?? {};
    return {
      total: historyData?.count ?? 0,
      accepted: summary.Queued ?? 0,
      failed: summary.Failed ?? 0,
      pending: (summary.Pending ?? 0) + (summary.Sending ?? 0),
      unknown: summary.Unknown ?? 0,
    };
  }, [historyData]);

  const historyTypeLabel = (trigger: string) => {
    if (trigger === 'manual') return 'Campaign';
    return automationRules?.results.find((rule) => rule.trigger === trigger)?.label
      ?? trigger.replaceAll('_', ' ');
  };

  const handleExportHistory = async () => {
    setHistoryError('');
    try {
      await exportRecords('sms/messages', {
        from: histFrom,
        to: histTo,
        branch: histBranch,
        search: histSearch.trim(),
        trigger: histType === 'all' ? '' : histType,
        status: histStatus === 'all' ? '' : histStatus,
      }, 'xlsx');
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : 'Unable to export SMS history.');
    }
  };

  // --- Templates State ---
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<SmsTemplate | null>(null);
  const [previewTemplate, setPreviewTemplate] = useState<SmsTemplate | null>(null);
  const [tplName, setTplName] = useState('');
  const [tplCategory, setTplCategory] = useState<SmsType>('Campaign');
  const [tplContent, setTplContent] = useState('');
  const [tplEnabled, setTplEnabled] = useState(true);
  const [tplError, setTplError] = useState('');

  const openAddTemplate = () => {
    setEditingTemplate(null);
    setTplName('');
    setTplCategory('Campaign');
    setTplContent('');
    setTplEnabled(true);
    setTplError('');
    setTemplateModalOpen(true);
  };

  const openEditTemplate = (tpl: SmsTemplate) => {
    setEditingTemplate(tpl);
    setTplName(tpl.name);
    setTplCategory(tpl.category);
    setTplContent(tpl.content);
    setTplEnabled(tpl.enabled);
    setTplError('');
    setTemplateModalOpen(true);
  };

  const handleSaveTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim() || !tplContent.trim()) {
      setTplError('Template name and message content are required.');
      return;
    }
    if (editingTemplate) {
      updateTemplate(editingTemplate.id, {
        name: tplName.trim(),
        category: tplCategory,
        content: tplContent.trim(),
        enabled: tplEnabled,
      });
    } else {
      addTemplate({
        name: tplName.trim(),
        category: tplCategory,
        content: tplContent.trim(),
        enabled: tplEnabled,
      });
    }
    setTemplateModalOpen(false);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="SMS Management"
        description="Send campaigns to customers, employees, or everyone across branches, manage automated rules, and track delivery."
        actions={
          tab === 'templates' ? (
            <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={openAddTemplate}>
              Add Template
            </Button>
          ) : tab === 'history' ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                icon={<Download className="w-3.5 h-3.5" />}
                onClick={() => void handleExportHistory()}
              >
                Export Excel
              </Button>
              <Button
                variant="secondary"
                size="sm"
                icon={<Printer className="w-3.5 h-3.5" />}
                onClick={() => window.print()}
              >
                Print / PDF
              </Button>
            </>
          ) : undefined
        }
      />

      {/* Gateway Status Notice */}
      <div className="bg-white border border-slate-200 rounded-[6px] px-3.5 py-2 flex items-center justify-between gap-3 text-[12.5px] no-print">
        <div className="flex items-center gap-2 text-slate-700">
          <Info className={`w-4 h-4 shrink-0 ${gateway?.enabled && gateway?.has_token ? 'text-[#16a34a]' : 'text-[#1E3A8A]'}`} />
          {gatewayLoading ? (
            <span>Loading SMS gateway status...</span>
          ) : gatewayError ? (
            <span role="alert">
              <strong className="font-medium text-[#B91C1C]">SMS Gateway Status Unavailable:</strong>{' '}
              {gatewayError}{' '}
              <button type="button" className="underline" onClick={() => setGatewayRetry((value) => value + 1)}>Retry</button>
            </span>
          ) : gateway?.enabled && gateway?.has_token ? (
            <span>
              <strong className="font-medium text-[#15803d]">Live SMS Mode ({gateway.provider_name || 'Sparrow SMS'}):</strong>{' '}
              Gateway enabled. Campaigns are queued for the SMS worker; handset delivery is not confirmed by queue acceptance.
            </span>
          ) : gateway ? (
            <span>
              <strong className="font-medium text-[#0F172A]">SMS Gateway Disabled:</strong>{' '}
              Enable the SMS gateway and save your API token in Settings → SMS Gateway to send live messages.
            </span>
          ) : null}
        </div>
        <span className="text-[12px] text-slate-500 hidden sm:inline whitespace-nowrap">
          Sender ID:{' '}
          <span className="font-mono-num text-[#0F172A]">{gateway?.sender_id || state.smsGateway.senderId}</span>
        </span>
      </div>

      <Tabs
        activeTab={tab}
        onChange={(id) => setTab(id as SmsTab)}
        tabs={[
          { id: 'campaigns', label: 'Campaigns' },
          { id: 'automation', label: 'Automation', count: automationRules?.results.length },
          {
            id: 'history',
            label: 'SMS History',
            count: historySummary.failed > 0 ? historySummary.failed : undefined,
          },
          { id: 'templates', label: 'Templates', count: state.templates.length },
        ]}
      />

      {/* TAB 1: CAMPAIGNS */}
      {tab === 'campaigns' && (
        <div className="space-y-4">
          {campaignSendError && (
            <p role="alert" className="bg-red-50 border border-red-200 rounded-[6px] px-4 py-3 text-[13px] text-red-800">
              {campaignSendError}
            </p>
          )}
          {lastCampaignResult && (
            <div className="bg-white border border-slate-200 rounded-[6px] px-4 py-3 flex items-center justify-between gap-3">
              <div className="text-[13px] text-[#0F172A]">
                {lastCampaignResult.mode === 'demo' ? (
                  <>
                    Campaign completed (Demo):{' '}
                    <strong className="text-[#15803D] tabular-nums">{lastCampaignResult.sentCount} simulated</strong>
                    {lastCampaignResult.failedCount > 0 && <> · <strong className="text-[#B91C1C] tabular-nums">{lastCampaignResult.failedCount} failed</strong></>}.
                  </>
                ) : (
                  <>
                    Live campaign #{lastCampaignResult.campaignId} saved: <strong>{lastCampaignResult.sentCount} messages queued on the server</strong>.
                    {lastCampaignResult.counts && (
                      <span className="block mt-1 text-slate-600">
                        Pending {lastCampaignResult.counts.Pending || 0} · Sending {lastCampaignResult.counts.Sending || 0} · Accepted by provider {lastCampaignResult.counts.Queued || 0} · Failed {lastCampaignResult.counts.Failed || 0} · Unknown {lastCampaignResult.counts.Unknown || 0}
                      </span>
                    )}
                    {lastCampaignResult.workerOnline === false && <span className="block mt-1 text-amber-800">SMS worker offline. Messages will stay pending until the worker starts.</span>}
                    {lastCampaignResult.workerOnline === true && <span className="block mt-1 text-green-800">SMS worker is online. “Accepted by provider” does not confirm handset delivery.</span>}
                    {lastCampaignResult.gatewayError && <span role="alert" className="block mt-1 text-red-800">{lastCampaignResult.gatewayError}</span>}
                    {lastCampaignResult.statusError && <span role="alert" className="block mt-1 text-red-800">Could not refresh live status: {lastCampaignResult.statusError}</span>}
                  </>
                )}
              </div>
              <div className="flex items-center gap-2">
                {lastCampaignResult.mode === 'demo' && (
                  <Button size="sm" variant="secondary" onClick={() => setTab('history')}>View in History</Button>
                )}
                <button
                  type="button"
                  onClick={() => setLastCampaignResult(null)}
                  className="text-[12px] text-slate-500 hover:text-[#0F172A]"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Recipient Picker */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-[6px] flex flex-col overflow-hidden">
              <div className="p-3.5 border-b border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[14px] font-semibold text-[#0F172A]">1. Select Recipients</h2>
                  <span className="text-[12px] font-semibold text-[#1E3A8A] tabular-nums">
                    {selectedRecipientObjects.length} / {fullAudiencePool.length} selected
                  </span>
                </div>

                {/* Audience: All People | Customers | Employees */}
                <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-100 rounded-[6px]">
                  {(
                    [
                      { id: 'all_people', label: 'All People' },
                      { id: 'customers', label: 'Customers' },
                      { id: 'employees', label: 'Employees' },
                    ] as { id: AudienceType; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setAudienceType(opt.id);
                        setSelectedIds([]);
                        setSendToAllMode(false);
                      }}
                      className={`h-7 text-[12px] font-medium rounded-[4px] transition-colors ${
                        audienceType === opt.id
                          ? 'bg-white text-[#0F172A] shadow-xs'
                          : 'text-slate-600 hover:text-[#0F172A]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <SearchInput
                    value={recipientSearch}
                    onChange={setRecipientSearch}
                    placeholder="Filter by name or mobile"
                  />
                  <select
                    aria-label="Filter recipients by branch"
                    value={campaignBranch}
                    disabled={!currentPermissions.viewAllBranches}
                    onChange={(e) => {
                      setCampaignBranch(e.target.value);
                      setSelectedIds([]);
                    }}
                    className="h-8 px-2 text-[12.5px] bg-white border border-slate-300 rounded-[6px] text-[#0F172A] disabled:bg-slate-50"
                  >
                    {currentPermissions.viewAllBranches && (
                      <option value="all">All Branches</option>
                    )}
                    {state.branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Send to All Toggle Box */}
                <label className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[6px] bg-slate-50 border border-slate-200 cursor-pointer">
                  <div className="flex items-center gap-2 min-w-0">
                    <Users className="w-4 h-4 text-[#1E3A8A] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-medium text-[#0F172A]">
                        Send to all ({fullAudiencePool.length})
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {audienceType === 'all_people'
                          ? 'All customers & active employees'
                          : audienceType === 'customers'
                            ? 'All customers'
                            : 'All active employees'}{' '}
                        in {getBranchName(campaignBranch)}
                      </div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={sendToAllMode}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setSendToAllMode(next);
                      if (next) {
                        setSelectedIds(fullAudiencePool.map((r) => r.id));
                      } else {
                        setSelectedIds([]);
                      }
                    }}
                    className="rounded border-slate-300 text-[#1E3A8A] focus:ring-[#1E3A8A]"
                  />
                </label>

                <div className="flex items-center justify-between text-[12px]">
                  <button
                    type="button"
                    onClick={handleSelectAllMatching}
                    className="font-medium text-[#1E3A8A] hover:underline"
                  >
                    {availableRecipients.length > 0 &&
                    (sendToAllMode ||
                      availableRecipients.every((r) => selectedIds.includes(r.id)))
                      ? 'Unselect matching'
                      : `Select all matching (${availableRecipients.length})`}
                  </button>
                  {selectedRecipientObjects.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSendToAllMode(false);
                        setSelectedIds([]);
                      }}
                      className="text-slate-500 hover:text-[#0F172A]"
                    >
                      Clear selection
                    </button>
                  )}
                </div>
              </div>

              <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto flex-1">
              {recipientsLoading ? (
                <EmptyState title="Loading customers and employees..." />
              ) : recipientsError ? (
                <EmptyState
                  title="Unable to load recipients"
                  description={recipientsError}
                  action={<Button size="sm" variant="secondary" onClick={() => setRecipientsRetry((value) => value + 1)}>Retry</Button>}
                />
              ) : recipientPagination.paginatedItems.length === 0 ? (
                  <EmptyState title="No recipients match current filters" />
                ) : (
                  recipientPagination.paginatedItems.map((item) => {
                    const checked = sendToAllMode || selectedIds.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleRecipient(item.id)}
                        className={`w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-slate-50 transition-colors ${
                          checked ? 'bg-[#1E3A8A]/[0.04]' : ''
                        }`}
                      >
                        {checked ? (
                          <CheckSquare className="w-4 h-4 text-[#1E3A8A] shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-300 shrink-0" />
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="text-[13px] font-medium text-[#0F172A] truncate">
                            {item.name}
                          </div>
                          <div className="text-[11.5px] text-slate-500 truncate">{item.meta}</div>
                        </div>
                        <span className="text-[12px] text-slate-600 font-mono-num shrink-0">
                          {item.mobile}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              <PaginationBar
                page={recipientPagination.page}
                totalPages={recipientPagination.totalPages}
                totalItems={recipientPagination.totalItems}
                pageSize={recipientPagination.pageSize}
                offset={recipientPagination.offset}
                onPageChange={recipientPagination.setPage}
              />
            </div>

            {/* Message Composer & Preview */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-[6px] p-4 flex flex-col justify-between gap-4">
              <div className="space-y-3.5">
                <h2 className="text-[14px] font-semibold text-[#0F172A]">2. Compose &amp; Preview</h2>

                <Field label="Load Saved Template">
                  <select
                    value={selectedTemplateId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setSelectedTemplateId(id);
                      const found = state.templates.find((t) => t.id === id);
                      if (found) setCampaignMessage(found.content);
                    }}
                    className={inputBaseClass}
                  >
                    <option value="">Write custom message</option>
                    {state.templates
                      .filter((t) => t.enabled)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.category})
                        </option>
                      ))}
                  </select>
                </Field>

                <Field label="Message Text" required>
                  <textarea
                    aria-label="Message Text"
                    rows={4}
                    value={campaignMessage}
                    onChange={(e) => setCampaignMessage(e.target.value)}
                    className={textareaBaseClass}
                  />
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1">
                      {campaignVariableChips.map((variable) => (
                        <button
                          key={variable}
                          type="button"
                          onClick={() =>
                            setCampaignMessage((prev) => `${prev}${prev ? ' ' : ''}${variable}`)
                          }
                          className={`px-1.5 py-0.5 text-[11px] font-mono-num rounded-[4px] ${
                            variable === '{recipient_name}'
                              ? 'bg-[#1E3A8A]/10 hover:bg-[#1E3A8A]/20 text-[#1E3A8A] font-medium'
                              : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                          }`}
                        >
                          {variable}
                        </button>
                      ))}
                    </div>
                    <span className="text-[11.5px] text-slate-500 tabular-nums">
                      {campaignMessage.length} chars ·{' '}
                      {Math.max(1, Math.ceil(campaignMessage.length / 160))} SMS
                    </span>
                  </div>
                  {(audienceType === 'all_people' ||
                    (audienceCounts.customers > 0 && audienceCounts.employees > 0)) && (
                    <p className="mt-1.5 text-[11.5px] text-slate-600">
                      <span className="font-mono-num font-medium text-[#1E3A8A]">
                        {'{recipient_name}'}
                      </span>{' '}
                      automatically fills each recipient&apos;s own name (Customer or Employee).
                      {(campaignMessage.includes('{customer_name}') ||
                        campaignMessage.includes('{employee_name}')) &&
                        ' Legacy {customer_name}/{employee_name} placeholders also resolve to each person’s own name.'}
                    </p>
                  )}
                  {campaignHasSalePlaceholders && (
                    <p role="alert" className="mt-1.5 text-[11.5px] text-red-700">
                      {campaignSalePlaceholderMessage}
                    </p>
                  )}
                </Field>

                <div className="border border-slate-200 rounded-[6px] bg-slate-50/70 p-3 space-y-2.5">
                  <div className="text-[11.5px] font-medium text-slate-500">
                    Live Preview{campaignPreviews.length > 1 ? ' (Personalized per recipient type)' : ''}
                  </div>
                  <div
                    className={
                      campaignPreviews.length > 1
                        ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5'
                        : 'space-y-1'
                    }
                  >
                    {campaignPreviews.map((prev) => (
                      <div
                        key={prev.label}
                        className="bg-white border border-slate-200 rounded-[5px] p-2.5"
                      >
                        <div className="text-[11px] font-medium text-[#1E3A8A] mb-1">
                          {prev.label}
                        </div>
                        <p className="text-[12.5px] text-[#0F172A] leading-relaxed whitespace-pre-wrap">
                          {prev.text || 'Message preview will appear here.'}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-[12.5px] text-slate-600">
                  Recipients ready:{' '}
                  <strong className="text-[#0F172A] tabular-nums">
                    {selectedRecipientObjects.length}
                  </strong>
                  {!currentPermissions.sendCampaignSms && (
                    <span className="ml-2 text-[#B45309]">
                      (Your role does not have campaign send permission)
                    </span>
                  )}
                </div>
                <Button
                  variant="primary"
                  icon={<Send className="w-3.5 h-3.5" />}
                  disabled={
                    !currentPermissions.sendCampaignSms ||
                    selectedRecipientObjects.length === 0 ||
                    !campaignMessage.trim() ||
                    campaignHasSalePlaceholders
                  }
                  onClick={() => setConfirmSendOpen(true)}
                >
                  Send SMS ({selectedRecipientObjects.length})
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: AUTOMATION */}
      {tab === 'automation' && (
        <div className="space-y-3">
          <p className="text-[12.5px] text-slate-600">
            These saved rules control automatic messages for customer, inquiry, visit, sale, follow-up, work, project, and employee events. Changes take effect for new events after saving. Birthday messages are scheduled by the SMS worker at the configured hour.
          </p>
          {!currentPermissions.viewAllBranches ? (
            <p className="bg-white border border-slate-200 rounded-[6px] p-4 text-sm">Only the organization owner can configure SMS automation.</p>
          ) : automationRulesLoading ? (
            <p role="status">Loading saved SMS automation rules...</p>
          ) : automationRulesError ? (
            <div className="bg-white border border-red-200 rounded-[6px] p-4 space-y-2">
              <p role="alert" className="text-sm text-red-800">{automationRulesError}</p>
              <Button size="sm" variant="secondary" onClick={() => setAutomationRetry((value) => value + 1)}>Retry</Button>
            </div>
          ) : automationRules ? (
            <>
              <p className="text-[11.5px] text-slate-500">
                Available variables: {automationRules.placeholders.map((item) => `{${item}}`).join(', ')} · Timezone: {automationRules.timezone}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {automationRules.results.map((rule) => (
                  <AutomationRuleCard
                    key={rule.trigger}
                    rule={rule}
                    placeholders={automationRules.placeholders}
                    timezone={automationRules.timezone}
                    onSave={saveAutomationRule}
                  />
                ))}
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* TAB 3: SMS HISTORY */}
      {tab === 'history' && (
        !currentPermissions.viewAllBranches ? (
          <p className="bg-white border border-slate-200 rounded-[6px] p-4 text-sm">Only the organization owner can view SMS history.</p>
        ) : <div className="space-y-3 print-container">
          <PrintHeader
            title="SMS History Report"
            subtitle={`${histFrom ? formatDateShort(histFrom) : 'All dates'} to ${histTo ? formatDateShort(histTo) : 'Present'} · ${getBranchName(histBranch)}`}
          />

          {/* Totals strip */}
          <div className="bg-white border border-slate-200 rounded-[6px] px-4 py-2.5 flex flex-wrap items-center gap-x-6 gap-y-1 text-[12.5px]">
            <span className="text-slate-600">
              Total SMS:{' '}
              <strong className="text-[#0F172A] tabular-nums">{historySummary.total}</strong>
            </span>
            <span className="text-slate-600">
              Accepted by provider:{' '}
              <strong className="text-[#15803D] tabular-nums">{historySummary.accepted}</strong>
            </span>
            <span className="text-slate-600">
              Failed:{' '}
              <strong className="text-[#B91C1C] tabular-nums">{historySummary.failed}</strong>
            </span>
            <span className="text-slate-600">
              Pending / sending:{' '}
              <strong className="text-[#B45309] tabular-nums">{historySummary.pending}</strong>
            </span>
            <span className="text-slate-600">
              Unknown:{' '}
              <strong className="text-[#B45309] tabular-nums">{historySummary.unknown}</strong>
            </span>
          </div>

          {/* Filter bar */}
          <div className="bg-white border border-slate-200 rounded-[6px] p-3 flex flex-wrap items-center gap-2 no-print">
            <SearchInput
              value={histSearch}
              onChange={(value) => { setHistSearch(value); setHistoryPage(1); }}
              placeholder="Search recipient, mobile, text"
              className="w-full sm:w-[210px]"
            />
            <DateRangeFilter
              startDate={histFrom}
              endDate={histTo}
              onStartDateChange={(value) => { setHistFrom(value); setHistoryPage(1); }}
              onEndDateChange={(value) => { setHistTo(value); setHistoryPage(1); }}
            />
            <select
              aria-label="Filter by SMS type"
              value={histType}
              onChange={(e) => { setHistType(e.target.value); setHistoryPage(1); }}
              className="h-8 px-2 text-[12.5px] bg-white border border-slate-300 rounded-[6px] text-[#0F172A]"
            >
              <option value="all">All Types</option>
              <option value="manual">Campaign</option>
              {automationRules?.results.map((rule) => (
                <option key={rule.trigger} value={rule.trigger}>{rule.label}</option>
              ))}
            </select>
            {currentPermissions.viewAllBranches && (
              <select
                aria-label="Filter by branch"
                value={histBranch}
                onChange={(e) => { setHistBranch(e.target.value); setHistoryPage(1); }}
                className="h-8 px-2 text-[12.5px] bg-white border border-slate-300 rounded-[6px] text-[#0F172A]"
              >
                <option value="all">All Branches</option>
                {state.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
            <select
              aria-label="Filter by SMS status"
              value={histStatus}
              onChange={(e) => { setHistStatus(e.target.value); setHistoryPage(1); }}
              className="h-8 px-2 text-[12.5px] bg-white border border-slate-300 rounded-[6px] text-[#0F172A]"
            >
              <option value="all">All Statuses</option>
              <option value="Sending">Sending</option>
              <option value="Queued">Queued</option>
              <option value="Failed">Failed</option>
              <option value="Pending">Pending</option>
              <option value="Unknown">Unknown</option>
              <option value="Cancelled">Cancelled</option>
            </select>
            <Button size="sm" variant="secondary" disabled={historyLoading} onClick={() => setHistoryRetry((value) => value + 1)}>
              Refresh history
            </Button>
          </div>
          {historyError && (
            <div className="bg-white border border-red-200 rounded-[6px] p-3 flex items-center justify-between gap-3">
              <p role="alert" className="text-sm text-red-800">{historyError}</p>
              <Button size="sm" variant="secondary" onClick={() => setHistoryRetry((value) => value + 1)}>Retry</Button>
            </div>
          )}

          {/* Table */}
          <div className="bg-white border border-slate-200 rounded-[6px] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[12px] font-medium text-slate-600">
                    <th className="py-2.5 px-3.5">Date and Time</th>
                    <th className="py-2.5 px-3">Recipient</th>
                    <th className="py-2.5 px-3">Mobile Number</th>
                    <th className="py-2.5 px-3">SMS Type</th>
                    <th className="py-2.5 px-3">Branch</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3.5 text-right no-print">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13px]">
                  {historyLoading || (!historyData && !historyError) ? (
                    <tr>
                      <td colSpan={7} className="p-5 text-center text-slate-600" role="status">Loading SMS history...</td>
                    </tr>
                  ) : historyData && historyData.results.length === 0 ? (
                    <tr>
                      <td colSpan={7}>
                        <EmptyState title="No SMS records match your filters" />
                      </td>
                    </tr>
                  ) : historyData ? (
                    historyData.results.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3.5 text-slate-600 tabular-nums whitespace-nowrap">
                          {formatDateTimeShort(log.processed_at || log.created_at)}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-[#0F172A]">
                          {log.recipient_name || log.recipient}
                        </td>
                        <td className="py-2.5 px-3 font-mono-num text-slate-700 whitespace-nowrap">
                          {log.recipient}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">{historyTypeLabel(log.trigger)}</td>
                        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                          {log.branch || '-'}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <StatusBadge status={log.status} />
                        </td>
                        <td className="py-2.5 px-3.5 text-right whitespace-nowrap no-print">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="ghost"
                              icon={<Eye className="w-3.5 h-3.5" />}
                              onClick={() => setViewingSms(log)}
                            >
                              Details
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="p-5 text-center text-slate-600">SMS history could not be loaded.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {historyData && (
              <PaginationBar
                page={historyPage}
                totalPages={historyData.total_pages}
                totalItems={historyData.count}
                pageSize={historyData.page_size}
                offset={(historyPage - 1) * historyData.page_size}
                onPageChange={setHistoryPage}
                showGoToPage
              />
            )}
          </div>
        </div>
      )}

      {/* TAB 4: TEMPLATES */}
      {tab === 'templates' && (
        <div className="bg-white border border-slate-200 rounded-[6px] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[12px] font-medium text-slate-600">
                  <th className="py-2.5 px-3.5">Template Name</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Message Content</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {templatesPagination.paginatedItems.map((tpl) => (
                  <tr key={tpl.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3.5 font-medium text-[#0F172A] whitespace-nowrap">
                      {tpl.name}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{tpl.category}</td>
                    <td className="py-2.5 px-3 text-slate-700 max-w-[380px] truncate">
                      {tpl.content}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <ToggleSwitch
                        checked={tpl.enabled}
                        ariaLabel={`Toggle ${tpl.name}`}
                        onChange={() => toggleTemplateEnabled(tpl.id)}
                      />
                    </td>
                    <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={<Eye className="w-3.5 h-3.5" />}
                          onClick={() => setPreviewTemplate(tpl)}
                        >
                          Preview
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={<Pencil className="w-3.5 h-3.5" />}
                          onClick={() => openEditTemplate(tpl)}
                        >
                          Edit
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={templatesPagination.page}
            totalPages={templatesPagination.totalPages}
            totalItems={templatesPagination.totalItems}
            pageSize={templatesPagination.pageSize}
            offset={templatesPagination.offset}
            onPageChange={templatesPagination.setPage}
          />
        </div>
      )}

      {/* Confirm Campaign Send */}
      <ConfirmDialog
        open={confirmSendOpen}
        title={gateway?.enabled && gateway?.has_token ? 'Confirm Live SMS Campaign' : 'Confirm SMS Campaign (Demo)'}
        message={`Send personalized SMS to ${selectedRecipientObjects.length} recipient${selectedRecipientObjects.length > 1 ? 's' : ''} (${[audienceCounts.customers > 0 ? `${audienceCounts.customers} customer${audienceCounts.customers > 1 ? 's' : ''}` : '', audienceCounts.employees > 0 ? `${audienceCounts.employees} employee${audienceCounts.employees > 1 ? 's' : ''}` : ''].filter(Boolean).join(' & ')}) in ${getBranchName(campaignBranch)}? Each person will receive their own name automatically.`}
        confirmLabel={campaignSending ? 'Sending...' : `Send to ${selectedRecipientObjects.length}`}
        variant="primary"
        onConfirm={handleConfirmCampaignSend}
        onCancel={() => setConfirmSendOpen(false)}
      />

      {/* SMS Detail Modal */}
      <Modal
        open={Boolean(viewingSms)}
        onClose={() => setViewingSms(null)}
        title="SMS Details"
        footer={
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => setViewingSms(null)}>
              Close
            </Button>
          </div>
        }
      >
        {viewingSms && (
          <div className="space-y-3 text-[13px]">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-[11.5px] text-slate-500">Recipient</div>
                <div className="font-medium text-[#0F172A]">{viewingSms.recipient_name || viewingSms.recipient}</div>
              </div>
              <div>
                <div className="text-[11.5px] text-slate-500">Mobile Number</div>
                <div className="font-mono-num text-[#0F172A]">{viewingSms.recipient}</div>
              </div>
              <div>
                <div className="text-[11.5px] text-slate-500">Type</div>
                <div className="text-[#0F172A]">{historyTypeLabel(viewingSms.trigger)}</div>
              </div>
              <div>
                <div className="text-[11.5px] text-slate-500">Branch</div>
                <div className="text-[#0F172A]">{viewingSms.branch || '-'}</div>
              </div>
              <div>
                <div className="text-[11.5px] text-slate-500">Date &amp; Time</div>
                <div className="text-[#0F172A] tabular-nums">
                  {formatDateTimeShort(viewingSms.processed_at || viewingSms.created_at)}
                </div>
              </div>
              <div>
                <div className="text-[11.5px] text-slate-500">Status</div>
                <div className="mt-0.5">
                  <StatusBadge status={viewingSms.status} />
                </div>
              </div>
            </div>

            {viewingSms.detail && (
              <div className="border border-red-200 bg-red-50/70 rounded-[6px] px-3 py-2 text-[12.5px] text-[#B91C1C]">
                {viewingSms.detail}
              </div>
            )}

            <div>
              <div className="text-[11.5px] text-slate-500 mb-1">Rendered Message</div>
              <div className="bg-slate-50 border border-slate-200 rounded-[6px] p-3 text-[#0F172A] leading-relaxed whitespace-pre-wrap">
                {viewingSms.message}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Template Preview Modal */}
      <Modal
        open={Boolean(previewTemplate)}
        onClose={() => setPreviewTemplate(null)}
        title={previewTemplate ? `Preview: ${previewTemplate.name}` : 'Preview'}
        footer={
          <Button size="sm" variant="secondary" onClick={() => setPreviewTemplate(null)}>
            Close
          </Button>
        }
      >
        {previewTemplate && (
          <div className="space-y-3 text-[13px]">
            <div>
              <div className="text-[11.5px] text-slate-500 mb-1">Raw Template</div>
              <div className="bg-slate-50 border border-slate-200 rounded-[6px] p-2.5 font-mono-num text-[12px] text-slate-700">
                {previewTemplate.content}
              </div>
            </div>
            <div>
              <div className="text-[11.5px] text-slate-500 mb-1">Sample Output</div>
              <div className="bg-white border border-slate-200 rounded-[6px] p-3 text-[#0F172A] leading-relaxed">
                {renderSmsTemplate(previewTemplate.content, {
                  company_name: state.company.name,
                  branch_name: state.branches[0]?.name ?? 'Kathmandu Main',
                })}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Add / Edit Template Modal */}
      <Modal
        open={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        title={editingTemplate ? 'Edit SMS Template' : 'Add SMS Template'}
        footer={
          <>
            <Button size="sm" variant="secondary" onClick={() => setTemplateModalOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" onClick={handleSaveTemplate}>
              Save Template
            </Button>
          </>
        }
      >
        <form onSubmit={handleSaveTemplate} className="space-y-3.5">
          {tplError && <p className="text-[12.5px] text-[#B91C1C]">{tplError}</p>}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Template Name" required>
              <input
                type="text"
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                placeholder="e.g., Follow-up Reminder"
                className={inputBaseClass}
              />
            </Field>
            <Field label="Category" required>
              <select
                value={tplCategory}
                onChange={(e) => setTplCategory(e.target.value as SmsType)}
                className={inputBaseClass}
              >
                <option value="Visit Thank-you">Visit Thank-you</option>
                <option value="Inquiry">Inquiry</option>
                <option value="Sales">Sales</option>
                <option value="Birthday">Birthday</option>
                <option value="Campaign">Campaign</option>
              </select>
            </Field>
          </div>

          <Field label="Message Content" required>
            <textarea
              rows={4}
              value={tplContent}
              onChange={(e) => setTplContent(e.target.value)}
              className={textareaBaseClass}
            />
          </Field>

          <div>
            <div className="text-[11.5px] font-medium text-slate-600 mb-1.5">
              Available variables (click to insert)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SMS_VARIABLES.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setTplContent((prev) => `${prev}${prev ? ' ' : ''}${v}`)}
                  className="px-2 py-1 text-[11.5px] font-mono-num bg-slate-100 hover:bg-slate-200 text-[#0F172A] rounded-[4px] border border-slate-200"
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-[6px] p-2.5">
            <div className="text-[11px] font-medium text-slate-500 mb-1">Live Preview</div>
            <p className="text-[12.5px] text-[#0F172A]">
              {tplContent
                ? renderSmsTemplate(tplContent, { company_name: state.company.name })
                : 'Type a message above to see rendered preview.'}
            </p>
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-[12.5px] font-medium text-[#0F172A]">Template Enabled</span>
            <ToggleSwitch
              checked={tplEnabled}
              ariaLabel="Enable template"
              onChange={setTplEnabled}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
};
