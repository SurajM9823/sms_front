import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Eye,
  Pencil,
  Power,
  Send,
  Cake,
  MapPin,
  ClipboardCheck,
  Trash2,
  Download,
  Printer,
  CalendarOff,
  CheckCircle2,
  UserCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/ui/PageHeader';
import { Tabs } from '../components/ui/Tabs';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { Drawer } from '../components/ui/Drawer';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { StatusBadge } from '../components/ui/StatusBadge';
import { EmptyState } from '../components/ui/EmptyState';
import { DateRangeFilter } from '../components/ui/DateRangeFilter';
import { PaginationBar, usePagination } from '../components/ui/Pagination';
import { PrintHeader } from '../components/ui/PrintHeader';
import {
  Field,
  SearchInput,
  inputBaseClass,
  textareaBaseClass,
} from '../components/ui/FormControls';
import { DailyWorkReport, Employee, FieldWorkReport, UserRole } from '../types';
import {
  exportToCsv,
  formatBirthdayDisplay,
  formatDateShort,
  formatDateTimeShort,
  getDaysUntilBirthday,
  isWithinDateRange,
  toDateKey,
  validateNepalMobile,
} from '../utils/formatters';

type EmployeeTab = 'list' | 'birthdays' | 'daily' | 'field';
type LoginLinkMode = 'none' | 'existing' | 'create';

