import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import {
  AppDataState,
  AutomationKey,
  Branch,
  CompanyProfile,
  Customer,
  CustomerVisit,
  DailyWorkReport,
  Employee,
  FieldWorkReport,
  GeneralSettings,
  HolidayEntry,
  InquiryStatus,
  NavSection,
  RolePermissions,
  SaleRecord,
  SmsAutomationRule,
  SmsGatewayConfig,
  SmsLog,
  SmsStatus,
  SmsTemplate,
  SmsType,
  SystemUser,
  ToastItem,
  UserRole,
} from '../types';
import {useWorkspace} from './WorkspaceContext';
import {useAuth} from './AuthContext';
import type {AuthUser} from '../api/auth';
import {get, mutate, Directory} from '../api/workspace';
import { createSeedData } from '../data/seedData';
import {
  formatDateShort,
  formatNPR,
  generateId,
  getHolidayInfo,
  renderSmsTemplate,
  toDateKey,
  validateNepalMobile,
} from '../utils/formatters';

const STORAGE_KEY = 'sms_workspace_v1';
const storageKey = (user: AuthUser) => `${STORAGE_KEY}:${user.organization?.id ?? 'none'}:${user.branch?.id ?? 'none'}:${user.id}`;

interface NavigationIntent {
  section: NavSection;
  subTab?: string;
  selectedCustomerId?: string;
}

interface BranchAdminCreationInput {
  name: string;
  email: string;
  mobile: string;
}

interface EmployeeLoginInput {
  mode: 'none' | 'existing' | 'create';
  existingUserId?: string;
  email?: string;
  role?: UserRole;
}

interface AppContextValue {
  state: AppDataState;
  activeNav: NavSection;
  activeSubTab: string | undefined;
  selectedCustomerId: string | null;
  selectedBranchFilter: string; // 'all' or branchId
  setSelectedBranchFilter: (branchId: string) => void;
  navigate: (section: NavSection, subTab?: string, customerId?: string | null) => void;
  setSelectedCustomerId: (id: string | null) => void;
  currentUser: SystemUser;
  currentPermissions: RolePermissions;
  effectiveBranchId: string; // 'all' if Organization Admin & selected, else assigned branch
  getBranchName: (branchId: string) => string;
  getHolidayStatus: (dateKey?: string) => { isHoliday: boolean; reason?: string };
  toasts: ToastItem[];
  pushToast: (title: string, variant?: ToastItem['variant'], detail?: string) => void;
  dismissToast: (id: string) => void;
  switchActiveUser: (userId: string) => void;

  // Customers, Visits & Inquiries
  addCustomer: (data: Omit<Customer, 'id' | 'createdAt'>) => Promise<Customer>;
  updateCustomer: (id: string, data: Partial<Omit<Customer, 'id' | 'createdAt'>>) => void;
  deleteCustomer: (id: string) => void;
  addVisit: (
    data: Omit<CustomerVisit, 'id' | 'smsLogId' | 'smsStatus'>,
    simulateSmsFailure?: boolean
  ) => { visit: CustomerVisit; smsLog?: SmsLog };
  updateInquiryStatus: (visitId: string, status: InquiryStatus) => void;
  deleteVisit: (id: string) => void;

  // Sales
  addSale: (data: Omit<SaleRecord, 'id' | 'smsLogId' | 'smsStatus'>) => {
    sale: SaleRecord;
    smsLog?: SmsLog;
  };
  updateSale: (id: string, data: Partial<SaleRecord>) => void;
  deleteSale: (id: string) => void;

  // Employees & Reports
  addEmployee: (data: Omit<Employee, 'id'>, loginInput?: EmployeeLoginInput) => Employee;
  updateEmployee: (
    id: string,
    data: Partial<Employee>,
    loginInput?: EmployeeLoginInput
  ) => void;
  toggleEmployeeStatus: (id: string) => void;
  sendBirthdaySms: (employeeId: string) => { sent: boolean; reason?: string; smsLog?: SmsLog };
  sendAllPendingBirthdaySms: () => { sentCount: number; skippedCount: number };
  addDailyReport: (data: Omit<DailyWorkReport, 'id' | 'submittedAt'>) => DailyWorkReport;
  updateDailyReport: (id: string, data: Partial<DailyWorkReport>) => void;
  addFieldReport: (data: Omit<FieldWorkReport, 'id' | 'submittedAt'>) => FieldWorkReport;
  deleteFieldReport: (id: string) => void;

  // Branches & Branch Admin
  addBranch: (
    data: Omit<Branch, 'id'>,
    branchAdminInput?: BranchAdminCreationInput
  ) => Branch;
  updateBranch: (id: string, data: Partial<Branch>) => void;
  createBranchAdminForBranch: (branchId: string, admin: BranchAdminCreationInput) => SystemUser;
  toggleBranchStatus: (id: string) => void;

  // SMS Management
  sendCampaignSms: (params: {
    recipients: { id: string; name: string; mobile: string; branchId: string }[];
    messageTemplate: string;
    branchId: string;
  }) => { sentCount: number; failedCount: number };
  updateAutomationRule: (key: AutomationKey, patch: Partial<SmsAutomationRule>) => void;
  addTemplate: (data: Omit<SmsTemplate, 'id'>) => SmsTemplate;
  updateTemplate: (id: string, data: Partial<SmsTemplate>) => void;
  toggleTemplateEnabled: (id: string) => void;
  retryFailedSms: (smsId: string) => void;
  sendTestSms: (mobile: string, message: string) => SmsLog;

