import React from 'react';
import { RotateCcw } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { Catalog, statuses } from './ProjectForm';
import { Button } from './ui/Button';

export const emptyFilters = {
  search: '',
  branch: '',
  status: '',
  type: '',
  stage: '',
  assigned_employee: '',
  from: '',
  to: '',
};

const selectClass =
  'h-8 rounded-[4px] border border-slate-300 bg-white px-2.5 text-[12.5px] text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0e6b6e]/20 focus:border-[#0e6b6e] min-w-[130px] flex-1';
const dateClass =
  'h-8 rounded-[4px] border border-slate-300 bg-white px-2.5 text-[12.5px] text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0e6b6e]/20 focus:border-[#0e6b6e]';

export function ProjectFilters({
  value: f,
  onChange: set,
  catalog,
  actions,
  summary,
}: {
  value: typeof emptyFilters;
  onChange: (f: typeof emptyFilters) => void;
  catalog: Catalog;
  actions?: React.ReactNode;
  summary?: React.ReactNode;
}) {
  const w = useWorkspace();

  const dropdowns = [
    { key: 'branch', label: 'Branch', options: w.data?.branches || [] },
    { key: 'status', label: 'Status', options: statuses.map((x) => ({ id: x, name: x })) },
    { key: 'type', label: 'Project type', options: catalog.types.map((x) => ({ id: x.name, name: x.name })) },
    { key: 'stage', label: 'Phase', options: catalog.stages.map((x) => ({ id: x.name, name: x.name })) },
    { key: 'assigned_employee', label: 'Assigned employee', options: w.data?.employees || [] },
  ] as const;

  return (
    <div className="bg-white border border-slate-200 rounded-[6px] p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
        <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700"><span className="font-medium text-slate-600">Search:</span><input aria-label="Search projects" type="search" className={selectClass} value={f.search} onChange={e=>set({...f,search:e.target.value})} placeholder="Project, customer, item or form answer"/></label>
        {dropdowns.map(({ key, label, options }) => (
          <label key={key} className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
            <span className="whitespace-nowrap font-medium text-slate-600">{label}:</span>
            <select
              aria-label={label}
              className={selectClass}
              value={f[key]}
              onChange={(e) => set({ ...f, [key]: e.target.value })}
            >
              <option value="">All</option>
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
        ))}

        <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
          <span className="whitespace-nowrap font-medium text-slate-600">Created from:</span>
          <input
            aria-label="Created from"
            type="date"
            className={dateClass}
            value={f.from}
            onChange={(e) => set({ ...f, from: e.target.value })}
          />
        </label>

        <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-700">
          <span className="whitespace-nowrap font-medium text-slate-600">Created to:</span>
          <input
            aria-label="Created to"
            type="date"
            className={dateClass}
            value={f.to}
            onChange={(e) => set({ ...f, to: e.target.value })}
          />
        </label>

        <div className="inline-flex items-center gap-2 ml-auto">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => set({ ...emptyFilters })}
            className="!bg-slate-600 !text-white !border-slate-600 hover:!bg-slate-700"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Clear
          </Button>
          {actions}
        </div>
      </div>

      {summary && (
        <div className="border border-slate-200 rounded-[4px] bg-slate-50/70 px-3.5 py-2 text-[12.5px] text-slate-700 flex flex-wrap items-center gap-x-5 gap-y-1">
          {summary}
        </div>
      )}
    </div>
  );
}
