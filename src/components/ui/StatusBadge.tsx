import React from 'react';
import { CheckCircle2, Clock, XCircle, MinusCircle, AlertTriangle, BellRing } from 'lucide-react';

interface StatusBadgeProps {
  status: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  const normalized = status.toLowerCase();

  if (
    normalized.includes('delivered') ||
    normalized.includes('sent') ||
    normalized === 'active' ||
    normalized === 'enabled' ||
    normalized === 'submitted' ||
    normalized === 'closed' ||
    normalized === 'followed up' ||
    normalized === 'resolved'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#15803D] whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }

  if (normalized.includes('failed') || normalized === 'missing' || normalized === 'error') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#B91C1C] whitespace-nowrap">
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }

  if (normalized === 'open' || normalized === 'inquiry') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#1E3A8A] whitespace-nowrap">
        <BellRing className="w-3.5 h-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }

  if (
    normalized.includes('pending') ||
    normalized.includes('due') ||
    normalized.includes('warning') ||
    normalized === 'required'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#B45309] whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }

  if (
    normalized === 'inactive' ||
    normalized === 'disabled' ||
    normalized === 'skipped' ||
    normalized === 'optional'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-slate-500 whitespace-nowrap">
        <MinusCircle className="w-3.5 h-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-slate-700 whitespace-nowrap">
      <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-slate-400" />
      <span>{status}</span>
    </span>
  );
};
