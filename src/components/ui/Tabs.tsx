import React from 'react';

export interface TabOption {
  id: string;
  label: string;
  count?: number;
}

interface TabsProps {
  tabs: TabOption[];
  activeTab: string;
  onChange: (id: string) => void;
  className?: string;
}

export const Tabs: React.FC<TabsProps> = ({ tabs, activeTab, onChange, className = '' }) => {
  return (
    <div
      role="tablist"
      className={`flex items-center gap-1 border-b border-slate-200 overflow-x-auto ${className}`}
    >
      {tabs.map((tab) => {
        const active = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={`relative px-3.5 py-2 text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors border-b-2 -mb-px ${
              active
                ? 'border-[#1E3A8A] text-[#1E3A8A]'
                : 'border-transparent text-slate-600 hover:text-[#0F172A] hover:border-slate-300'
            }`}
          >
            <span>{tab.label}</span>
            {typeof tab.count === 'number' && (
              <span
                className={`ml-1.5 text-[11.5px] tabular-nums ${
                  active ? 'text-[#1E3A8A]' : 'text-slate-400'
                }`}
              >
                ({tab.count})
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
