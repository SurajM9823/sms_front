import React, {useEffect, useId, useRef, useState} from 'react';
import {Button} from './Button';

export interface MultiOption {id:number;name:string}
export function MultiSelect({label,value,options,onChange,onCreate,disabled=false,onBusyChange,renderSelected}: {
  label:string;value:number[];options:MultiOption[];onChange:(ids:number[])=>void;
  onCreate?:(name:string)=>Promise<MultiOption>;disabled?:boolean;onBusyChange?:(busy:boolean)=>void;
  renderSelected?:(option:MultiOption,onRemove:()=>void)=>React.ReactNode;
}) {
  const id=useId(),root=useRef<HTMLDivElement>(null);
  const[open,setOpen]=useState(false),[query,setQuery]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const typed=query.trim().replace(/\s+/g,' ');
  const matches=options.filter(o=>o.name.toLocaleLowerCase().includes(typed.toLocaleLowerCase()));
  const exact=options.find(o=>o.name.toLocaleLowerCase()===typed.toLocaleLowerCase());
  useEffect(()=>{if(!open)return;const close=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false)};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close)},[open]);
  function toggle(option:MultiOption){onChange(value.includes(option.id)?value.filter(id=>id!==option.id):[...value,option.id])}
  async function add(){if(!typed||busy||!onCreate)return;setBusy(true);onBusyChange?.(true);setError('');try{const option=await onCreate(typed);if(!value.includes(option.id))onChange([...value,option.id]);setQuery('')}catch(e){setError((e as Error).message)}finally{setBusy(false);onBusyChange?.(false)}}
  return <div ref={root} className="relative space-y-2" onKeyDown={e=>{if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();setOpen(false)}}}>
    <label className="block text-xs" htmlFor={id}>{label}</label>
    <button id={id} type="button" disabled={disabled||busy} aria-expanded={open} aria-controls={`${id}-options`} aria-label={label} className="w-full text-left border border-slate-300 rounded p-2 text-sm bg-white disabled:bg-slate-50" onClick={()=>setOpen(!open)}>{value.length?`${value.length} selected`:'Select one or more…'}<span className="float-right" aria-hidden>▾</span></button>
    {value.length>0&&<div className="space-y-2">{value.map(selected=>{const option=options.find(o=>o.id===selected)||{id:selected,name:'Selected item'};const remove=()=>onChange(value.filter(id=>id!==selected));return renderSelected?<React.Fragment key={selected}>{renderSelected(option,remove)}</React.Fragment>:<span key={selected} className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-1 text-xs">{option.name}<button type="button" disabled={disabled||busy} aria-label={`Remove ${option.name} from ${label}`} onClick={remove}>×</button></span>})}</div>}
    {open&&<div id={`${id}-options`} role="group" aria-label={`${label} options`} className="absolute z-30 bg-white border rounded shadow-lg p-3 w-full space-y-2">
      <input aria-label={`Search ${label.toLowerCase()}`} autoFocus maxLength={200} disabled={disabled||busy} placeholder={onCreate?'Search or add a product/category':'Search employees'} className="border rounded p-2 w-full text-sm" value={query} onChange={e=>{setQuery(e.target.value);setError('')}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(exact)toggle(exact);else if(onCreate&&typed)void add()}}}/>
      <div className="max-h-44 overflow-y-auto">{matches.map(option=><label key={option.id} className="flex gap-2 items-center p-2 text-sm hover:bg-slate-50"><input type="checkbox" disabled={disabled||busy} checked={value.includes(option.id)} onChange={()=>toggle(option)}/>{option.name}</label>)}{!matches.length&&<p className="text-sm text-slate-500 p-2">No matching options.</p>}</div>
      {onCreate&&typed&&!exact&&<Button size="sm" disabled={disabled||busy} onClick={add}>{busy?'Adding…':`Add custom: ${typed}`}</Button>}
      <div className="flex gap-2"><Button size="sm" disabled={disabled||busy} onClick={()=>{onChange([]);setQuery('')}}>Clear selection</Button><Button size="sm" onClick={()=>setOpen(false)}>Done</Button></div>
    </div>}
    {error&&<p role="alert" className="text-xs text-red-700">{error}</p>}
  </div>;
}
