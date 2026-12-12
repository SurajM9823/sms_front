import React, {useEffect, useId, useMemo, useRef, useState} from 'react';
import {Check, Search, X} from 'lucide-react';

export interface SearchSelectOption {
  id: string | number;
  name: string;
  detail?: string;
}

export function SearchSelect({label, value, options, onChange, onSearchChange, placeholder, required = false, disabled = false}: {
  label: string;
  value: string;
  options: SearchSelectOption[];
  onChange: (value: string) => void;
  onSearchChange?: (query: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
}) {
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const selected = options.find(option => String(option.id) === value);
  const matches = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return options.filter(option => !term ||
      `${option.name} ${option.detail || ''}`.toLocaleLowerCase().includes(term)).slice(0, 40);
  }, [options, query]);

  useEffect(() => {
    if (selected) setQuery(selected.name);
    else if (!value && !open) setQuery('');
  }, [open, selected?.id, selected?.name, value]);

  useEffect(() => {
    inputRef.current?.setCustomValidity(required && !value ? `Select ${label.toLowerCase()}.` : '');
  }, [label, required, value]);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  function updateQuery(next: string) {
    setQuery(next);
    setOpen(true);
    onSearchChange?.(next);
    if (selected && next !== selected.name) onChange('');
  }

  return <div ref={rootRef} className="relative min-w-0">
    <label htmlFor={id} className="block text-[12.5px] font-medium text-slate-700">
      {label}{required && <span className="ml-0.5 text-red-500">*</span>}
    </label>
    <div className="relative mt-1">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
      <input
        ref={inputRef}
        id={id}
        aria-label={label}
        aria-autocomplete="list"
        aria-controls={`${id}-options`}
        aria-expanded={open}
        autoComplete="off"
        required={required}
        disabled={disabled}
        value={query}
        placeholder={placeholder || `Search ${label.toLowerCase()}...`}
        onFocus={() => setOpen(true)}
        onChange={event => updateQuery(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Escape') setOpen(false);
          if (event.key === 'Enter' && open && matches.length === 1) {
            event.preventDefault();
            onChange(String(matches[0].id));
            setQuery(matches[0].name);
            setOpen(false);
          }
        }}
        className="h-9 w-full rounded-[4px] border border-slate-300 bg-white py-2 pl-8 pr-8 text-sm text-slate-900 outline-none focus:border-[#0e6b6e] focus:ring-2 focus:ring-[#0e6b6e]/20 disabled:bg-slate-50"
      />
      {value && <button type="button" aria-label={`Clear ${label}`} disabled={disabled} onClick={() => {
        onChange('');
        setQuery('');
        onSearchChange?.('');
        setOpen(true);
        inputRef.current?.focus();
      }} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 disabled:opacity-50">
        <X className="h-3.5 w-3.5" />
      </button>}
    </div>
    {open && <div id={`${id}-options`} role="listbox" aria-label={`${label} options`} className="absolute z-40 mt-1 max-h-60 w-full overflow-y-auto rounded-md border border-slate-200 bg-white py-1 shadow-lg">
      {matches.length ? matches.map(option => <button
        key={option.id}
        type="button"
        role="option"
        aria-selected={String(option.id) === value}
        onClick={() => {
          onChange(String(option.id));
          setQuery(option.name);
          setOpen(false);
        }}
        className="flex w-full items-start justify-between gap-2 px-3 py-2 text-left hover:bg-slate-50"
      >
        <span className="min-w-0">
          <span className="block truncate text-sm text-slate-800">{option.name}</span>
          {option.detail && <span className="mt-0.5 block truncate text-xs text-slate-500">{option.detail}</span>}
        </span>
        {String(option.id) === value && <Check className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />}
      </button>) : <p className="px-3 py-2 text-sm text-slate-500">No matching {label.toLowerCase()}.</p>}
    </div>}
  </div>;
}
