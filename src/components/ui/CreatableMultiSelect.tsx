import React, {useEffect, useId, useRef, useState} from 'react';
import {X} from 'lucide-react';

export function CreatableMultiSelect({label, value, options, onChange}: {
  label:string; value:string[]; options:string[]; onChange:(value:string[])=>void;
}) {
  const id=useId();
  const root=useRef<HTMLDivElement>(null);
  const input=useRef<HTMLInputElement>(null);
  const [query,setQuery]=useState('');
  const [open,setOpen]=useState(false);
  const [active,setActive]=useState(0);
  const term=query.trim();
  const normalize=(text:string)=>text.toLocaleLowerCase();
  const available=[...new Set([...options,...value])];
  const matches=available.filter(name=>!value.some(selected=>normalize(selected)===normalize(name))&&normalize(name).includes(normalize(term))).slice(0,40);
  const create=Boolean(term&&!available.some(name=>normalize(name)===normalize(term)));
  const choices=[...matches,...(create?[term]:[])];

  useEffect(()=>{
    const close=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node))setOpen(false)};
    document.addEventListener('pointerdown',close);
    return ()=>document.removeEventListener('pointerdown',close);
  },[]);

  function choose(name:string) {
    if(!value.some(selected=>normalize(selected)===normalize(name)))onChange([...value,name]);
    setQuery('');setActive(0);setOpen(true);input.current?.focus();
  }

  return <div ref={root} className="relative min-w-0">
    <label htmlFor={id} className="block text-[12.5px] font-medium text-slate-700">{label}</label>
    <div className="mt-1 flex min-h-10 flex-wrap items-center gap-1 rounded border border-slate-300 bg-white p-1.5 focus-within:border-teal-700 focus-within:ring-2 focus-within:ring-teal-700/15">
      {value.map(name=><span key={name} className="inline-flex items-center gap-1 rounded bg-teal-50 px-2 py-1 text-xs text-teal-900">{name}<button type="button" aria-label={`Remove ${name}`} onClick={()=>onChange(value.filter(item=>item!==name))}><X className="h-3 w-3"/></button></span>)}
      <input ref={input} id={id} role="combobox" aria-label={label} aria-expanded={open} aria-controls={`${id}-options`} aria-autocomplete="list" aria-activedescendant={open&&choices.length?`${id}-option-${Math.min(active,choices.length-1)}`:undefined}
        className="min-w-32 flex-1 border-0 bg-transparent px-1 py-1 text-sm outline-none" autoComplete="off" maxLength={200} placeholder="Search or add an item..." value={query}
        onFocus={()=>setOpen(true)} onChange={event=>{setQuery(event.target.value);setActive(0);setOpen(true)}}
        onKeyDown={event=>{
          if(event.key==='Escape'){event.preventDefault();setOpen(false)}
          if(event.key==='ArrowDown'){event.preventDefault();setOpen(true);setActive(current=>Math.min(current+1,Math.max(0,choices.length-1)))}
          if(event.key==='ArrowUp'){event.preventDefault();setActive(current=>Math.max(0,current-1))}
          if(event.key==='Enter'){event.preventDefault();if(open&&choices.length)choose(choices[Math.min(active,choices.length-1)])}
        }}/>
    </div>
    {open&&<div id={`${id}-options`} role="listbox" aria-label={`${label} options`} aria-multiselectable="true" className="absolute z-40 mt-1 max-h-60 w-full overflow-y-auto rounded border border-slate-200 bg-white py-1 shadow-lg">
      {choices.map((name,index)=><button key={name} id={`${id}-option-${index}`} type="button" role="option" aria-selected={false} onPointerDown={event=>event.preventDefault()} onClick={()=>choose(name)} className={`block w-full px-3 py-2 text-left text-sm hover:bg-teal-50 ${index===active?'bg-slate-50':''}`}>{create&&index===matches.length?`Add custom "${name}"`:name}</button>)}
      {!choices.length&&<p className="px-3 py-2 text-sm text-slate-500">{term?'Item already selected.':'Type to add a custom item.'}</p>}
    </div>}
  </div>;
}