  // Settings & Holidays
  updateCompany: (data: CompanyProfile) => void;
  updateSmsGateway: (data: Partial<SmsGatewayConfig>) => void;
  addUser: (data: Omit<SystemUser, 'id'>) => SystemUser;
  updateUser: (id: string, data: Partial<SystemUser>) => void;
  toggleUserStatus: (id: string) => void;
  updateRolePermission: (role: UserRole, perm: keyof RolePermissions, value: boolean) => void;
  updateGeneralSettings: (data: Partial<GeneralSettings>) => void;
  addCustomHoliday: (date: string, name: string) => void;
  removeCustomHoliday: (id: string) => void;
  resetDemoData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function loadInitialState(user: AuthUser): AppDataState {
  const seed = createSeedData();
  const identity: SystemUser = {
    id: String(user.id), name: `${user.first_name} ${user.last_name}`.trim() || user.username,
    email: user.email, role: (user.role?.name || user.user_type) as UserRole,
    branchId: user.branch ? String(user.branch.id) : 'all', status: 'Active',
  };
  const applyIdentity = (data: AppDataState): AppDataState => ({...data,
    users: [identity], activeUserId: identity.id,
    company: {name: user.organization?.name || 'SMS Workspace', address: user.organization?.address || '', contactNumber: user.organization?.phone || ''},
    branches: user.branch ? [{id: String(user.branch.id), name: user.branch.name,
      address: '', contactNumber: '', managerName: '', status: 'Active'}] : [],
  });
  try {
    const raw = localStorage.getItem(storageKey(user));
    if (raw) {
      const parsed = JSON.parse(raw) as AppDataState;
      if (
        parsed &&
        Array.isArray(parsed.branches) &&
        Array.isArray(parsed.customers) &&
        parsed.rolePermissions?.['Organization Admin'] &&
        parsed.generalSettings &&
        Array.isArray(parsed.generalSettings.customHolidays)
      ) {
        return applyIdentity(parsed);
      }
    }
  } catch {
    // Ignore storage read errors and fall back to seed data
  }
  return applyIdentity({...seed, customers: [], visits: [], sales: [], employees: [], dailyReports: [], fieldReports: [], smsLogs: []});
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {user} = useAuth();
  const workspace = useWorkspace();
  const [state, setState] = useState<AppDataState>(() => loadInitialState(user!));
  const [navIntent, setNavIntent] = useState<NavigationIntent>({ section: 'dashboard' });
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>('all');
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    if (!workspace.data?.branches) return;
    const branches: Branch[] = workspace.data.branches.map(branch => ({
      id: String(branch.id), name: branch.name, address: '', contactNumber: '', managerName: '',
      status: branch.status === 'Inactive' ? 'Inactive' : 'Active',
    }));
    setState(previous => ({...previous, branches}));
  }, [workspace.data]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey(user!), JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state, user]);

  // The server session, not editable browser records, supplies the identity.
  const currentUser = useMemo<SystemUser>(() => ({
    id: String(user!.id), name: `${user!.first_name} ${user!.last_name}`.trim() || user!.username,
    email: user!.email, role: (user!.role?.name || user!.user_type) as UserRole,
    branchId: user!.branch ? String(user!.branch.id) : 'all', status: 'Active',
  }), [user]);
  // Temporary product policy: every authenticated role can open every page.
  // Branch scope still follows the server-assigned branch.
  const currentPermissions = useMemo<RolePermissions>(() => ({
    viewAllBranches: workspace.data?.permissions?.view_all_branches === true, manageBranches: workspace.data?.permissions?.manage_branches === true, manageUsersAndSettings: workspace.data?.permissions?.manage_employees === true,
    sendCampaignSms: true, configureSmsAutomation: true, deleteRecords: true,
    viewAllEmployeeReports: true, exportReports: true,
  }), [workspace.data]);

  // Only Organization Admin (viewAllBranches) can view all branches; others strictly isolated to assigned branch
  const effectiveBranchId = useMemo(() => {
    if (!currentPermissions.viewAllBranches || currentUser.branchId !== 'all') {
      return currentUser.branchId === 'all'
        ? state.branches[0]?.id ?? 'br-ktm'
        : currentUser.branchId;
    }
    return selectedBranchFilter;
  }, [currentPermissions.viewAllBranches, currentUser.branchId, selectedBranchFilter, state.branches]);

  useEffect(() => {
    if (!currentPermissions.viewAllBranches || currentUser.branchId !== 'all') {
      const lockedBranch =
        currentUser.branchId === 'all' ? state.branches[0]?.id ?? 'br-ktm' : currentUser.branchId;
      if (selectedBranchFilter !== lockedBranch) {
        setSelectedBranchFilter(lockedBranch);
      }
    } else if (selectedBranchFilter !== 'all') {
      const exists = state.branches.some((b) => b.id === selectedBranchFilter);
      if (!exists) setSelectedBranchFilter('all');
    }
  }, [currentPermissions.viewAllBranches, currentUser.branchId, state.branches, selectedBranchFilter]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (title: string, variant: ToastItem['variant'] = 'success', detail?: string) => {
      const id = generateId('toast');
      setToasts((prev) => [...prev.slice(-3), { id, title, detail, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  useEffect(() => {
    if (!['customers', 'sms', 'sales'].includes(navIntent.section)) return;
    const controller = new AbortController();
    type Contact = {id: number; name: string; mobile: string; address: string; notes: string; branch: {id: number}; created_at: string};
    const refresh = async () => {
      // Do not retain browser-only contacts if the server directory is unavailable.
      setState(previous => ({...previous, customers: []}));
      try {
        const contacts: Customer[] = [];
        let page = 1;
        let pages = 1;
        do {
          const result = await get<Directory<Contact>>('customers', {status: 'Active', page, page_size: 100}, controller.signal);
          contacts.push(...result.results.map(customer => ({id: String(customer.id), name: customer.name, mobile: customer.mobile,
            address: customer.address, remarks: customer.notes, branchId: String(customer.branch.id), createdAt: customer.created_at})));
          pages = result.total_pages; page += 1;
        } while (page <= pages && !controller.signal.aborted);
        if (!controller.signal.aborted) setState(previous => ({...previous, customers: contacts}));
      } catch (error) {
        if (!controller.signal.aborted) pushToast('Unable to load customer contacts', 'error', error instanceof Error ? error.message : 'Please retry.');
      }
    };
    void refresh();
    window.addEventListener('customers-updated', refresh);
    return () => {controller.abort(); window.removeEventListener('customers-updated', refresh);};
  }, [navIntent.section, pushToast]);

  const navigate = useCallback(
    (section: NavSection, subTab?: string, customerId: string | null = null) => {
      setNavIntent({ section, subTab });
      setSelectedCustomerId(customerId);
    },
    []
  );

  const getBranchName = useCallback(
    (branchId: string) => {
      if (branchId === 'all') return 'All Branches';
      return state.branches.find((b) => b.id === branchId)?.name
        ?? workspace.data?.customer_branches?.find(branch => String(branch.id) === branchId)?.name
        ?? 'Unknown Branch';
    },
    [state.branches, workspace.data?.customer_branches]
  );

  const getHolidayStatus = useCallback(
    (dateKey: string = toDateKey()) => getHolidayInfo(dateKey, state.generalSettings),
    [state.generalSettings]
  );

  const buildSimulatedSmsLog = useCallback(
    (params: {
      recipientName: string;
      recipientId?: string;
      mobile: string;
      type: SmsType;
      branchId: string;
      message: string;
      referenceKey?: string;
      forceFail?: boolean;
    }): SmsLog => {
      const check = validateNepalMobile(params.mobile, { required: true });
      const invalidMobile = !check.valid;
      const randomFail =
        !params.forceFail &&
        state.smsGateway.simulateFailureRate > 0 &&
        Math.random() * 100 < state.smsGateway.simulateFailureRate;
      const shouldFail = Boolean(params.forceFail || invalidMobile || randomFail);

      const status: SmsStatus = shouldFail
        ? 'Failed (Demo)'
        : state.smsGateway.deliveryReportSupported
          ? 'Delivered (Demo)'
          : 'Sent (Demo)';

      return {
        id: generateId('sms'),
        sentAt: new Date().toISOString(),
        recipientName: params.recipientName,
        recipientId: params.recipientId,
        mobile: check.normalized || params.mobile,
        type: params.type,
        branchId: params.branchId,
        message: params.message,
        status,
        errorReason: shouldFail
          ? invalidMobile
            ? 'Invalid 10-digit Nepal mobile number'
            : 'Simulated gateway delivery timeout'
          : undefined,
        referenceKey: params.referenceKey,
      };
    },
    [state.smsGateway.deliveryReportSupported, state.smsGateway.simulateFailureRate]
  );

  // Automatic Employee Birthday SMS Scheduler
  useEffect(() => {
    const runAutoBirthdayCheck = () => {
      const rule = state.automations.find((a) => a.key === 'employee_birthday');
      if (!rule?.enabled) return;

      const now = new Date();
      const todayKey = toDateKey(now);
      const todayMonthDay = todayKey.slice(5);
      const nowMinutes = now.getHours() * 60 + now.getMinutes();
      const [schedH, schedM] = (state.generalSettings.autoBirthdaySmsTime || '09:00')
        .split(':')
        .map((n) => Number(n) || 0);
      const scheduledMinutes = schedH * 60 + schedM;

      if (nowMinutes < scheduledMinutes) return;

      const tpl = state.templates.find((t) => t.id === rule.templateId);
      const content =
        tpl?.content ??
        'Happy Birthday {employee_name}! Wishing you a wonderful year ahead from {company_name}.';

      const dueEmployees = state.employees.filter((emp) => {
        if (emp.status !== 'Active') return false;
        if (!emp.dateOfBirth || emp.dateOfBirth.slice(5) !== todayMonthDay) return false;
        const refKey = `birthday:${emp.id}:${todayKey}`;
        const alreadySent = state.smsLogs.some(
          (l) => l.referenceKey === refKey && l.status !== 'Failed (Demo)'
        );
        return !alreadySent;
      });

      if (dueEmployees.length === 0) return;

      const newLogs = dueEmployees.map((emp) => {
        const refKey = `birthday:${emp.id}:${todayKey}`;
        const msg = renderSmsTemplate(content, {
          employee_name: emp.fullName,
          company_name: state.company.name,
          branch_name: getBranchName(emp.branchId),
          date: formatDateShort(todayKey),
        });
        return buildSimulatedSmsLog({
          recipientName: emp.fullName,
          recipientId: emp.id,
          mobile: emp.mobile,
          type: 'Birthday',
          branchId: emp.branchId,
          message: msg,
          referenceKey: refKey,
        });
      });

      setState((prev) => ({
        ...prev,
        smsLogs: [...newLogs, ...prev.smsLogs],
        generalSettings: {
          ...prev.generalSettings,
          lastAutoBirthdayRunDate: todayKey,
        },
      }));

      pushToast(
        `Auto-sent ${newLogs.length} birthday wish${newLogs.length > 1 ? 'es' : ''} (Demo)`,
        'success',
        dueEmployees.map((e) => e.fullName).join(', ')
      );
    };

    runAutoBirthdayCheck();
    const timer = window.setInterval(runAutoBirthdayCheck, 60000);
    return () => window.clearInterval(timer);
  }, [
    state.automations,
    state.employees,
    state.smsLogs,
    state.templates,
    state.company.name,
    state.generalSettings.autoBirthdaySmsTime,
    getBranchName,
    buildSimulatedSmsLog,
    pushToast,
  ]);

  const switchActiveUser = useCallback((_userId: string) => {
    pushToast('Sign out to use a different account.', 'info');
  }, [pushToast]);

  // Customers
  const addCustomer = useCallback(
    async (data: Omit<Customer, 'id' | 'createdAt'>): Promise<Customer> => {
      const saved = await mutate<{id: number; created_at: string; mobile: string}>('customers', {
        name: data.name, mobile: data.mobile, address: data.address, branch: data.branchId, notes: data.remarks || '',
      });
      const customer: Customer = {
        ...data,
        mobile: saved.mobile,
        id: String(saved.id),
        createdAt: saved.created_at,
      };
      setState((prev) => ({ ...prev, customers: [customer, ...prev.customers] }));
      pushToast('Customer added', 'success', customer.name);
      return customer;
    },
    [pushToast]
  );

  const updateCustomer = useCallback(
    (id: string, data: Partial<Omit<Customer, 'id' | 'createdAt'>>) => {
      setState((prev) => ({
        ...prev,
        customers: prev.customers.map((c) => (c.id === id ? { ...c, ...data } : c)),
      }));
      pushToast('Customer updated', 'success');
    },
    [pushToast]
  );

  const deleteCustomer = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        customers: prev.customers.filter((c) => c.id !== id),
      }));
      if (selectedCustomerId === id) {
        setSelectedCustomerId(null);
      }
      pushToast('Customer deleted', 'info');
    },
    [selectedCustomerId, pushToast]
  );

  // Visits & Inquiries + Automated SMS
  const addVisit = useCallback(
    (
      data: Omit<CustomerVisit, 'id' | 'smsLogId' | 'smsStatus'>,
      simulateSmsFailure = false
    ) => {
      const isInquiry = data.entryType === 'Inquiry';
      const ruleKey: AutomationKey = isInquiry ? 'inquiry_ack' : 'visit_thankyou';
      const rule = state.automations.find((a) => a.key === ruleKey);
      const tpl = rule ? state.templates.find((t) => t.id === rule.templateId) : undefined;
      let smsLog: SmsLog | undefined;

      if (rule?.enabled && tpl && tpl.enabled) {
        const msg = renderSmsTemplate(tpl.content, {
          customer_name: data.customerName,
          company_name: state.company.name,
          branch_name: getBranchName(data.branchId),
          date: formatDateShort(data.visitDateTime),
        });
        smsLog = buildSimulatedSmsLog({
          recipientName: data.customerName,
          recipientId: data.customerId,
          mobile: data.customerMobile,
          type: isInquiry ? 'Inquiry' : 'Visit Thank-you',
          branchId: data.branchId,
          message: msg,
          forceFail: simulateSmsFailure,
        });
      }

      const visit: CustomerVisit = {
        ...data,
        id: generateId(isInquiry ? 'inq' : 'vis'),
        inquiryStatus: isInquiry ? data.inquiryStatus ?? 'Open' : undefined,
        smsLogId: smsLog?.id,
        smsStatus: smsLog ? smsLog.status : 'Skipped',
      };

      setState((prev) => ({
        ...prev,
        visits: [visit, ...prev.visits],
        smsLogs: smsLog ? [smsLog, ...prev.smsLogs] : prev.smsLogs,
      }));

      if (isInquiry) {
        if (smsLog?.status === 'Failed (Demo)') {
          pushToast(
            'Inquiry recorded & alert created (SMS failed - Demo)',
            'warning',
            `${data.customerName} · Open inquiry alert active`
          );
        } else if (smsLog) {
          pushToast(
            'Inquiry recorded, alert active & SMS sent (Demo)',
            'success',
            `${data.customerName} (${data.customerMobile})`
          );
        } else {
          pushToast(
            'Inquiry recorded & alert created',
            'success',
            `${data.customerName} · Follow-up alert active`
          );
        }
      } else if (smsLog?.status === 'Failed (Demo)') {
        pushToast(
          'Visit saved, but thank-you SMS failed (Demo)',
          'warning',
          'Visit record is safely stored. Retry SMS from SMS History.'
        );
      } else if (smsLog) {
        pushToast(
          'Visit recorded & thank-you SMS sent (Demo)',
          'success',
          `${data.customerName} (${data.customerMobile})`
        );
      } else {
        pushToast('Visit recorded', 'success', 'Visit thank-you SMS automation is disabled.');
      }

      return { visit, smsLog };
    },
    [
      state.automations,
      state.templates,
      state.company.name,
      getBranchName,
      buildSimulatedSmsLog,
      pushToast,
    ]
  );

  const updateInquiryStatus = useCallback(
    (visitId: string, status: InquiryStatus) => {
      setState((prev) => ({
        ...prev,
        visits: prev.visits.map((v) =>
          v.id === visitId ? { ...v, inquiryStatus: status } : v
        ),
      }));
      pushToast(`Inquiry marked as ${status}`, 'success');
    },
    [pushToast]
  );

  const deleteVisit = useCallback(
    (id: string) => {
      setState((prev) => ({ ...prev, visits: prev.visits.filter((v) => v.id !== id) }));
      pushToast('Record removed', 'info');
    },
    [pushToast]
  );

  // Sales + Sales SMS automation
  const addSale = useCallback(
    (data: Omit<SaleRecord, 'id' | 'smsLogId' | 'smsStatus'>) => {
      const rule = state.automations.find((a) => a.key === 'sales_sms');
      const tpl = rule ? state.templates.find((t) => t.id === rule.templateId) : undefined;
      let smsLog: SmsLog | undefined;

      if (rule?.enabled && tpl && tpl.enabled && data.mobile.trim()) {
        const msg = renderSmsTemplate(tpl.content, {
          customer_name: data.customerName,
          company_name: state.company.name,
          branch_name: getBranchName(data.branchId),
          date: formatDateShort(data.date),
          amount: formatNPR(data.amount),
          reference_number: data.referenceNumber,
        });
        smsLog = buildSimulatedSmsLog({
          recipientName: data.customerName,
          recipientId: data.customerId,
          mobile: data.mobile,
          type: 'Sales',
          branchId: data.branchId,
          message: msg,
        });
      }

      const sale: SaleRecord = {
        ...data,
        id: generateId('sal'),
        smsLogId: smsLog?.id,
        smsStatus: smsLog ? smsLog.status : 'Skipped',
      };

      setState((prev) => ({
        ...prev,
        sales: [sale, ...prev.sales],
        smsLogs: smsLog ? [smsLog, ...prev.smsLogs] : prev.smsLogs,
      }));

      if (smsLog?.status === 'Failed (Demo)') {
        pushToast('Sale saved, but Sales SMS failed (Demo)', 'warning', data.referenceNumber);
      } else if (smsLog) {
        pushToast(
          'Sale recorded & Sales SMS sent (Demo)',
          'success',
          `${data.referenceNumber} · ${formatNPR(data.amount)}`
        );
      } else {
        pushToast(
          'Sale recorded',
          'success',
          `${data.referenceNumber} · ${formatNPR(data.amount)}`
        );
      }

      return { sale, smsLog };
    },
    [
      state.automations,
      state.templates,
      state.company.name,
      getBranchName,
      buildSimulatedSmsLog,
      pushToast,
    ]
  );

  const updateSale = useCallback(
    (id: string, data: Partial<SaleRecord>) => {
      setState((prev) => ({
        ...prev,
        sales: prev.sales.map((s) => (s.id === id ? { ...s, ...data } : s)),
      }));
      pushToast('Sale updated', 'success');
    },
    [pushToast]
  );

  const deleteSale = useCallback(
    (id: string) => {
      setState((prev) => ({ ...prev, sales: prev.sales.filter((s) => s.id !== id) }));
      pushToast('Sale record deleted', 'info');
    },
    [pushToast]
  );

  // Employees & User Linking
  const addEmployee = useCallback(
    (data: Omit<Employee, 'id'>, loginInput?: EmployeeLoginInput): Employee => {
      const empId = generateId('emp');
      let linkedUserId = data.linkedUserId;
      let createdUser: SystemUser | null = null;

      if (loginInput?.mode === 'existing' && loginInput.existingUserId) {
        linkedUserId = loginInput.existingUserId;
      } else if (loginInput?.mode === 'create' && loginInput.email?.trim()) {
        const newUserId = generateId('usr');
        const role = loginInput.role ?? 'Employee';
        createdUser = {
          id: newUserId,
          name: data.fullName,
          email: loginInput.email.trim(),
          mobile: data.mobile,
          role,
          branchId: role === 'Organization Admin' ? 'all' : data.branchId,
          status: 'Active',
          employeeId: empId,
        };
        linkedUserId = newUserId;
      }

      const emp: Employee = {
        ...data,
        id: empId,
        linkedUserId,
      };

      setState((prev) => {
        let nextUsers = prev.users;
        if (createdUser) {
          nextUsers = [...nextUsers, createdUser];
        } else if (linkedUserId) {
          nextUsers = nextUsers.map((u) =>
            u.id === linkedUserId ? { ...u, employeeId: empId } : u
          );
        }
        return {
          ...prev,
          employees: [emp, ...prev.employees],
          users: nextUsers,
        };
      });

      pushToast(
        'Employee added',
        'success',
        createdUser
          ? `${emp.fullName} · Login account created (${createdUser.email})`
          : linkedUserId
            ? `${emp.fullName} · Linked to existing user`
            : emp.fullName
      );
      return emp;
    },
    [pushToast]
  );

  const updateEmployee = useCallback(
    (id: string, data: Partial<Employee>, loginInput?: EmployeeLoginInput) => {
      setState((prev) => {
        const currentEmp = prev.employees.find((e) => e.id === id);
        if (!currentEmp) return prev;

        let nextLinkedUserId =
          data.linkedUserId !== undefined ? data.linkedUserId : currentEmp.linkedUserId;
        let nextUsers = prev.users.map((u) =>
          u.employeeId === id ? { ...u, employeeId: undefined } : u
        );

        if (loginInput) {
          if (loginInput.mode === 'none') {
            nextLinkedUserId = undefined;
          } else if (loginInput.mode === 'existing' && loginInput.existingUserId) {
            nextLinkedUserId = loginInput.existingUserId;
            nextUsers = nextUsers.map((u) =>
              u.id === loginInput.existingUserId ? { ...u, employeeId: id } : u
            );
          } else if (loginInput.mode === 'create' && loginInput.email?.trim()) {
            const newUserId = generateId('usr');
            const role = loginInput.role ?? 'Employee';
            const branchForUser = data.branchId ?? currentEmp.branchId;
            const createdUser: SystemUser = {
              id: newUserId,
              name: data.fullName ?? currentEmp.fullName,
              email: loginInput.email.trim(),
              mobile: data.mobile ?? currentEmp.mobile,
              role,
              branchId: role === 'Organization Admin' ? 'all' : branchForUser,
              status: 'Active',
              employeeId: id,
            };
            nextUsers = [...nextUsers, createdUser];
            nextLinkedUserId = newUserId;
          }
        } else if (nextLinkedUserId) {
          nextUsers = nextUsers.map((u) =>
            u.id === nextLinkedUserId ? { ...u, employeeId: id } : u
          );
        }

        return {
          ...prev,
          employees: prev.employees.map((e) =>
            e.id === id ? { ...e, ...data, linkedUserId: nextLinkedUserId } : e
          ),
          users: nextUsers,
        };
      });
      pushToast('Employee updated', 'success');
    },
    [pushToast]
  );

  const toggleEmployeeStatus = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        employees: prev.employees.map((e) =>
          e.id === id ? { ...e, status: e.status === 'Active' ? 'Inactive' : 'Active' } : e
        ),
      }));
      pushToast('Employee status updated', 'info');
    },
    [pushToast]
  );

  const sendBirthdaySms = useCallback(
    (employeeId: string) => {
      const emp = state.employees.find((e) => e.id === employeeId);
      if (!emp) return { sent: false, reason: 'Employee not found' };
      const todayKey = toDateKey();
      const refKey = `birthday:${employeeId}:${todayKey}`;
      const alreadySent = state.smsLogs.some(
        (log) => log.referenceKey === refKey && log.status !== 'Failed (Demo)'
      );
      if (alreadySent) {
        pushToast(
          'Birthday SMS already sent today',
          'info',
          `Duplicate prevented for ${emp.fullName}`
        );
        return { sent: false, reason: 'Duplicate prevented for today' };
      }

      const rule = state.automations.find((a) => a.key === 'employee_birthday');
      const tpl = rule ? state.templates.find((t) => t.id === rule.templateId) : undefined;
      const content =
        tpl?.content ??
        'Happy Birthday {employee_name}! Wishing you a wonderful year ahead from {company_name}.';
      const msg = renderSmsTemplate(content, {
        employee_name: emp.fullName,
        company_name: state.company.name,
        branch_name: getBranchName(emp.branchId),
        date: formatDateShort(todayKey),
      });

      const smsLog = buildSimulatedSmsLog({
        recipientName: emp.fullName,
        recipientId: emp.id,
        mobile: emp.mobile,
        type: 'Birthday',
        branchId: emp.branchId,
        message: msg,
        referenceKey: refKey,
      });

      setState((prev) => ({ ...prev, smsLogs: [smsLog, ...prev.smsLogs] }));
      pushToast(`Birthday SMS sent to ${emp.fullName} (Demo)`, 'success', emp.mobile);
      return { sent: true, smsLog };
    },
    [
      state.employees,
      state.smsLogs,
      state.automations,
      state.templates,
      state.company.name,
      getBranchName,
      buildSimulatedSmsLog,
      pushToast,
    ]
  );

  const sendAllPendingBirthdaySms = useCallback(() => {
    const today = new Date();
    const todayKey = toDateKey(today);
    const todayMonthDay = todayKey.slice(5);
    const rule = state.automations.find((a) => a.key === 'employee_birthday');
    if (!rule?.enabled) {
      pushToast(
        'Employee Birthday SMS automation is disabled',
        'warning',
        'Enable it in SMS Management > Automation.'
      );
      return { sentCount: 0, skippedCount: 0 };
    }
    const tpl = state.templates.find((t) => t.id === rule.templateId);
    const content =
      tpl?.content ??
      'Happy Birthday {employee_name}! Wishing you a wonderful year ahead from {company_name}.';

    const newLogs: SmsLog[] = [];
    let skippedCount = 0;

    for (const emp of state.employees) {
      if (emp.status !== 'Active') continue;
      if (effectiveBranchId !== 'all' && emp.branchId !== effectiveBranchId) continue;
      if (emp.dateOfBirth.slice(5) !== todayMonthDay) continue;
      const refKey = `birthday:${emp.id}:${todayKey}`;
      const exists = state.smsLogs.some(
        (l) => l.referenceKey === refKey && l.status !== 'Failed (Demo)'
      );
      if (exists) {
        skippedCount += 1;
        continue;
      }
      const msg = renderSmsTemplate(content, {
        employee_name: emp.fullName,
        company_name: state.company.name,
        branch_name: getBranchName(emp.branchId),
        date: formatDateShort(todayKey),
      });
      newLogs.push(
        buildSimulatedSmsLog({
          recipientName: emp.fullName,
          recipientId: emp.id,
          mobile: emp.mobile,
          type: 'Birthday',
          branchId: emp.branchId,
          message: msg,
          referenceKey: refKey,
        })
      );
    }

    if (newLogs.length > 0) {
      setState((prev) => ({ ...prev, smsLogs: [...newLogs, ...prev.smsLogs] }));
      pushToast(
        `Sent ${newLogs.length} birthday wish${newLogs.length > 1 ? 'es' : ''} (Demo)`,
        'success',
        skippedCount > 0 ? `${skippedCount} already wished today (duplicate prevented)` : undefined
      );
    } else {
      pushToast('All birthday wishes for today are already sent', 'info');
    }

    return { sentCount: newLogs.length, skippedCount };
  }, [
    state.employees,
    state.automations,
    state.templates,
    state.smsLogs,
    state.company.name,
    effectiveBranchId,
    getBranchName,
    buildSimulatedSmsLog,
    pushToast,
  ]);

  // Daily & Field Reports
  const addDailyReport = useCallback(
    (data: Omit<DailyWorkReport, 'id' | 'submittedAt'>): DailyWorkReport => {
      const report: DailyWorkReport = {
        ...data,
        id: generateId('dr'),
        submittedAt: new Date().toISOString(),
      };
      setState((prev) => ({ ...prev, dailyReports: [report, ...prev.dailyReports] }));
      pushToast(
        'Daily work report submitted',
        'success',
        `${data.employeeName} · ${formatDateShort(data.date)}`
      );
      return report;
    },
    [pushToast]
  );

  const updateDailyReport = useCallback(
    (id: string, data: Partial<DailyWorkReport>) => {
      setState((prev) => ({
        ...prev,
        dailyReports: prev.dailyReports.map((r) => (r.id === id ? { ...r, ...data } : r)),
      }));
      pushToast('Daily work report updated', 'success');
    },
    [pushToast]
  );

  const addFieldReport = useCallback(
    (data: Omit<FieldWorkReport, 'id' | 'submittedAt'>): FieldWorkReport => {
      const report: FieldWorkReport = {
        ...data,
        id: generateId('fr'),
        submittedAt: new Date().toISOString(),
      };
      setState((prev) => ({ ...prev, fieldReports: [report, ...prev.fieldReports] }));
      pushToast('Field work report submitted', 'success', data.customerOrOrg);
      return report;
    },
    [pushToast]
  );

  const deleteFieldReport = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        fieldReports: prev.fieldReports.filter((r) => r.id !== id),
      }));
      pushToast('Field report removed', 'info');
    },
    [pushToast]
  );

  // Branches + Inline Branch Admin provisioning
  const addBranch = useCallback(
    (
      data: Omit<Branch, 'id'>,
      branchAdminInput?: BranchAdminCreationInput
    ): Branch => {
      const branchId = generateId('br');
      let createdAdmin: SystemUser | null = null;

      if (branchAdminInput && branchAdminInput.name.trim() && branchAdminInput.email.trim()) {
        createdAdmin = {
          id: generateId('usr'),
          name: branchAdminInput.name.trim(),
          email: branchAdminInput.email.trim(),
          mobile: branchAdminInput.mobile.trim() || undefined,
          role: 'Branch Admin',
          branchId,
          status: 'Active',
        };
      }

      const branch: Branch = {
        ...data,
        id: branchId,
        managerName: createdAdmin ? createdAdmin.name : data.managerName,
        adminUserId: createdAdmin?.id ?? data.adminUserId,
      };

      setState((prev) => ({
        ...prev,
        branches: [...prev.branches, branch],
        users: createdAdmin ? [...prev.users, createdAdmin] : prev.users,
      }));

      pushToast(
        createdAdmin ? 'Branch & Branch Admin created' : 'Branch created',
        'success',
        createdAdmin ? `${branch.name} · Admin: ${createdAdmin.name}` : branch.name
      );
      return branch;
    },
    [pushToast]
  );

  const createBranchAdminForBranch = useCallback(
    (branchId: string, admin: BranchAdminCreationInput): SystemUser => {
      const newAdmin: SystemUser = {
        id: generateId('usr'),
        name: admin.name.trim(),
        email: admin.email.trim(),
        mobile: admin.mobile.trim() || undefined,
        role: 'Branch Admin',
        branchId,
        status: 'Active',
      };
      setState((prev) => ({
        ...prev,
        users: [...prev.users, newAdmin],
        branches: prev.branches.map((b) =>
          b.id === branchId
            ? { ...b, managerName: newAdmin.name, adminUserId: newAdmin.id }
            : b
        ),
      }));
      pushToast('Branch Admin account created', 'success', `${newAdmin.name} (${newAdmin.email})`);
      return newAdmin;
    },
    [pushToast]
  );

  const updateBranch = useCallback(
    (id: string, data: Partial<Branch>) => {
      setState((prev) => ({
        ...prev,
        branches: prev.branches.map((b) => (b.id === id ? { ...b, ...data } : b)),
      }));
      pushToast('Branch updated', 'success');
    },
    [pushToast]
  );

  const toggleBranchStatus = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        branches: prev.branches.map((b) =>
          b.id === id ? { ...b, status: b.status === 'Active' ? 'Inactive' : 'Active' } : b
        ),
      }));
      pushToast('Branch status updated', 'info');
    },
    [pushToast]
  );

  // SMS Management actions
  const sendCampaignSms = useCallback(
    (params: {
      recipients: { id: string; name: string; mobile: string; branchId: string }[];
      messageTemplate: string;
      branchId: string;
    }) => {
      const todayFormatted = formatDateShort(toDateKey());
      const createdLogs = params.recipients.map((rec) => {
        const rendered = renderSmsTemplate(params.messageTemplate, {
          recipient_name: rec.name,
          customer_name: rec.name,
          employee_name: rec.name,
          company_name: state.company.name,
          branch_name: getBranchName(rec.branchId || params.branchId),
          date: todayFormatted,
        });
        return buildSimulatedSmsLog({
          recipientName: rec.name,
          recipientId: rec.id,
          mobile: rec.mobile,
          type: 'Campaign',
          branchId: rec.branchId || params.branchId,
          message: rendered,
        });
      });

      const failedCount = createdLogs.filter((l) => l.status === 'Failed (Demo)').length;
      const sentCount = createdLogs.length - failedCount;

      setState((prev) => ({
        ...prev,
        smsLogs: [...createdLogs, ...prev.smsLogs],
      }));

      pushToast(
        `Campaign processed (Demo): ${sentCount} sent${failedCount ? `, ${failedCount} failed` : ''}`,
        failedCount > 0 ? 'warning' : 'success'
      );

      return { sentCount, failedCount };
    },
    [state.company.name, getBranchName, buildSimulatedSmsLog, pushToast]
  );

  const updateAutomationRule = useCallback(
    (key: AutomationKey, patch: Partial<SmsAutomationRule>) => {
      setState((prev) => ({
        ...prev,
        automations: prev.automations.map((a) => (a.key === key ? { ...a, ...patch } : a)),
      }));
      pushToast('Automation rule saved', 'success');
    },
    [pushToast]
  );

  const addTemplate = useCallback(
    (data: Omit<SmsTemplate, 'id'>): SmsTemplate => {
      const tpl: SmsTemplate = { ...data, id: generateId('tpl') };
      setState((prev) => ({ ...prev, templates: [...prev.templates, tpl] }));
      pushToast('SMS template created', 'success', tpl.name);
      return tpl;
    },
    [pushToast]
  );

  const updateTemplate = useCallback(
    (id: string, data: Partial<SmsTemplate>) => {
      setState((prev) => ({
        ...prev,
        templates: prev.templates.map((t) => (t.id === id ? { ...t, ...data } : t)),
      }));
      pushToast('SMS template updated', 'success');
    },
    [pushToast]
  );

  const toggleTemplateEnabled = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        templates: prev.templates.map((t) => (t.id === id ? { ...t, enabled: !t.enabled } : t)),
      }));
      pushToast('Template status updated', 'info');
    },
    [pushToast]
  );

  const retryFailedSms = useCallback(
    (smsId: string) => {
      const target = state.smsLogs.find((l) => l.id === smsId);
      if (!target) return;
      const nextStatus: SmsStatus = state.smsGateway.deliveryReportSupported
        ? 'Delivered (Demo)'
        : 'Sent (Demo)';
      setState((prev) => ({
        ...prev,
        smsLogs: prev.smsLogs.map((l) =>
          l.id === smsId
            ? {
                ...l,
                status: nextStatus,
                sentAt: new Date().toISOString(),
                errorReason: undefined,
              }
            : l
        ),
        visits: prev.visits.map((v) =>
          v.smsLogId === smsId ? { ...v, smsStatus: nextStatus } : v
        ),
        sales: prev.sales.map((s) =>
          s.smsLogId === smsId ? { ...s, smsStatus: nextStatus } : s
        ),
      }));
      pushToast('SMS retried successfully (Demo)', 'success', target.recipientName);
    },
    [state.smsLogs, state.smsGateway.deliveryReportSupported, pushToast]
  );

  const sendTestSms = useCallback(
    (mobile: string, message: string): SmsLog => {
      const log = buildSimulatedSmsLog({
        recipientName: 'Gateway Test',
        mobile,
        type: 'Test',
        branchId:
          effectiveBranchId === 'all' ? state.branches[0]?.id ?? 'br-ktm' : effectiveBranchId,
        message,
      });
      setState((prev) => ({ ...prev, smsLogs: [log, ...prev.smsLogs] }));
      pushToast(
        log.status === 'Failed (Demo)' ? 'Test SMS failed (Demo)' : 'Test SMS recorded (Demo)',
        log.status === 'Failed (Demo)' ? 'error' : 'success',
        mobile
      );
      return log;
    },
    [buildSimulatedSmsLog, effectiveBranchId, state.branches, pushToast]
  );

  // Settings & Holidays
  const updateCompany = useCallback(
    (data: CompanyProfile) => {
      setState((prev) => ({ ...prev, company: data }));
      pushToast('Company profile saved', 'success');
    },
    [pushToast]
  );

  const updateSmsGateway = useCallback(
    (data: Partial<SmsGatewayConfig>) => {
      setState((prev) => ({ ...prev, smsGateway: { ...prev.smsGateway, ...data } }));
      pushToast('SMS gateway settings saved', 'success');
    },
    [pushToast]
  );

  const addUser = useCallback(
    (data: Omit<SystemUser, 'id'>): SystemUser => {
      const user: SystemUser = { ...data, id: generateId('usr') };
      setState((prev) => ({
        ...prev,
        users: [...prev.users, user],
        employees: user.employeeId
          ? prev.employees.map((e) =>
              e.id === user.employeeId ? { ...e, linkedUserId: user.id } : e
            )
          : prev.employees,
      }));
      pushToast('User account created', 'success', user.name);
      return user;
    },
    [pushToast]
  );

  const updateUser = useCallback(
    (id: string, data: Partial<SystemUser>) => {
      setState((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === id ? { ...u, ...data } : u)),
      }));
      pushToast('User account updated', 'success');
    },
    [pushToast]
  );

  const toggleUserStatus = useCallback(
    (id: string) => {
      if (id === state.activeUserId) {
        pushToast('Cannot deactivate currently signed-in account', 'warning');
        return;
      }
      setState((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === id ? { ...u, status: u.status === 'Active' ? 'Inactive' : 'Active' } : u
        ),
      }));
      pushToast('User status updated', 'info');
    },
    [state.activeUserId, pushToast]
  );

  const updateRolePermission = useCallback(
    (role: UserRole, perm: keyof RolePermissions, value: boolean) => {
      setState((prev) => ({
        ...prev,
        rolePermissions: {
          ...prev.rolePermissions,
          [role]: {
            ...prev.rolePermissions[role],
            [perm]: value,
          },
        },
      }));
      pushToast(`Updated ${role} permissions`, 'info');
    },
    [pushToast]
  );

  const updateGeneralSettings = useCallback(
    (data: Partial<GeneralSettings>) => {
      setState((prev) => ({
        ...prev,
        generalSettings: { ...prev.generalSettings, ...data },
      }));
      pushToast('General settings saved', 'success');
    },
    [pushToast]
  );

  const addCustomHoliday = useCallback(
    (date: string, name: string) => {
      const trimmedName = name.trim();
      if (!date || !trimmedName) return;
      const entry: HolidayEntry = {
        id: generateId('hol'),
        date,
        name: trimmedName,
      };
      setState((prev) => {
        const exists = prev.generalSettings.customHolidays.some((h) => h.date === date);
        const nextHolidays = exists
          ? prev.generalSettings.customHolidays.map((h) =>
              h.date === date ? { ...h, name: trimmedName } : h
            )
          : [...prev.generalSettings.customHolidays, entry].sort((a, b) =>
              a.date.localeCompare(b.date)
            );
        return {
          ...prev,
          generalSettings: {
            ...prev.generalSettings,
            customHolidays: nextHolidays,
          },
        };
      });
      pushToast('Holiday saved', 'success', `${trimmedName} (${formatDateShort(date)})`);
    },
    [pushToast]
  );

  const removeCustomHoliday = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        generalSettings: {
          ...prev.generalSettings,
          customHolidays: prev.generalSettings.customHolidays.filter((h) => h.id !== id),
        },
      }));
      pushToast('Holiday removed', 'info');
    },
    [pushToast]
  );

  const resetDemoData = useCallback(() => {
    try { localStorage.removeItem(storageKey(user!)); } catch { /* Storage can be unavailable. */ }
    const fresh = loadInitialState(user!);
    setState(fresh);
    setSelectedBranchFilter('all');
    setSelectedCustomerId(null);
    pushToast('Local workspace cleared', 'info');
  }, [pushToast, user]);

  const value: AppContextValue = {
    state: {...state, company: {name: user?.organization?.name || 'SMS Workspace', address: user?.organization?.address || '', contactNumber: user?.organization?.phone || ''}},
    activeNav: navIntent.section,
    activeSubTab: navIntent.subTab,
    selectedCustomerId,
    selectedBranchFilter,
    setSelectedBranchFilter,
    navigate,
    setSelectedCustomerId,
    currentUser,
    currentPermissions,
    effectiveBranchId,
    getBranchName,
    getHolidayStatus,
    toasts,
    pushToast,
    dismissToast,
    switchActiveUser,
    addCustomer,
    updateCustomer,
    deleteCustomer,
    addVisit,
    updateInquiryStatus,
    deleteVisit,
    addSale,
    updateSale,
    deleteSale,
    addEmployee,
    updateEmployee,
    toggleEmployeeStatus,
    sendBirthdaySms,
    sendAllPendingBirthdaySms,
    addDailyReport,
    updateDailyReport,
    addFieldReport,
    deleteFieldReport,
    addBranch,
    updateBranch,
    createBranchAdminForBranch,
    toggleBranchStatus,
    sendCampaignSms,
    updateAutomationRule,
    addTemplate,
    updateTemplate,
    toggleTemplateEnabled,
    retryFailedSms,
    sendTestSms,
    updateCompany,
    updateSmsGateway,
    addUser,
    updateUser,
    toggleUserStatus,
    updateRolePermission,
    updateGeneralSettings,
    addCustomHoliday,
    removeCustomHoliday,
    resetDemoData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
