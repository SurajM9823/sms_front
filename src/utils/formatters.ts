import { GeneralSettings } from '../types';

export function formatNPR(amount: number): string {
  const rounded = Math.round(amount);
  return `NPR ${rounded.toLocaleString('en-IN')}`;
}

export function toDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftDate(daysOffset: number, baseDate: Date = new Date()): Date {
  const d = new Date(baseDate);
  d.setDate(d.getDate() + daysOffset);
  return d;
}

export function formatDateShort(isoOrDate: string): string {
  if (!isoOrDate) return '—';
  const d = isoOrDate.includes('T') ? new Date(isoOrDate) : new Date(`${isoOrDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTimeShort(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const datePart = d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timePart = d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${datePart}, ${timePart}`;
}

export function formatTimeOnly(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatBirthdayDisplay(dob: string): string {
  if (!dob) return '—';
  const parts = dob.split('-');
  if (parts.length !== 3) return dob;
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const sample = new Date(2024, monthIdx, day);
  return sample.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
}

export function getDaysUntilBirthday(dob: string, today: Date = new Date()): number {
  const parts = dob.split('-');
  if (parts.length !== 3) return 999;
  const month = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  let nextBday = new Date(today.getFullYear(), month, day);
  if (nextBday < startOfToday) {
    nextBday = new Date(today.getFullYear() + 1, month, day);
  }
  const diffMs = nextBday.getTime() - startOfToday.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export const DAY_OF_WEEK_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export const CANONICAL_WEEKDAYS = [
  { code: 'sun', label: 'Sunday' },
  { code: 'mon', label: 'Monday' },
  { code: 'tue', label: 'Tuesday' },
  { code: 'wed', label: 'Wednesday' },
  { code: 'thu', label: 'Thursday' },
  { code: 'fri', label: 'Friday' },
  { code: 'sat', label: 'Saturday' },
] as const;

export function legacyWeekdayToCanonical(day: number): ('sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat')[] {
  if (!Number.isInteger(day) || day < 0 || day > 6) return [];
  return [CANONICAL_WEEKDAYS[day].code];
}

export function getHolidayInfo(
  dateKey: string,
  settings: Pick<GeneralSettings, 'weeklyHolidayDay' | 'customHolidays'>
): { isHoliday: boolean; reason?: string } {
  if (!dateKey) return { isHoliday: false };
  const normalized = dateKey.includes('T') ? dateKey.slice(0, 10) : dateKey;
  const custom = settings.customHolidays.find((h) => h.date === normalized);
  if (custom) {
    return { isHoliday: true, reason: `Holiday: ${custom.name}` };
  }
  const d = new Date(`${normalized}T00:00:00`);
  if (!Number.isNaN(d.getTime()) && settings.weeklyHolidayDay >= 0 && d.getDay() === settings.weeklyHolidayDay) {
    return {
      isHoliday: true,
      reason: `Weekly Holiday (${DAY_OF_WEEK_NAMES[settings.weeklyHolidayDay]})`,
    };
  }
  return { isHoliday: false };
}

/**
 * Validates a 10-digit Nepal mobile number (98XXXXXXXX, 97XXXXXXXX, 96XXXXXXXX).
 * Strips spaces, dashes, and optional +977/977 prefix before checking.
 */
export function normalizeNepalMobile(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('977') && digits.length === 13) {
    digits = digits.slice(3);
  }
  return digits;
}

export function validateNepalMobile(
  raw: string,
  options?: { required?: boolean }
): { valid: boolean; normalized: string; error?: string } {
  const required = options?.required ?? true;
  const trimmed = raw.trim();
  if (!trimmed) {
    return required
      ? { valid: false, normalized: '', error: 'Mobile number is required.' }
      : { valid: true, normalized: '' };
  }
  const normalized = normalizeNepalMobile(trimmed);
  if (!/^(98|97|96)\d{8}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Enter a valid 10-digit Nepal mobile number (98/97/96XXXXXXXX).',
    };
  }
  return { valid: true, normalized };
}

/**
 * Validates Nepal branch/company contact numbers (either 10-digit mobile or Nepal landline like 01-4248910).
 */
export function validateNepalContact(
  raw: string,
  options?: { required?: boolean }
): { valid: boolean; normalized: string; error?: string } {
  const required = options?.required ?? true;
  const trimmed = raw.trim();
  if (!trimmed) {
    return required
      ? { valid: false, normalized: '', error: 'Contact number is required.' }
      : { valid: true, normalized: '' };
  }
  const digits = trimmed.replace(/\D/g, '');
  const mobileCheck = validateNepalMobile(trimmed, { required: true });
  if (mobileCheck.valid) {
    return { valid: true, normalized: mobileCheck.normalized };
  }
  // Landline formats: 01-XXXXXXX (9 digits), 061-XXXXXX (9 digits), or with +977 prefix
  const stripped = digits.startsWith('977') && digits.length >= 11 ? digits.slice(3) : digits;
  if (/^0\d{8,9}$/.test(stripped) || /^[1-9]\d{6,8}$/.test(stripped)) {
    return { valid: true, normalized: trimmed };
  }
  return {
    valid: false,
    normalized: trimmed,
    error: 'Enter a valid 10-digit Nepal mobile (98/97/96XXXXXXXX) or landline (01-XXXXXXX).',
  };
}

export const SMS_VARIABLES = [
  '{recipient_name}',
  '{customer_name}',
  '{employee_name}',
  '{company_name}',
  '{branch_name}',
  '{date}',
  '{amount}',
  '{reference_number}',
] as const;

export function renderSmsTemplate(
  template: string,
  values: {
    recipient_name?: string;
    customer_name?: string;
    employee_name?: string;
    company_name?: string;
    branch_name?: string;
    date?: string;
    amount?: string;
    reference_number?: string;
  }
): string {
  let result = template;
  const resolvedRecipient =
    values.recipient_name ?? values.customer_name ?? values.employee_name ?? 'Aarav Shrestha';
  const map: Record<string, string> = {
    '{recipient_name}': resolvedRecipient,
    '{customer_name}': values.customer_name ?? resolvedRecipient,
    '{employee_name}': values.employee_name ?? values.recipient_name ?? 'Sunita Gurung',
    '{company_name}': values.company_name ?? 'Everest Trade & Distribution',
    '{branch_name}': values.branch_name ?? 'Kathmandu Main',
    '{date}': values.date ?? formatDateShort(toDateKey()),
    '{amount}': values.amount ?? 'NPR 24,500',
    '{reference_number}': values.reference_number ?? 'SL-2026-0142',
  };
  for (const [token, val] of Object.entries(map)) {
    result = result.split(token).join(val);
  }
  return result;
}

export function exportToCsv(
  filename: string,
  headers: string[],
  rows: (string | number | undefined)[][]
): void {
  const escapeCell = (cell: string | number | undefined): string => {
    const str = cell === undefined || cell === null ? '' : String(cell);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvLines = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function isWithinDateRange(dateStr: string, fromDate?: string, toDate?: string): boolean {
  if (!dateStr) return false;
  const normalized = dateStr.includes('T') ? dateStr.slice(0, 10) : dateStr;
  if (fromDate && normalized < fromDate) return false;
  if (toDate && normalized > toDate) return false;
  return true;
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}
