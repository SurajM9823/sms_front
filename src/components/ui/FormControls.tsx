import React from 'react';
import { Search } from 'lucide-react';

export const inputBaseClass =
  'mt-1 w-full h-10 px-3 text-[13px] text-[#0F172A] bg-white border border-slate-300 rounded-[4px] placeholder:text-slate-400 focus:outline-none focus:border-[#0e6b6e] focus:ring-2 focus:ring-[#0e6b6e]/15 disabled:bg-slate-50 disabled:text-slate-500';

export const textareaBaseClass =
  'mt-1 w-full px-3 py-2 text-[13px] text-[#0F172A] bg-white border border-slate-300 rounded-[4px] placeholder:text-slate-400 focus:outline-none focus:border-[#0e6b6e] focus:ring-2 focus:ring-[#0e6b6e]/15 disabled:bg-slate-50 disabled:text-slate-500';

interface FieldProps {
  label: string;
  required?: boolean;
  error?: string;
  children: React.ReactNode;
  className?: string;
}

export const Field: React.FC<FieldProps> = ({
  label,
  required,
  error,
  children,
  className = '',
}) => {
  return (
    <div className={className}>
      <div className="flex items-center justify-between mb-1">
        <label className="text-[12.5px] font-medium text-[#0F172A]">
          {label}
          {required && <span className="text-[#B91C1C] ml-0.5">*</span>}
        </label>
        {error && <span className="text-[11.5px] text-[#B91C1C]">{error}</span>}
      </div>
      {children}
    </div>
  );
};

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
}

export const SearchInput: React.FC<SearchInputProps> = ({
  value,
  onChange,
  placeholder,
  className = '',
}) => {
  return (
    <div className={`relative ${className}`}>
      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full h-8 pl-8 pr-2.5 text-[12.5px] text-[#0F172A] bg-white border border-slate-300 rounded-[6px] placeholder:text-slate-400 focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/15"
      />
    </div>
  );
};

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  ariaLabel: string;
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  onChange,
  disabled = false,
  ariaLabel,
}) => {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A]/40 disabled:opacity-50 ${
        checked
          ? 'bg-[#1E3A8A] border-[#1E3A8A]'
          : 'bg-slate-200 border-slate-300'
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transform transition-transform ${
          checked ? 'translate-x-4' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
};