export const EmployeesPage: React.FC = () => {
  const {
    state,
    activeSubTab,
    effectiveBranchId,
    currentUser,
    currentPermissions,
    getBranchName,
    getHolidayStatus,
    addEmployee,
    updateEmployee,
    toggleEmployeeStatus,
    sendBirthdaySms,
    sendAllPendingBirthdaySms,
    addDailyReport,
    updateDailyReport,
    addFieldReport,
    deleteFieldReport,
  } = useApp();

  const [tab, setTab] = useState<EmployeeTab>('list');
  const todayKey = toDateKey();

  useEffect(() => {
    if (
      activeSubTab === 'list' ||
      activeSubTab === 'birthdays' ||
      activeSubTab === 'daily' ||
      activeSubTab === 'field'
    ) {
      setTab(activeSubTab);
    }
  }, [activeSubTab]);

  const defaultBranch =
    effectiveBranchId !== 'all'
      ? effectiveBranchId
      : currentUser.branchId !== 'all'
        ? currentUser.branchId
        : state.branches[0]?.id ?? 'br-ktm';

  const currentEmployee = useMemo(
    () =>
      state.employees.find((e) => e.id === currentUser.employeeId) ??
      state.employees.find((e) => e.linkedUserId === currentUser.id) ??
      state.employees.find((e) => e.branchId === defaultBranch) ??
      state.employees[0],
    [state.employees, currentUser.employeeId, currentUser.id, defaultBranch]
  );

  // --- Employee List filters & form ---
  const [empSearch, setEmpSearch] = useState('');
  const [empBranch, setEmpBranch] = useState(effectiveBranchId);
  const [empStatus, setEmpStatus] = useState<'all' | 'Active' | 'Inactive'>('all');
  const [empCompulsoryFilter, setEmpCompulsoryFilter] = useState<'all' | 'required' | 'optional'>(
    'all'
  );

  // --- Daily Reports state (start & end date defaulting to today) ---
  const [dailyFrom, setDailyFrom] = useState(todayKey);
  const [dailyTo, setDailyTo] = useState(todayKey);
  const [dailyBranch, setDailyBranch] = useState(effectiveBranchId);
  const [dailyEmpFilter, setDailyEmpFilter] = useState('all');
  const [dailyStatusFilter, setDailyStatusFilter] = useState<'submitted' | 'missing'>('submitted');

  // --- Field Reports state (start & end date defaulting to today) ---
  const [fieldSearch, setFieldSearch] = useState('');
  const [fieldBranch, setFieldBranch] = useState(effectiveBranchId);
  const [fieldFrom, setFieldFrom] = useState(todayKey);
  const [fieldTo, setFieldTo] = useState(todayKey);

  useEffect(() => {
    setEmpBranch(effectiveBranchId);
    setDailyBranch(effectiveBranchId);
    setFieldBranch(effectiveBranchId);
  }, [effectiveBranchId]);

  // Employee Modal state
  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [viewingEmp, setViewingEmp] = useState<Employee | null>(null);
  const [eCode, setECode] = useState('');
  const [eName, setEName] = useState('');
  const [eMobile, setEMobile] = useState('');
  const [eEmail, setEEmail] = useState('');
  const [eDesignation, setEDesignation] = useState('');
  const [eDepartment, setEDepartment] = useState('');
  const [eBranch, setEBranch] = useState(defaultBranch);
  const [eAddress, setEAddress] = useState('');
  const [eJoining, setEJoining] = useState(todayKey);
  const [eDob, setEDob] = useState('1995-05-15');
  const [eDailyRequired, setEDailyRequired] = useState(true);
  const [eLoginMode, setELoginMode] = useState<LoginLinkMode>('none');
  const [eExistingUserId, setEExistingUserId] = useState('');
  const [eLoginEmail, setELoginEmail] = useState('');
  const [eLoginRole, setELoginRole] = useState<UserRole>('Employee');
  const [eError, setEError] = useState('');

  // Daily Report Drawer state
  const [dailyDrawerOpen, setDailyDrawerOpen] = useState(false);
  const [editingDaily, setEditingDaily] = useState<DailyWorkReport | null>(null);
  const [drDate, setDrDate] = useState(todayKey);
  const [drEmployeeId, setDrEmployeeId] = useState(currentEmployee?.id ?? '');
  const [drCompleted, setDrCompleted] = useState('');
  const [drPending, setDrPending] = useState('');
  const [drRemarks, setDrRemarks] = useState('');
  const [drError, setDrError] = useState('');

  // Field Report Drawer & Modal state
  const [fieldDrawerOpen, setFieldDrawerOpen] = useState(false);
  const [viewingField, setViewingField] = useState<FieldWorkReport | null>(null);
  const [deletingFieldId, setDeletingFieldId] = useState<string | null>(null);
  const [frDate, setFrDate] = useState(todayKey);
  const [frEmployeeId, setFrEmployeeId] = useState(currentEmployee?.id ?? '');
  const [frCustomer, setFrCustomer] = useState('');
  const [frLocation, setFrLocation] = useState('');
  const [frPurpose, setFrPurpose] = useState('');
  const [frDetails, setFrDetails] = useState('');
  const [frOutcome, setFrOutcome] = useState('');
  const [frFollowUp, setFrFollowUp] = useState('');
  const [frError, setFrError] = useState('');

  const scopedEmployees = useMemo(
    () =>
      state.employees.filter(
        (e) => effectiveBranchId === 'all' || e.branchId === effectiveBranchId
      ),
    [state.employees, effectiveBranchId]
  );

  const getLinkedUser = (emp: Employee) =>
    state.users.find((u) => u.id === emp.linkedUserId || u.employeeId === emp.id);

  // Available users that can be linked when adding/editing an employee
  const linkableUsers = useMemo(() => {
    return state.users.filter((u) => {
      const alreadyLinkedToOther =
        Boolean(u.employeeId) && (!editingEmp || u.employeeId !== editingEmp.id);
      if (alreadyLinkedToOther) return false;
      if (!currentPermissions.viewAllBranches && u.branchId !== effectiveBranchId) return false;
      return true;
    });
  }, [state.users, editingEmp, currentPermissions.viewAllBranches, effectiveBranchId]);

  const filteredEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    return scopedEmployees.filter((e) => {
      if (empBranch !== 'all' && e.branchId !== empBranch) return false;
      if (empStatus !== 'all' && e.status !== empStatus) return false;
      if (empCompulsoryFilter === 'required' && !e.dailyReportRequired) return false;
      if (empCompulsoryFilter === 'optional' && e.dailyReportRequired) return false;
      if (
        q &&
        !e.fullName.toLowerCase().includes(q) &&
        !e.employeeCode.toLowerCase().includes(q) &&
        !e.mobile.includes(q) &&
        !e.designation.toLowerCase().includes(q) &&
        !(e.department ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [scopedEmployees, empBranch, empStatus, empCompulsoryFilter, empSearch]);

  // Birthdays
  const birthdayData = useMemo(() => {
    const active = scopedEmployees.filter((e) => e.status === 'Active');
    const enriched = active.map((emp) => {
      const daysUntil = getDaysUntilBirthday(emp.dateOfBirth);
      const sentTodayLog = state.smsLogs.find(
        (l) => l.referenceKey === `birthday:${emp.id}:${todayKey}`
      );
      return { emp, daysUntil, sentTodayLog };
    });
    return {
      today: enriched.filter((x) => x.daysUntil === 0),
      upcoming: enriched
        .filter((x) => x.daysUntil > 0 && x.daysUntil <= 30)
        .sort((a, b) => a.daysUntil - b.daysUntil),
    };
  }, [scopedEmployees, state.smsLogs, todayKey]);

  const birthdayRuleEnabled = state.automations.find(
    (a) => a.key === 'employee_birthday'
  )?.enabled;

  // Daily Reports filtering
  const filteredDailyReports = useMemo(() => {
    return state.dailyReports
      .filter((r) => {
        if (!currentPermissions.viewAllEmployeeReports && currentEmployee) {
          if (r.employeeId !== currentEmployee.id) return false;
        }
        if (effectiveBranchId !== 'all' && r.branchId !== effectiveBranchId) return false;
        if (dailyBranch !== 'all' && r.branchId !== dailyBranch) return false;
        if (dailyEmpFilter !== 'all' && r.employeeId !== dailyEmpFilter) return false;
        if (!isWithinDateRange(r.date, dailyFrom, dailyTo)) return false;
        return true;
      })
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  }, [
    state.dailyReports,
    currentPermissions.viewAllEmployeeReports,
    currentEmployee,
    effectiveBranchId,
    dailyBranch,
    dailyEmpFilter,
    dailyFrom,
    dailyTo,
  ]);

  const missingCheckDate = dailyTo || todayKey;
  const missingDateHoliday = getHolidayStatus(missingCheckDate);

  const missingDailyStaff = useMemo(() => {
    if (missingDateHoliday.isHoliday) return [];
    const submittedIds = new Set(
      state.dailyReports.filter((r) => r.date === missingCheckDate).map((r) => r.employeeId)
    );
    return scopedEmployees.filter((e) => {
      if (e.status !== 'Active') return false;
      if (!e.dailyReportRequired) return false;
      if (dailyBranch !== 'all' && e.branchId !== dailyBranch) return false;
      if (dailyEmpFilter !== 'all' && e.id !== dailyEmpFilter) return false;
      return !submittedIds.has(e.id);
    });
  }, [
    missingDateHoliday.isHoliday,
    scopedEmployees,
    state.dailyReports,
    missingCheckDate,
    dailyBranch,
    dailyEmpFilter,
  ]);

  // Field Reports filtering
  const filteredFieldReports = useMemo(() => {
    const q = fieldSearch.trim().toLowerCase();
    return state.fieldReports
      .filter((fr) => {
        if (!currentPermissions.viewAllEmployeeReports && currentEmployee) {
          if (fr.employeeId !== currentEmployee.id) return false;
        }
        if (effectiveBranchId !== 'all' && fr.branchId !== effectiveBranchId) return false;
        if (fieldBranch !== 'all' && fr.branchId !== fieldBranch) return false;
        if (!isWithinDateRange(fr.date, fieldFrom, fieldTo)) return false;
        if (
          q &&
          !fr.customerOrOrg.toLowerCase().includes(q) &&
          !fr.location.toLowerCase().includes(q) &&
          !fr.employeeName.toLowerCase().includes(q) &&
          !fr.purpose.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  }, [
    state.fieldReports,
    currentPermissions.viewAllEmployeeReports,
    currentEmployee,
    effectiveBranchId,
    fieldBranch,
    fieldFrom,
    fieldTo,
    fieldSearch,
  ]);

  // 15-record pagination for every table
  const empPagination = usePagination(filteredEmployees, 15);
  const bdayTodayPagination = usePagination(birthdayData.today, 15);
  const bdayUpcomingPagination = usePagination(birthdayData.upcoming, 15);
  const dailySubmittedPagination = usePagination(filteredDailyReports, 15);
  const dailyMissingPagination = usePagination(missingDailyStaff, 15);
  const fieldPagination = usePagination(filteredFieldReports, 15);

  const suggestNextEmployeeCode = () => {
    const nextNum = state.employees.length + 1;
    return `EMP-${String(nextNum).padStart(3, '0')}`;
  };

  // Handlers: Employee Form
  const openAddEmployee = () => {
    setEditingEmp(null);
    setECode(suggestNextEmployeeCode());
    setEName('');
    setEMobile('');
    setEEmail('');
    setEDesignation('');
    setEDepartment('');
    setEBranch(defaultBranch);
    setEAddress('');
    setEJoining(todayKey);
    setEDob('1995-05-15');
    setEDailyRequired(true);
    setELoginMode('none');
    setEExistingUserId('');
    setELoginEmail('');
    setELoginRole('Employee');
    setEError('');
    setEmpModalOpen(true);
  };

  const openEditEmployee = (emp: Employee) => {
    const linked = getLinkedUser(emp);
    setEditingEmp(emp);
    setECode(emp.employeeCode);
    setEName(emp.fullName);
    setEMobile(emp.mobile);
    setEEmail(emp.email ?? '');
    setEDesignation(emp.designation);
    setEDepartment(emp.department ?? '');
    setEBranch(emp.branchId);
    setEAddress(emp.address ?? '');
    setEJoining(emp.dateOfJoining);
    setEDob(emp.dateOfBirth);
    setEDailyRequired(emp.dailyReportRequired);
    setELoginMode(linked ? 'existing' : 'none');
    setEExistingUserId(linked?.id ?? '');
    setELoginEmail(emp.email ?? '');
    setELoginRole('Employee');
    setEError('');
    setEmpModalOpen(true);
  };

  const handleSaveEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    if (!eCode.trim() || !eName.trim() || !eDesignation.trim() || !eDob) {
      setEError('Employee code, full name, designation, and date of birth are required.');
      return;
    }
    const mobileCheck = validateNepalMobile(eMobile, { required: true });
    if (!mobileCheck.valid) {
      setEError(mobileCheck.error ?? 'Invalid Nepal mobile number.');
      return;
    }
    if (eLoginMode === 'existing' && !eExistingUserId) {
      setEError('Select an existing user account to link, or choose another login option.');
      return;
    }
    if (eLoginMode === 'create') {
      const loginEmailVal = (eLoginEmail || eEmail).trim();
      if (!loginEmailVal || !loginEmailVal.includes('@')) {
        setEError('Enter a valid login email address to create a user account.');
        return;
      }
      const duplicateEmail = state.users.some(
        (u) => u.email.toLowerCase() === loginEmailVal.toLowerCase()
      );
      if (duplicateEmail) {
        setEError('A user with this email already exists. Use "Link Existing User" instead.');
        return;
      }
    }

    const loginInput =
      eLoginMode === 'none'
        ? { mode: 'none' as const }
        : eLoginMode === 'existing'
          ? { mode: 'existing' as const, existingUserId: eExistingUserId }
          : {
              mode: 'create' as const,
              email: (eLoginEmail || eEmail).trim(),
              role: currentPermissions.manageUsersAndSettings ? eLoginRole : ('Employee' as UserRole),
            };

    const payload = {
      employeeCode: eCode.trim().toUpperCase(),
      fullName: eName.trim(),
      mobile: mobileCheck.normalized,
      email: eEmail.trim() || (eLoginMode === 'create' ? eLoginEmail.trim() : undefined),
      designation: eDesignation.trim(),
      department: eDepartment.trim() || undefined,
      branchId: eBranch,
      address: eAddress.trim() || undefined,
      dateOfJoining: eJoining,
      dateOfBirth: eDob,
      dailyReportRequired: eDailyRequired,
    };

    if (editingEmp) {
      updateEmployee(editingEmp.id, payload, loginInput);
    } else {
      addEmployee(
        {
          ...payload,
          status: 'Active',
        },
        loginInput
      );
    }
    setEmpModalOpen(false);
  };

  // Handlers: Daily Report
  const openNewDailyReport = () => {
    setEditingDaily(null);
    setDrDate(todayKey);
    setDrEmployeeId(currentEmployee?.id ?? scopedEmployees[0]?.id ?? '');
    setDrCompleted('');
    setDrPending('');
    setDrRemarks('');
    setDrError('');
    setDailyDrawerOpen(true);
  };

  const openEditDailyReport = (rep: DailyWorkReport) => {
    setEditingDaily(rep);
    setDrDate(rep.date);
    setDrEmployeeId(rep.employeeId);
    setDrCompleted(rep.workCompleted);
    setDrPending(rep.workPending);
    setDrRemarks(rep.remarks ?? '');
    setDrError('');
    setDailyDrawerOpen(true);
  };

  const handleSaveDailyReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!drCompleted.trim()) {
      setDrError('Please summarize work completed.');
      return;
    }
    const emp = state.employees.find((x) => x.id === drEmployeeId) ?? currentEmployee;
    if (!emp) {
      setDrError('Please select an employee.');
      return;
    }
    if (editingDaily) {
      updateDailyReport(editingDaily.id, {
        date: drDate,
        workCompleted: drCompleted.trim(),
        workPending: drPending.trim(),
        remarks: drRemarks.trim() || undefined,
      });
    } else {
      addDailyReport({
        date: drDate,
        employeeId: emp.id,
        employeeName: emp.fullName,
        branchId: emp.branchId,
        workCompleted: drCompleted.trim(),
        workPending: drPending.trim() || 'None',
        remarks: drRemarks.trim() || undefined,
      });
    }
    setDailyDrawerOpen(false);
  };

  // Handlers: Field Report
  const openNewFieldReport = () => {
    setFrDate(todayKey);
    setFrEmployeeId(currentEmployee?.id ?? scopedEmployees[0]?.id ?? '');
    setFrCustomer('');
    setFrLocation('');
    setFrPurpose('');
    setFrDetails('');
    setFrOutcome('');
    setFrFollowUp('');
    setFrError('');
    setFieldDrawerOpen(true);
  };

  const handleSaveFieldReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!frCustomer.trim() || !frLocation.trim() || !frPurpose.trim() || !frDetails.trim()) {
      setFrError('Customer/organization, location, purpose, and work details are required.');
      return;
    }
    const emp = state.employees.find((x) => x.id === frEmployeeId) ?? currentEmployee;
    if (!emp) {
      setFrError('Please select an employee.');
      return;
    }
    addFieldReport({
      date: frDate,
      employeeId: emp.id,
      employeeName: emp.fullName,
      branchId: emp.branchId,
      customerOrOrg: frCustomer.trim(),
      location: frLocation.trim(),
      purpose: frPurpose.trim(),
      workDetails: frDetails.trim(),
      outcome: frOutcome.trim() || 'Recorded',
      nextFollowUp: frFollowUp || undefined,
    });
    setFieldDrawerOpen(false);
  };

  // Export Handlers
  const handleExportCurrentTab = () => {
    if (tab === 'list') {
      exportToCsv(
        `employees-${todayKey}.csv`,
        [
          'Employee Code',
          'Full Name',
          'Mobile',
          'Email',
          'Designation',
          'Department',
          'Branch',
          'Date of Joining',
          'Date of Birth',
          'Daily Report Required',
          'Linked Login',
          'Status',
        ],
        filteredEmployees.map((emp) => {
          const linked = getLinkedUser(emp);
          return [
            emp.employeeCode,
            emp.fullName,
            emp.mobile,
            emp.email ?? '',
            emp.designation,
            emp.department ?? '',
            getBranchName(emp.branchId),
            emp.dateOfJoining,
            emp.dateOfBirth,
            emp.dailyReportRequired ? 'Required' : 'Optional',
            linked ? linked.email : 'None',
            emp.status,
          ];
        })
      );
      return;
    }

    if (tab === 'birthdays') {
      const combined = [...birthdayData.today, ...birthdayData.upcoming];
      exportToCsv(
        `employee-birthdays-${todayKey}.csv`,
        ['Employee Code', 'Employee Name', 'Designation', 'Branch', 'Mobile', 'Birthday', 'Days Until'],
        combined.map(({ emp, daysUntil }) => [
          emp.employeeCode,
          emp.fullName,
          emp.designation,
          getBranchName(emp.branchId),
          emp.mobile,
          formatBirthdayDisplay(emp.dateOfBirth),
          daysUntil === 0 ? 'Today' : `${daysUntil} days`,
        ])
      );
      return;
    }

    if (tab === 'daily') {
      if (dailyStatusFilter === 'missing' && currentPermissions.viewAllEmployeeReports) {
        exportToCsv(
          `missing-daily-reports-${missingCheckDate}.csv`,
          ['Date', 'Employee Code', 'Employee Name', 'Designation', 'Branch', 'Mobile', 'Status'],
          missingDailyStaff.map((emp) => [
            missingCheckDate,
            emp.employeeCode,
            emp.fullName,
            emp.designation,
            getBranchName(emp.branchId),
            emp.mobile,
            'Missing',
          ])
        );
      } else {
        exportToCsv(
          `daily-work-reports-${dailyFrom}_to_${dailyTo}.csv`,
          ['Date', 'Employee', 'Branch', 'Work Completed', 'Work Pending', 'Remarks'],
          filteredDailyReports.map((r) => [
            r.date,
            r.employeeName,
            getBranchName(r.branchId),
            r.workCompleted,
            r.workPending,
            r.remarks ?? '',
          ])
        );
      }
      return;
    }

    exportToCsv(
      `field-work-reports-${fieldFrom}_to_${fieldTo}.csv`,
      [
        'Date',
        'Employee',
        'Branch',
        'Customer / Organization',
        'Location',
        'Purpose',
        'Work Details',
        'Outcome',
        'Next Follow-up',
      ],
      filteredFieldReports.map((fr) => [
        fr.date,
        fr.employeeName,
        getBranchName(fr.branchId),
        fr.customerOrOrg,
        fr.location,
        fr.purpose,
        fr.workDetails,
        fr.outcome,
        fr.nextFollowUp ?? '',
      ])
    );
  };

  const printTitle =
    tab === 'list'
      ? 'Employee Directory'
      : tab === 'birthdays'
        ? 'Employee Birthdays'
        : tab === 'daily'
          ? dailyStatusFilter === 'missing'
            ? `Missing Daily Work Reports (${formatDateShort(missingCheckDate)})`
            : 'Employee Daily Work Reports'
          : 'Employee Field Work Reports';

  const printSubtitle =
    tab === 'daily'
      ? `${formatDateShort(dailyFrom)} to ${formatDateShort(dailyTo)} · ${getBranchName(dailyBranch)}`
      : tab === 'field'
        ? `${formatDateShort(fieldFrom)} to ${formatDateShort(fieldTo)} · ${getBranchName(fieldBranch)}`
        : getBranchName(empBranch);

  return (
    <div className="space-y-4">
      <PrintHeader title={printTitle} subtitle={printSubtitle} />

      <PageHeader
        title="Employees"
        actions={
          <div className="flex flex-wrap items-center gap-2 no-print">
            <Button
              variant="secondary"
              size="sm"
              icon={<Download className="w-3.5 h-3.5" />}
              onClick={handleExportCurrentTab}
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
            {tab === 'list' && (
              <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={openAddEmployee}>
                Add Employee
              </Button>
            )}
            {tab === 'birthdays' && (
              <Button
                variant="primary"
                icon={<Send className="w-3.5 h-3.5" />}
                onClick={sendAllPendingBirthdaySms}
              >
                Send Today&apos;s Due Wishes
              </Button>
            )}
            {tab === 'daily' && (
              <Button
                variant="primary"
                icon={<ClipboardCheck className="w-4 h-4" />}
                onClick={openNewDailyReport}
              >
                Submit Daily Report
              </Button>
            )}
            {tab === 'field' && (
              <Button
                variant="primary"
                icon={<MapPin className="w-4 h-4" />}
                onClick={openNewFieldReport}
              >
                Submit Field Report
              </Button>
            )}
          </div>
        }
      />

      <div className="no-print">
        <Tabs
          activeTab={tab}
          onChange={(id) => setTab(id as EmployeeTab)}
          tabs={[
            { id: 'list', label: 'Employee List', count: filteredEmployees.length },
            { id: 'birthdays', label: 'Birthdays', count: birthdayData.today.length },
            { id: 'daily', label: 'Daily Reports', count: filteredDailyReports.length },
            { id: 'field', label: 'Field Reports', count: filteredFieldReports.length },
          ]}
        />
      </div>

      {/* TAB 1: EMPLOYEE LIST */}
      {tab === 'list' && (
        <div className="space-y-3 print-container">
          <div className="bg-white border border-slate-200 rounded-[6px] p-3 flex flex-wrap items-center gap-2 no-print">
            <SearchInput
              value={empSearch}
              onChange={setEmpSearch}
              placeholder="Search code, name, mobile, role"
              className="w-full sm:w-[250px]"
            />
            {currentPermissions.viewAllBranches && (
              <select
                aria-label="Filter employees by branch"
                value={empBranch}
                onChange={(e) => setEmpBranch(e.target.value)}
                className="h-8 px-2.5 text-[12.5px] bg-white border border-slate-300 rounded-[6px] text-[#0F172A]"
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
              aria-label="Filter employees by daily report requirement"
              value={empCompulsoryFilter}
              onChange={(e) =>
                setEmpCompulsoryFilter(e.target.value as 'all' | 'required' | 'optional')
              }
              className="h-8 px-2.5 text-[12.5px] bg-white border border-slate-300 rounded-[6px] text-[#0F172A]"
            >
              <option value="all">All Reporting Rules</option>
              <option value="required">Daily Report Compulsory</option>
              <option value="optional">Daily Report Optional</option>
            </select>
            <select
              aria-label="Filter employees by status"
              value={empStatus}
              onChange={(e) => setEmpStatus(e.target.value as 'all' | 'Active' | 'Inactive')}
              className="h-8 px-2.5 text-[12.5px] bg-white border border-slate-300 rounded-[6px] text-[#0F172A]"
            >
              <option value="all">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>

          <div className="bg-white border border-slate-200 rounded-[6px] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[12px] font-medium text-slate-600">
                    <th className="py-2.5 px-3.5">Employee</th>
                    <th className="py-2.5 px-3">Mobile</th>
                    <th className="py-2.5 px-3">Designation</th>
                    <th className="py-2.5 px-3">Branch</th>
                    <th className="py-2.5 px-3">Daily Report</th>
                    <th className="py-2.5 px-3">Portal Login</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3.5 text-right no-print">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13px]">
                  {empPagination.paginatedItems.length === 0 ? (
                    <tr>
                      <td colSpan={8}>
                        <EmptyState title="No employees found" />
                      </td>
                    </tr>
                  ) : (
                    empPagination.paginatedItems.map((emp) => {
                      const linkedUser = getLinkedUser(emp);
                      return (
                        <tr key={emp.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3.5">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] font-mono-num text-slate-500">
                                {emp.employeeCode}
                              </span>
                              <span className="font-medium text-[#0F172A]">{emp.fullName}</span>
                            </div>
                            <div className="text-[11.5px] text-slate-500">
                              DOB: {formatBirthdayDisplay(emp.dateOfBirth)}
                              {emp.email ? ` · ${emp.email}` : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-mono-num text-slate-700 whitespace-nowrap">
                            {emp.mobile}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">
                            <div>{emp.designation}</div>
                            {emp.department && (
                              <div className="text-[11.5px] text-slate-500">{emp.department}</div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                            {getBranchName(emp.branchId)}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <StatusBadge status={emp.dailyReportRequired ? 'Required' : 'Optional'} />
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {linkedUser ? (
                              <div className="inline-flex items-center gap-1 text-[12px] text-[#15803D]">
                                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                                <span className="max-w-[150px] truncate">{linkedUser.email}</span>
                              </div>
                            ) : (
                              <span className="text-[12px] text-slate-400">No login</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <StatusBadge status={emp.status} />
                          </td>
                          <td className="py-2.5 px-3.5 text-right whitespace-nowrap no-print">
                            <div className="inline-flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                icon={<Eye className="w-3.5 h-3.5" />}
                                onClick={() => setViewingEmp(emp)}
                              >
                                View
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                icon={<Pencil className="w-3.5 h-3.5" />}
                                onClick={() => openEditEmployee(emp)}
                              >
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                aria-label={emp.status === 'Active' ? 'Deactivate' : 'Activate'}
                                icon={<Power className="w-3.5 h-3.5 text-slate-500" />}
                                onClick={() => toggleEmployeeStatus(emp.id)}
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={empPagination.page}
              totalPages={empPagination.totalPages}
              totalItems={empPagination.totalItems}
              offset={empPagination.offset}
              onPageChange={empPagination.setPage}
            />
          </div>
        </div>
      )}

      {/* TAB 2: BIRTHDAYS */}
      {tab === 'birthdays' && (
        <div className="space-y-4 print-container">
          <div className="bg-white border border-slate-200 rounded-[6px] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
            <div className="flex items-center gap-2 text-slate-700">
              <Cake className="w-4 h-4 text-[#1E3A8A]" />
              <span>
                Automatic Birthday SMS:{' '}
                <strong className={birthdayRuleEnabled ? 'text-[#15803D]' : 'text-slate-600'}>
                  {birthdayRuleEnabled
                    ? `Auto-Send Active (daily at ${state.generalSettings.autoBirthdaySmsTime})`
                    : 'Disabled'}
                </strong>
                {' · '}Duplicate wishes on the same date are blocked automatically.
              </span>
            </div>
            {state.generalSettings.lastAutoBirthdayRunDate && (
              <span className="inline-flex items-center gap-1 text-[12px] text-[#15803D] tabular-nums">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Last auto-run: {formatDateShort(state.generalSettings.lastAutoBirthdayRunDate)}
              </span>
            )}
          </div>

          {/* Today's Birthdays */}
          <section className="bg-white border border-slate-200 rounded-[6px] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-[#0F172A]">
                Today&apos;s Birthdays ({birthdayData.today.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[12px] font-medium text-slate-600">
                    <th className="py-2.5 px-3.5">Employee Name</th>
                    <th className="py-2.5 px-3">Branch</th>
                    <th className="py-2.5 px-3">Mobile Number</th>
                    <th className="py-2.5 px-3">SMS Status</th>
                    <th className="py-2.5 px-3.5 text-right no-print">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13px]">
                  {bdayTodayPagination.paginatedItems.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-500">
                        No employee birthdays today.
                      </td>
                    </tr>
                  ) : (
                    bdayTodayPagination.paginatedItems.map(({ emp, sentTodayLog }) => (
                      <tr key={emp.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3.5 font-medium text-[#0F172A]">
                          {emp.fullName}
                          <div className="text-[11.5px] text-slate-500">
                            {emp.employeeCode} · {emp.designation}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">{getBranchName(emp.branchId)}</td>
                        <td className="py-2.5 px-3 font-mono-num text-slate-700">{emp.mobile}</td>
                        <td className="py-2.5 px-3">
                          <StatusBadge status={sentTodayLog ? sentTodayLog.status : 'Pending'} />
                        </td>
                        <td className="py-2.5 px-3.5 text-right no-print">
                          <Button
                            size="sm"
                            variant={sentTodayLog ? 'secondary' : 'primary'}
                            disabled={Boolean(
                              sentTodayLog && sentTodayLog.status !== 'Failed (Demo)'
                            )}
                            onClick={() => sendBirthdaySms(emp.id)}
                          >
                            {sentTodayLog && sentTodayLog.status !== 'Failed (Demo)'
                              ? 'Sent Today'
                              : 'Send Birthday SMS'}
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={bdayTodayPagination.page}
              totalPages={bdayTodayPagination.totalPages}
              totalItems={bdayTodayPagination.totalItems}
              offset={bdayTodayPagination.offset}
              onPageChange={bdayTodayPagination.setPage}
            />
          </section>

          {/* Upcoming Birthdays */}
          <section className="bg-white border border-slate-200 rounded-[6px] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h2 className="text-[14px] font-semibold text-[#0F172A]">
                Upcoming Birthdays (Next 30 Days)
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[12px] font-medium text-slate-600">
                    <th className="py-2.5 px-3.5">Employee Name</th>
                    <th className="py-2.5 px-3">Branch</th>
                    <th className="py-2.5 px-3">Mobile Number</th>
                    <th className="py-2.5 px-3">Birthday Date</th>
                    <th className="py-2.5 px-3.5 text-right">Countdown</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13px]">
                  {bdayUpcomingPagination.paginatedItems.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-500">
                        No upcoming birthdays in the next 30 days.
                      </td>
                    </tr>
                  ) : (
                    bdayUpcomingPagination.paginatedItems.map(({ emp, daysUntil }) => (
                      <tr key={emp.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3.5 font-medium text-[#0F172A]">
                          {emp.fullName}
                          <span className="ml-1.5 text-[11px] font-mono-num text-slate-500">
                            {emp.employeeCode}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">{getBranchName(emp.branchId)}</td>
                        <td className="py-2.5 px-3 font-mono-num text-slate-700">{emp.mobile}</td>
                        <td className="py-2.5 px-3 tabular-nums">
                          {formatBirthdayDisplay(emp.dateOfBirth)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right text-slate-600 tabular-nums">
                          In {daysUntil} day{daysUntil === 1 ? '' : 's'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={bdayUpcomingPagination.page}
              totalPages={bdayUpcomingPagination.totalPages}
              totalItems={bdayUpcomingPagination.totalItems}
              offset={bdayUpcomingPagination.offset}
              onPageChange={bdayUpcomingPagination.setPage}
            />
          </section>
        </div>
      )}

      {/* TAB 3: DAILY WORK REPORTS */}
      {tab === 'daily' && (
        <div className="space-y-3 print-container">
          <div className="bg-white border border-slate-200 rounded-[6px] p-3 flex flex-wrap items-center gap-2 no-print">
            <DateRangeFilter
              startDate={dailyFrom}
              endDate={dailyTo}
              onStartDateChange={setDailyFrom}
              onEndDateChange={setDailyTo}
            />
            {currentPermissions.viewAllEmployeeReports && (
              <>
                <select
                  aria-label="Filter daily reports by employee"
                  value={dailyEmpFilter}
                  onChange={(e) => setDailyEmpFilter(e.target.value)}
                  className="h-8 px-2 text-[12.5px] bg-white border border-slate-300 rounded-[6px] text-[#0F172A]"
                >
                  <option value="all">All Employees</option>
                  {scopedEmployees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName}
                    </option>
                  ))}
                </select>
                {currentPermissions.viewAllBranches && (
                  <select
                    aria-label="Filter daily reports by branch"
                    value={dailyBranch}
                    onChange={(e) => setDailyBranch(e.target.value)}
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
                <div className="inline-flex items-center bg-slate-100 rounded-[6px] p-0.5 ml-auto">
                  <button
                    type="button"
                    onClick={() => setDailyStatusFilter('submitted')}
                    className={`px-2.5 h-7 text-[12px] font-medium rounded-[4px] ${
                      dailyStatusFilter === 'submitted'
                        ? 'bg-white text-[#0F172A] shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Submitted ({filteredDailyReports.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDailyStatusFilter('missing')}
                    className={`px-2.5 h-7 text-[12px] font-medium rounded-[4px] ${
                      dailyStatusFilter === 'missing'
                        ? 'bg-white text-[#0F172A] shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Missing ({missingDailyStaff.length})
                  </button>
                </div>
              </>
            )}
          </div>

          {dailyStatusFilter === 'missing' && currentPermissions.viewAllEmployeeReports ? (
            <div className="space-y-3">
              {missingDateHoliday.isHoliday && (
                <div className="bg-blue-50/70 border border-blue-200 rounded-[6px] px-4 py-3 flex items-center gap-2.5 text-[13px] text-[#1E3A8A]">
                  <CalendarOff className="w-4 h-4 shrink-0" />
                  <span>
                    <strong>{missingDateHoliday.reason}</strong> ({formatDateShort(missingCheckDate)}
                    ) — Missing daily report alerts are suppressed on holidays.
                  </span>
                </div>
              )}

              <div className="bg-white border border-slate-200 rounded-[6px] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[12px] font-medium text-slate-600">
                        <th className="py-2.5 px-3.5">Employee</th>
                        <th className="py-2.5 px-3">Designation</th>
                        <th className="py-2.5 px-3">Branch</th>
                        <th className="py-2.5 px-3">Mobile</th>
                        <th className="py-2.5 px-3.5">
                          Status ({formatDateShort(missingCheckDate)})
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[13px]">
                      {dailyMissingPagination.paginatedItems.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-[#15803D]">
                            {missingDateHoliday.isHoliday
                              ? 'No daily reports required on holidays.'
                              : 'All employees with compulsory reporting have submitted for this date.'}
                          </td>
                        </tr>
                      ) : (
                        dailyMissingPagination.paginatedItems.map((emp) => (
                          <tr key={emp.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-3.5 font-medium text-[#0F172A]">
                              <span className="text-[11px] font-mono-num text-slate-500 mr-1.5">
                                {emp.employeeCode}
                              </span>
                              {emp.fullName}
                            </td>
                            <td className="py-2.5 px-3 text-slate-700">{emp.designation}</td>
                            <td className="py-2.5 px-3 text-slate-700">
                              {getBranchName(emp.branchId)}
                            </td>
                            <td className="py-2.5 px-3 font-mono-num text-slate-700">
                              {emp.mobile}
                            </td>
                            <td className="py-2.5 px-3.5">
                              <StatusBadge status="Missing" />
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <PaginationBar
                  page={dailyMissingPagination.page}
                  totalPages={dailyMissingPagination.totalPages}
                  totalItems={dailyMissingPagination.totalItems}
                  offset={dailyMissingPagination.offset}
                  onPageChange={dailyMissingPagination.setPage}
                />
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-[6px] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[12px] font-medium text-slate-600">
                      <th className="py-2.5 px-3.5">Date</th>
                      <th className="py-2.5 px-3">Employee</th>
                      <th className="py-2.5 px-3">Branch</th>
                      <th className="py-2.5 px-3">Work Completed</th>
                      <th className="py-2.5 px-3">Work Pending</th>
                      <th className="py-2.5 px-3.5 text-right no-print">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[13px]">
                    {dailySubmittedPagination.paginatedItems.length === 0 ? (
                      <tr>
                        <td colSpan={6}>
                          <EmptyState
                            title="No daily reports for this date range"
                            action={
                              <Button size="sm" variant="primary" onClick={openNewDailyReport}>
                                Submit Daily Report
                              </Button>
                            }
                          />
                        </td>
                      </tr>
                    ) : (
                      dailySubmittedPagination.paginatedItems.map((r) => {
                        const canEdit =
                          currentPermissions.viewAllEmployeeReports ||
                          (r.employeeId === currentEmployee?.id && r.date === todayKey);
                        return (
                          <tr key={r.id} className="hover:bg-slate-50/70 align-top">
                            <td className="py-2.5 px-3.5 text-slate-600 tabular-nums whitespace-nowrap">
                              {formatDateShort(r.date)}
                            </td>
                            <td className="py-2.5 px-3 font-medium text-[#0F172A] whitespace-nowrap">
                              {r.employeeName}
                            </td>
                            <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                              {getBranchName(r.branchId)}
                            </td>
                            <td className="py-2.5 px-3 text-slate-800 max-w-[300px]">
                              <div>{r.workCompleted}</div>
                              {r.remarks && (
                                <div className="text-[11.5px] text-slate-500 mt-0.5">
                                  Note: {r.remarks}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 max-w-[220px]">
                              {r.workPending || '—'}
                            </td>
                            <td className="py-2.5 px-3.5 text-right whitespace-nowrap no-print">
                              {canEdit && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  icon={<Pencil className="w-3.5 h-3.5" />}
                                  onClick={() => openEditDailyReport(r)}
                                >
                                  Edit
                                </Button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                page={dailySubmittedPagination.page}
                totalPages={dailySubmittedPagination.totalPages}
                totalItems={dailySubmittedPagination.totalItems}
                offset={dailySubmittedPagination.offset}
                onPageChange={dailySubmittedPagination.setPage}
              />
            </div>
          )}
        </div>
      )}

      {/* TAB 4: FIELD WORK REPORTS */}
      {tab === 'field' && (
        <div className="space-y-3 print-container">
          <div className="bg-white border border-slate-200 rounded-[6px] p-3 flex flex-wrap items-center gap-2 no-print">
            <SearchInput
              value={fieldSearch}
              onChange={setFieldSearch}
              placeholder="Search client, location, staff"
              className="w-full sm:w-[230px]"
            />
            <DateRangeFilter
              startDate={fieldFrom}
              endDate={fieldTo}
              onStartDateChange={setFieldFrom}
              onEndDateChange={setFieldTo}
            />
            {currentPermissions.viewAllBranches && (
              <select
                aria-label="Filter field reports by branch"
                value={fieldBranch}
                onChange={(e) => setFieldBranch(e.target.value)}
                className="h-8 px-2.5 text-[12.5px] bg-white border border-slate-300 rounded-[6px] text-[#0F172A]"
              >
                <option value="all">All Branches</option>
                {state.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-[6px] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[12px] font-medium text-slate-600">
                    <th className="py-2.5 px-3.5">Date</th>
                    <th className="py-2.5 px-3">Employee</th>
                    <th className="py-2.5 px-3">Customer / Organization</th>
                    <th className="py-2.5 px-3">Location</th>
                    <th className="py-2.5 px-3">Purpose</th>
                    <th className="py-2.5 px-3">Next Follow-up</th>
                    <th className="py-2.5 px-3.5 text-right no-print">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13px]">
                  {fieldPagination.paginatedItems.length === 0 ? (
                    <tr>
                      <td colSpan={7}>
                        <EmptyState
                          title="No field work reports in selected date range"
                          action={
                            <Button size="sm" variant="primary" onClick={openNewFieldReport}>
                              Submit Field Report
                            </Button>
                          }
                        />
                      </td>
                    </tr>
                  ) : (
                    fieldPagination.paginatedItems.map((fr) => (
                      <tr key={fr.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3.5 text-slate-600 tabular-nums whitespace-nowrap">
                          {formatDateShort(fr.date)}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-[#0F172A] whitespace-nowrap">
                          {fr.employeeName}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-[#0F172A]">
                          {fr.customerOrOrg}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">{fr.location}</td>
                        <td className="py-2.5 px-3 text-slate-700 max-w-[200px] truncate">
                          {fr.purpose}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 tabular-nums whitespace-nowrap">
                          {fr.nextFollowUp ? formatDateShort(fr.nextFollowUp) : '—'}
                        </td>
                        <td className="py-2.5 px-3.5 text-right whitespace-nowrap no-print">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              icon={<Eye className="w-3.5 h-3.5" />}
                              onClick={() => setViewingField(fr)}
                            >
                              View
                            </Button>
                            {currentPermissions.deleteRecords && (
                              <Button
                                size="sm"
                                variant="ghost"
                                aria-label="Delete field report"
                                icon={<Trash2 className="w-3.5 h-3.5 text-[#B91C1C]" />}
                                onClick={() => setDeletingFieldId(fr.id)}
                              />
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={fieldPagination.page}
              totalPages={fieldPagination.totalPages}
              totalItems={fieldPagination.totalItems}
              offset={fieldPagination.offset}
              onPageChange={fieldPagination.setPage}
            />
          </div>
        </div>
      )}

      {/* Add / Edit Employee Modal */}
      <Modal
        open={empModalOpen}
        onClose={() => setEmpModalOpen(false)}
        title={editingEmp ? 'Edit Employee Record' : 'Add Employee'}
        maxWidthClass="max-w-xl"
        footer={
          <>
            <Button size="sm" variant="secondary" onClick={() => setEmpModalOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" onClick={handleSaveEmployee}>
              {editingEmp ? 'Save Changes' : 'Add Employee'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSaveEmployee} className="space-y-3">
          {eError && <p className="text-[12.5px] text-[#B91C1C]">{eError}</p>}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Employee Code" required>
              <input
                type="text"
                value={eCode}
                onChange={(e) => setECode(e.target.value)}
                placeholder="EMP-010"
                className={`${inputBaseClass} font-mono-num`}
              />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Full Name" required>
                <input
                  type="text"
                  value={eName}
                  onChange={(e) => setEName(e.target.value)}
                  className={inputBaseClass}
                />
              </Field>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Mobile Number (10-digit Nepal)" required>
              <input
                type="tel"
                maxLength={14}
                value={eMobile}
                onChange={(e) => setEMobile(e.target.value)}
                placeholder="98XXXXXXXX"
                className={`${inputBaseClass} font-mono-num`}
              />
            </Field>
            <Field label="Email (optional)">
              <input
                type="email"
                value={eEmail}
                onChange={(e) => {
                  setEEmail(e.target.value);
                  if (!eLoginEmail) setELoginEmail(e.target.value);
                }}
                placeholder="name@company.com.np"
                className={inputBaseClass}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Designation" required>
              <input
                type="text"
                value={eDesignation}
                onChange={(e) => setEDesignation(e.target.value)}
                placeholder="e.g., Field Sales Executive"
                className={inputBaseClass}
              />
            </Field>
            <Field label="Department (optional)">
              <input
                type="text"
                value={eDepartment}
                onChange={(e) => setEDepartment(e.target.value)}
                placeholder="e.g., Sales, Front Desk"
                className={inputBaseClass}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Branch" required>
              <select
                value={eBranch}
                disabled={!currentPermissions.viewAllBranches}
                onChange={(e) => setEBranch(e.target.value)}
                className={inputBaseClass}
              >
                {state.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Address (optional)">
              <input
                type="text"
                value={eAddress}
                onChange={(e) => setEAddress(e.target.value)}
                placeholder="Ward, City"
                className={inputBaseClass}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Date of Joining" required>
              <input
                type="date"
                value={eJoining}
                onChange={(e) => setEJoining(e.target.value)}
                className={inputBaseClass}
              />
            </Field>
            <Field label="Date of Birth" required>
              <input
                type="date"
                value={eDob}
                onChange={(e) => setEDob(e.target.value)}
                className={inputBaseClass}
              />
            </Field>
          </div>

          {/* Compulsory Daily Report Toggle */}
          <label className="flex items-start gap-2.5 p-3 rounded-[6px] border border-slate-200 bg-slate-50/70 cursor-pointer">
            <input
              type="checkbox"
              checked={eDailyRequired}
              onChange={(e) => setEDailyRequired(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-[#1E3A8A] focus:ring-[#1E3A8A]"
            />
            <div>
              <div className="text-[13px] font-medium text-[#0F172A]">
                Daily work report is compulsory for this employee
              </div>
              <div className="text-[11.5px] text-slate-600">
                Missing daily reports on working days trigger alerts. Alerts pause automatically on
                holidays.
              </div>
            </div>
          </label>

          {/* Portal Login Linking */}
          <div className="border-t border-slate-200 pt-3 space-y-2.5">
            <div className="text-[12.5px] font-semibold text-[#0F172A]">
              Portal Login Access (for report submission)
            </div>
            <div className="inline-flex items-center bg-slate-100 rounded-[6px] p-0.5">
              {(
                [
                  { id: 'none', label: 'No Login' },
                  { id: 'existing', label: 'Link Existing User' },
                  { id: 'create', label: 'Create Login User' },
                ] as { id: LoginLinkMode; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setELoginMode(opt.id)}
                  className={`px-2.5 h-7 text-[12px] font-medium rounded-[4px] ${
                    eLoginMode === opt.id
                      ? 'bg-white text-[#0F172A] shadow-xs'
                      : 'text-slate-600 hover:text-[#0F172A]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {eLoginMode === 'existing' && (
              <Field label="Select User Account" required>
                <select
                  value={eExistingUserId}
                  onChange={(e) => setEExistingUserId(e.target.value)}
                  className={inputBaseClass}
                >
                  <option value="">Choose unlinked user...</option>
                  {linkableUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} — {u.email} ({u.role})
                    </option>
                  ))}
                </select>
              </Field>
            )}

            {eLoginMode === 'create' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Login Email" required>
                  <input
                    type="email"
                    value={eLoginEmail}
                    onChange={(e) => setELoginEmail(e.target.value)}
                    placeholder="staff@company.com.np"
                    className={inputBaseClass}
                  />
                </Field>
                <Field label="Portal Role" required>
                  <select
                    value={eLoginRole}
                    disabled={!currentPermissions.manageUsersAndSettings}
                    onChange={(e) => setELoginRole(e.target.value as UserRole)}
                    className={inputBaseClass}
                  >
                    <option value="Employee">Employee (Report Submission)</option>
                    {currentPermissions.manageUsersAndSettings && (
                      <>
                        <option value="Branch Admin">Branch Admin</option>
                        <option value="Organization Admin">Organization Admin</option>
                      </>
                    )}
                  </select>
                </Field>
              </div>
            )}
          </div>
        </form>
      </Modal>

      {/* View Employee Profile Modal */}
      <Modal
        open={Boolean(viewingEmp)}
        onClose={() => setViewingEmp(null)}
        title={viewingEmp ? `${viewingEmp.fullName} (${viewingEmp.employeeCode})` : 'Employee Profile'}
        subtitle={
          viewingEmp
            ? `${viewingEmp.designation}${viewingEmp.department ? ` · ${viewingEmp.department}` : ''}`
            : undefined
        }
        footer={
          <Button size="sm" variant="secondary" onClick={() => setViewingEmp(null)}>
            Close
          </Button>
        }
      >
        {viewingEmp && (
          <div className="grid grid-cols-2 gap-3 text-[13px]">
            <div>
              <div className="text-[11.5px] text-slate-500">Mobile Number</div>
              <div className="font-mono-num font-medium">{viewingEmp.mobile}</div>
            </div>
            <div>
              <div className="text-[11.5px] text-slate-500">Email</div>
              <div>{viewingEmp.email || '—'}</div>
            </div>
            <div>
              <div className="text-[11.5px] text-slate-500">Branch</div>
              <div>{getBranchName(viewingEmp.branchId)}</div>
            </div>
            <div>
              <div className="text-[11.5px] text-slate-500">Status</div>
              <div className="mt-0.5">
                <StatusBadge status={viewingEmp.status} />
              </div>
            </div>
            <div>
              <div className="text-[11.5px] text-slate-500">Daily Work Report</div>
              <div className="mt-0.5">
                <StatusBadge status={viewingEmp.dailyReportRequired ? 'Required' : 'Optional'} />
              </div>
            </div>
            <div>
              <div className="text-[11.5px] text-slate-500">Linked Portal Login</div>
              <div>
                {(() => {
                  const u = getLinkedUser(viewingEmp);
                  return u ? `${u.email} (${u.role})` : 'Not linked';
                })()}
              </div>
            </div>
            <div>
              <div className="text-[11.5px] text-slate-500">Date of Joining</div>
              <div className="tabular-nums">{formatDateShort(viewingEmp.dateOfJoining)}</div>
            </div>
            <div>
              <div className="text-[11.5px] text-slate-500">Date of Birth</div>
              <div className="tabular-nums">{formatDateShort(viewingEmp.dateOfBirth)}</div>
            </div>
            {viewingEmp.address && (
              <div className="col-span-2">
                <div className="text-[11.5px] text-slate-500">Address</div>
                <div>{viewingEmp.address}</div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Submit / Edit Daily Report Drawer */}
      <Drawer
        open={dailyDrawerOpen}
        onClose={() => setDailyDrawerOpen(false)}
        title={editingDaily ? 'Edit Daily Work Report' : 'Submit Daily Work Report'}
        footer={
          <>
            <Button size="sm" variant="secondary" onClick={() => setDailyDrawerOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" onClick={handleSaveDailyReport}>
              {editingDaily ? 'Save Changes' : 'Submit Report'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSaveDailyReport} className="space-y-3">
          {drError && <p className="text-[12.5px] text-[#B91C1C]">{drError}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Date" required>
              <input
                type="date"
                value={drDate}
                onChange={(e) => setDrDate(e.target.value)}
                className={inputBaseClass}
              />
            </Field>
            <Field label="Employee" required>
              <select
                value={drEmployeeId}
                disabled={Boolean(editingDaily) || !currentPermissions.viewAllEmployeeReports}
                onChange={(e) => setDrEmployeeId(e.target.value)}
                className={inputBaseClass}
              >
                {scopedEmployees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Work Completed" required>
            <textarea
              rows={4}
              value={drCompleted}
              onChange={(e) => setDrCompleted(e.target.value)}
              placeholder="Summarize key tasks completed today"
              className={textareaBaseClass}
            />
          </Field>
          <Field label="Work Pending">
            <textarea
              rows={3}
              value={drPending}
              onChange={(e) => setDrPending(e.target.value)}
              placeholder="Tasks carried forward to next working day"
              className={textareaBaseClass}
            />
          </Field>
          <Field label="Remarks (optional)">
            <input
              type="text"
              value={drRemarks}
              onChange={(e) => setDrRemarks(e.target.value)}
              className={inputBaseClass}
            />
          </Field>
        </form>
      </Drawer>

      {/* Submit Field Report Drawer */}
      <Drawer
        open={fieldDrawerOpen}
        onClose={() => setFieldDrawerOpen(false)}
        title="Submit Field Work Report"
        footer={
          <>
            <Button size="sm" variant="secondary" onClick={() => setFieldDrawerOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" onClick={handleSaveFieldReport}>
              Submit Report
            </Button>
          </>
        }
      >
        <form onSubmit={handleSaveFieldReport} className="space-y-3">
          {frError && <p className="text-[12.5px] text-[#B91C1C]">{frError}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Date" required>
              <input
                type="date"
                value={frDate}
                onChange={(e) => setFrDate(e.target.value)}
                className={inputBaseClass}
              />
            </Field>
            <Field label="Employee" required>
              <select
                value={frEmployeeId}
                disabled={!currentPermissions.viewAllEmployeeReports}
                onChange={(e) => setFrEmployeeId(e.target.value)}
                className={inputBaseClass}
              >
                {scopedEmployees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Customer / Organization" required>
            <input
              type="text"
              value={frCustomer}
              onChange={(e) => setFrCustomer(e.target.value)}
              className={inputBaseClass}
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Location" required>
              <input
                type="text"
                value={frLocation}
                onChange={(e) => setFrLocation(e.target.value)}
                placeholder="Area or city"
                className={inputBaseClass}
              />
            </Field>
            <Field label="Purpose of Visit" required>
              <input
                type="text"
                value={frPurpose}
                onChange={(e) => setFrPurpose(e.target.value)}
                placeholder="e.g., Payment collection, Demo"
                className={inputBaseClass}
              />
            </Field>
          </div>
          <Field label="Work Details" required>
            <textarea
              rows={3}
              value={frDetails}
              onChange={(e) => setFrDetails(e.target.value)}
              className={textareaBaseClass}
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Outcome">
              <input
                type="text"
                value={frOutcome}
                onChange={(e) => setFrOutcome(e.target.value)}
                placeholder="Result or next step"
                className={inputBaseClass}
              />
            </Field>
            <Field label="Next Follow-up Date">
              <input
                type="date"
                value={frFollowUp}
                onChange={(e) => setFrFollowUp(e.target.value)}
                className={inputBaseClass}
              />
            </Field>
          </div>
        </form>
      </Drawer>

      {/* View Field Report Modal */}
      <Modal
        open={Boolean(viewingField)}
        onClose={() => setViewingField(null)}
        title={viewingField?.customerOrOrg ?? 'Field Work Report'}
        subtitle={
          viewingField
            ? `${viewingField.employeeName} · ${formatDateShort(viewingField.date)}`
            : undefined
        }
        footer={
          <Button size="sm" variant="secondary" onClick={() => setViewingField(null)}>
            Close
          </Button>
        }
      >
        {viewingField && (
          <div className="space-y-3 text-[13px]">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-[11.5px] text-slate-500">Location</div>
                <div className="font-medium">{viewingField.location}</div>
              </div>
              <div>
                <div className="text-[11.5px] text-slate-500">Branch</div>
                <div>{getBranchName(viewingField.branchId)}</div>
              </div>
              <div>
                <div className="text-[11.5px] text-slate-500">Purpose</div>
                <div>{viewingField.purpose}</div>
              </div>
              <div>
                <div className="text-[11.5px] text-slate-500">Next Follow-up</div>
                <div className="tabular-nums">
                  {viewingField.nextFollowUp ? formatDateShort(viewingField.nextFollowUp) : '—'}
                </div>
              </div>
            </div>
            <div>
              <div className="text-[11.5px] text-slate-500">Work Details</div>
              <p className="mt-0.5 text-slate-800 whitespace-pre-wrap">{viewingField.workDetails}</p>
            </div>
            <div>
              <div className="text-[11.5px] text-slate-500">Outcome</div>
              <p className="mt-0.5 text-slate-800">{viewingField.outcome}</p>
            </div>
            <div className="text-[11.5px] text-slate-500 pt-1 border-t border-slate-100">
              Submitted: {formatDateTimeShort(viewingField.submittedAt)}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingFieldId)}
        title="Delete Field Work Report"
        message="This will permanently remove the selected field report. Continue?"
        confirmLabel="Delete"
        variant="danger"
        onConfirm={() => {
          if (deletingFieldId) deleteFieldReport(deletingFieldId);
          setDeletingFieldId(null);
        }}
        onCancel={() => setDeletingFieldId(null)}
      />
    </div>
  );
};
