import React from 'react';
import { toDateKey } from '../../utils/formatters';

interface DateRangeFilterProps {
  startDate: string;
  endDate: string;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
  className?: string;
}

export const DateRangeFilter: React.FC<DateRangeFilterProps> = ({
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
  className = '',
}) => {
  const today = toDateKey();
  const isNotToday = startDate !== today || endDate !== today;

  return (
    <div className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
      <div className="inline-flex items-center gap-1.5">
        <span className="text-[11.5px] font-medium text-slate-500">From</span>
        <input
          type="date"
          aria-label="Start date"
          value={startDate}
          onChange={(e) => {
            const val = e.target.value;
            onStartDateChange(val);
            if (val && endDate && val > endDate) {
              onEndDateChange(val);
            }
          }}
          className="h-8 px-2 text-[12.5px] bg-white border border-slate-300 rounded-[6px] text-[#0F172A] tabular-nums focus:outline-none focus:border-[#1E3A8A]"
        />
      </div>
      <div className="inline-flex items-center gap-1.5">
        <span className="text-[11.5px] font-medium text-slate-500">To</span>
        <input
          type="date"
          aria-label="End date"
          value={endDate}
          min={startDate || undefined}
          onChange={(e) => onEndDateChange(e.target.value)}
          className="h-8 px-2 text-[12.5px] bg-white border border-slate-300 rounded-[6px] text-[#0F172A] tabular-nums focus:outline-none focus:border-[#1E3A8A]"
        />
      </div>
      {isNotToday && (
        <button
          type="button"
          onClick={() => {
            onStartDateChange(today);
            onEndDateChange(today);
          }}
          className="h-8 px-2 text-[11.5px] font-medium text-[#1E3A8A] hover:bg-slate-100 rounded-[6px]"
        >
          Today
        </button>
      )}
    </div>
  );
};
