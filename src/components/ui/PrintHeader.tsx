import React from 'react';
import { useApp } from '../../context/AppContext';
import { formatDateTimeShort } from '../../utils/formatters';

interface PrintHeaderProps {
  title: string;
  subtitle?: string;
}

export const PrintHeader: React.FC<PrintHeaderProps> = ({ title, subtitle }) => {
  const { state } = useApp();

  return (
    <div className="hidden print-only mb-4 pb-2.5 border-b border-slate-300">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-[16px] font-bold text-[#0F172A]">{state.company.name}</div>
          <div className="text-[11.5px] text-slate-600">
            {state.company.address}
            {state.company.contactNumber ? ` · ${state.company.contactNumber}` : ''}
          </div>
        </div>
        <div className="text-right text-[11.5px] text-slate-600">
          <div className="font-semibold text-[#0F172A] text-[13px]">{title}</div>
          {subtitle && <div>{subtitle}</div>}
          <div>Printed: {formatDateTimeShort(new Date().toISOString())}</div>
        </div>
      </div>
    </div>
  );
};
