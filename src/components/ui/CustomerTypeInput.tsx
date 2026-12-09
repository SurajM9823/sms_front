import React, {useEffect, useId, useRef, useState} from 'react';
import {ChevronDown} from 'lucide-react';
import {inputBaseClass} from './FormControls';
import {message} from '../WorkspaceUI';

export function CustomerTypeInput({value, options, onChange, onCreate}: {
  value: string; options: string[]; onChange: (value: string) => void;
  onCreate: (name: string) => Promise<string>;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(value);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  useEffect(() => {if (value) setQuery(value);}, [value]);
  const typed = query.trim().replace(/\s+/g, ' ');
  const matches = options.filter(name => name.toLowerCase().includes(typed.toLowerCase()));
  const exact = options.find(name => name.toLowerCase() === typed.toLowerCase());
  const canAdd = !!typed && !exact;
  const count = matches.length + (canAdd ? 1 : 0);
  function select(name: string) {onChange(name); setQuery(name); setOpen(false); setError(''); setActive(0);}
  async function add() {
    if (busy) return;
    setBusy(true); setError(''); setSuccess('');
    try {const name = await onCreate(typed); select(name); setSuccess(`Customer type "${name}" added.`);}
    catch (error) {setError(message(error));}
    finally {setBusy(false);}
  }
  function choose(index: number) {if (index < matches.length) select(matches[index]); else if (canAdd) void add();}
  return <div className="relative" onBlur={event => {if (!event.currentTarget.contains(event.relatedTarget)) {setOpen(false); if (!query.trim() && value) setQuery(value);}}}>
    <label htmlFor={id} className="block text-xs">Customer type</label>
    <div className="relative">
      <input ref={input} id={id} role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list"
        aria-activedescendant={open && count ? `${id}-option-${Math.min(active, count - 1)}` : undefined}
        aria-describedby={error ? `${id}-error` : undefined} aria-invalid={!!error} autoComplete="off"
        className={`${inputBaseClass} pr-9`} maxLength={80} required disabled={busy} value={query}
        placeholder="Search or add customer type" onFocus={() => {setOpen(true); setActive(0);}}
        onChange={event => {
          const text = event.target.value; setQuery(text); setOpen(true); setActive(0); setError(''); setSuccess('');
          onChange(options.find(name => name.toLowerCase() === text.trim().toLowerCase()) || '');
        }}
        onKeyDown={event => {
          if (event.key === 'Escape') {event.preventDefault(); event.stopPropagation(); setOpen(false);}
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault(); setOpen(true);
            setActive(previous => !open || !count ? 0 : (previous + (event.key === 'ArrowDown' ? 1 : count - 1)) % count);
          }
          if (event.key === 'Enter' && open) {event.preventDefault(); if (count) choose(Math.min(active, count - 1));}
        }} />
      <button type="button" aria-label="Show customer types" disabled={busy} onClick={() => {input.current?.focus(); setQuery(''); setOpen(true); setActive(0);}} className="absolute right-2 top-2 text-slate-500"><ChevronDown className="w-4 h-4" /></button>
    </div>
    {open && <ul id={`${id}-list`} role="listbox" aria-label="Customer types" className="absolute z-20 mt-1 w-full max-h-52 overflow-auto rounded border border-slate-200 bg-white shadow-lg">
      {matches.map((name, index) => <li key={name} id={`${id}-option-${index}`} role="option" aria-selected={value === name}
        className={`px-3 py-2 text-sm cursor-pointer ${index === active ? 'bg-blue-50' : 'hover:bg-slate-50'}`}
        onMouseDown={event => event.preventDefault()} onMouseEnter={() => setActive(index)} onClick={() => select(name)}>{name}</li>)}
      {canAdd && <li id={`${id}-option-${matches.length}`} role="option" aria-selected={false}
        className={`px-3 py-2 text-sm font-medium text-blue-900 cursor-pointer ${active === matches.length ? 'bg-blue-50' : ''}`}
        onMouseDown={event => event.preventDefault()} onMouseEnter={() => setActive(matches.length)} onClick={() => void add()}>{busy ? 'Adding...' : `Add custom type: ${typed}`}</li>}
      {!count && <li className="px-3 py-2 text-sm text-slate-500">No customer types available.</li>}
    </ul>}
    {error && <p id={`${id}-error`} role="alert" className="mt-1 text-xs text-red-700">{error}</p>}
    {success && <p role="status" className="mt-1 text-xs text-green-700">{success}</p>}
  </div>;
}
