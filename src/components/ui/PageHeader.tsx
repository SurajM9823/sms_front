import React from 'react';

interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({ title, description, actions }) => {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
      <div className="min-w-0">
        <h1 className="text-[19px] font-semibold text-[#0F172A] tracking-[-0.015em] leading-tight">
          {title}
        </h1>
        {description && (
          <p className="text-[12.5px] text-slate-600 mt-0.5 leading-snug">{description}</p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0 flex-wrap">{actions}</div>}
    </div>
  );
};
