export type NavSection =
  | 'organizations'
  | 'profile'
  | 'chat'
  | 'notifications'
  | 'documents'
  | 'forms'
  | 'dashboard'
  | 'calendar'
  | 'sms'
  | 'customers'
  | 'sales'
  | 'inventory'
  | 'projects'
  | 'work'
  | 'siteVisits'
  | 'projectReports'
  | 'employees'
  | 'leave'
  | 'branches'
  | 'reports'
  | 'settings';

export type UserRole = 'Organization Admin' | 'Branch Admin' | 'Employee';

export type RecordStatus = 'Active' | 'Inactive';

export type SmsStatus = 'Sent (Demo)' | 'Delivered (Demo)' | 'Failed (Demo)' | 'Pending';

export type SmsType =
  | 'Visit Thank-you'
  | 'Inquiry'
  | 'Sales'
  | 'Birthday'
  | 'Campaign'
  | 'Test';

export type AutomationKey =
  | 'visit_thankyou'
  | 'inquiry_ack'
  | 'sales_sms'
  | 'employee_birthday';

export type VisitEntryType = 'Visit' | 'Inquiry';
export type InquiryStatus = 'Open' | 'Followed Up' | 'Closed';

export interface Branch {
  id: string;
  name: string;
  address: string;
  contactNumber: string;
  managerName: string;
  adminUserId?: string;
  status: RecordStatus;
}

export interface Customer {
  id: string;
  name: string;
  mobile: string;
  address: string;
  branchId: string;
  remarks?: string;
  createdAt: string;
}

export interface CustomerVisit {
  id: string;
  entryType: VisitEntryType;
  customerId: string;
  customerName: string;
  customerMobile: string;
  visitDateTime: string; // ISO string
  branchId: string;
  purpose?: string;
  remarks?: string;
  recordedBy: string;
  inquiryStatus?: InquiryStatus;
  followUpDate?: string; // YYYY-MM-DD
  smsLogId?: string;
  smsStatus?: SmsStatus | 'Skipped';
}

export interface SaleRecord {
  id: string;
  date: string; // YYYY-MM-DD
  referenceNumber: string;
  customerId?: string;
  customerName: string;
  mobile: string;
  amount: number;
  branchId: string;
  remarks?: string;
  recordedBy: string;
  smsLogId?: string;
  smsStatus?: SmsStatus | 'Skipped';
}

export interface Employee {
  id: string;
  employeeCode: string;
  fullName: string;
  mobile: string;
  email?: string;
  designation: string;
  department?: string;
  address?: string;
  branchId: string;
  dateOfJoining: string; // YYYY-MM-DD
  dateOfBirth: string; // YYYY-MM-DD
  dailyReportRequired: boolean;
  linkedUserId?: string;
  status: RecordStatus;
}

export interface DailyWorkReport {
  id: string;
  date: string; // YYYY-MM-DD
  employeeId: string;
  employeeName: string;
  branchId: string;
  workCompleted: string;
  workPending: string;
  remarks?: string;
  submittedAt: string; // ISO string
}

export interface FieldWorkReport {
  id: string;
  date: string; // YYYY-MM-DD
  employeeId: string;
  employeeName: string;
  branchId: string;
  customerOrOrg: string;
  location: string;
  purpose: string;
  workDetails: string;
  outcome: string;
  nextFollowUp?: string; // YYYY-MM-DD
  submittedAt: string;
}

export interface SmsTemplate {
  id: string;
  name: string;
  category: SmsType;
  content: string;
  enabled: boolean;
  isSystem?: boolean;
}

export interface SmsAutomationRule {
  key: AutomationKey;
  title: string;
  triggerDescription: string;
  enabled: boolean;
  templateId: string;
}

export interface SmsLog {
  id: string;
  sentAt: string; // ISO string
  recipientName: string;
  recipientId?: string;
  mobile: string;
  type: SmsType;
  branchId: string;
  message: string;
  status: SmsStatus;
  errorReason?: string;
  referenceKey?: string; // e.g., birthday deduplication key
}

export interface SystemUser {
  id: string;
  name: string;
  email: string;
  mobile?: string;
  role: UserRole;
  branchId: string; // Direct user branch assignment; workspace scope comes from the server
  status: RecordStatus;
  employeeId?: string;
}

export interface WorkspaceCapabilities {
  viewAllBranches: boolean;
  manageBranches: boolean;
  manageEmployees: boolean;
  manageAccess: boolean;
  manageOrganization: boolean;
  manageSchedule: boolean;
  manageLeave: boolean;
  manageSms: boolean;
  sendCampaignSms: boolean;
  configureSmsAutomation: boolean;
}

export interface CompanyProfile {
  name: string;
  logoDataUrl?: string;
  address: string;
  contactNumber: string;
}

export interface SmsGatewayConfig {
  provider: string;
  apiEndpoint: string;
  hasSavedToken: boolean;
  senderId: string;
  deliveryReportSupported: boolean;
  mode: 'demo';
  simulateFailureRate: number; // 0 to 100 for realistic testing
}

export interface HolidayEntry {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
}

export interface GeneralSettings {
  currency: string;
  dailyReportDeadlineEnabled: boolean;
  dailyReportDeadlineTime: string; // HH:mm
  autoBirthdaySmsTime: string; // HH:mm
  weeklyHolidayDay: number; // 0 = Sun .. 6 = Sat, -1 = None
  customHolidays: HolidayEntry[];
  lastAutoBirthdayRunDate?: string;
}

export interface ToastItem {
  id: string;
  title: string;
  detail?: string;
  variant: 'success' | 'warning' | 'error' | 'info';
}

export interface AppDataState {
  branches: Branch[];
  customers: Customer[];
  visits: CustomerVisit[];
  sales: SaleRecord[];
  employees: Employee[];
  dailyReports: DailyWorkReport[];
  fieldReports: FieldWorkReport[];
  templates: SmsTemplate[];
  automations: SmsAutomationRule[];
  smsLogs: SmsLog[];
  users: SystemUser[];
  company: CompanyProfile;
  smsGateway: SmsGatewayConfig;
  generalSettings: GeneralSettings;
  activeUserId: string;
}
