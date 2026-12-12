import React, {useEffect, useState} from 'react';
import {get,mutate} from '../api/workspace';
import {MultiSelect,MultiOption} from './ui/MultiSelect';
import {Button} from './ui/Button';

export interface SaleItemInput {category:number;quantity:string;unit:string}

export function ProductCategorySelect({value,onChange,onBusyChange,items,onItemsChange}:{value:number[];onChange:(ids:number[])=>void;onBusyChange:(busy:boolean)=>void;items?:SaleItemInput[];onItemsChange?:(items:SaleItemInput[])=>void}){
  const[options,setOptions]=useState<MultiOption[]>([]),[error,setError]=useState(''),[revision,setRevision]=useState(0),[loading,setLoading]=useState(true);
  useEffect(()=>{const controller=new AbortController();setLoading(true);setError('');get<{results:MultiOption[]}>('product-categories',{},controller.signal).then(data=>{if(!controller.signal.aborted){setOptions(data.results);setLoading(false)}}).catch(e=>{if(!controller.signal.aborted){setError(e.message);setLoading(false)}});return()=>controller.abort()},[revision]);
  async function create(name:string){const option=await mutate<MultiOption>('product-categories',{name});setOptions(previous=>previous.some(o=>o.id===option.id)?previous:[...previous,option].sort((a,b)=>a.name.localeCompare(b.name)));return option}
  function changeItems(next:SaleItemInput[]){onItemsChange?.(next)}
  return <div className="space-y-1"><MultiSelect
    label={items ? 'Items / materials' : 'Products / categories of interest (optional)'}
    value={value}
    onChange={ids=>{
      onChange(ids);
      if(items&&onItemsChange)onItemsChange(ids.map(id=>items.find(item=>item.category===id)||{category:id,quantity:'1',unit:''}));
    }}
    options={options}
    onCreate={create}
    disabled={loading}
    onBusyChange={onBusyChange}
    renderSelected={items&&onItemsChange?(option,remove)=>{
      const item=items.find(value=>value.category===option.id)||{category:option.id,quantity:'1',unit:''};
      const update=(field:'quantity'|'unit',nextValue:string)=>changeItems(items.map(existing=>existing.category===option.id?{...existing,[field]:nextValue}:existing));
      return <div className="flex flex-wrap items-center gap-2 rounded-md border border-slate-200 bg-slate-50 p-2" key={option.id}>
        <span className="min-w-24 flex-1 text-xs font-medium text-slate-700">{option.name}</span>
        <label className="text-[11px] text-slate-500">Qty
          <input aria-label={`${option.name} quantity`} type="number" min="0.001" step="0.001" required value={item.quantity} onChange={event=>update('quantity',event.target.value)} className="ml-1 w-20 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800"/>
        </label>
        <label className="text-[11px] text-slate-500">Unit
          <input aria-label={`${option.name} unit`} maxLength={30} value={item.unit} onChange={event=>update('unit',event.target.value)} className="ml-1 w-20 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800"/>
        </label>
        <button type="button" aria-label={`Remove ${option.name} from Items / materials`} onClick={remove} className="rounded px-1.5 py-1 text-slate-500 hover:bg-slate-200">×</button>
      </div>;
    }:undefined}
  />{items&&<p className="text-xs text-slate-500">Quantity is recorded per item; sale amount stays the total.</p>}{loading&&<p className="text-xs" role="status">Loading products/materials…</p>}{error&&<><p role="alert" className="text-xs text-red-700">{error}</p><Button size="sm" onClick={()=>setRevision(x=>x+1)}>Retry products/materials</Button></>}</div>;
}
