import React, {useEffect, useState} from 'react';
import {get,mutate} from '../api/workspace';
import {MultiSelect,MultiOption} from './ui/MultiSelect';
import {Button} from './ui/Button';

export function ProductCategorySelect({value,onChange,onBusyChange}:{value:number[];onChange:(ids:number[])=>void;onBusyChange:(busy:boolean)=>void}){
  const[options,setOptions]=useState<MultiOption[]>([]),[error,setError]=useState(''),[revision,setRevision]=useState(0),[loading,setLoading]=useState(true);
  useEffect(()=>{const controller=new AbortController();setLoading(true);setError('');get<{results:MultiOption[]}>('product-categories',{},controller.signal).then(data=>{if(!controller.signal.aborted){setOptions(data.results);setLoading(false)}}).catch(e=>{if(!controller.signal.aborted){setError(e.message);setLoading(false)}});return()=>controller.abort()},[revision]);
  async function create(name:string){const option=await mutate<MultiOption>('product-categories',{name});setOptions(previous=>previous.some(o=>o.id===option.id)?previous:[...previous,option].sort((a,b)=>a.name.localeCompare(b.name)));return option}
  return <div className="space-y-1"><MultiSelect label="Products / categories of interest (optional)" value={value} onChange={onChange} options={options} onCreate={create} disabled={loading} onBusyChange={onBusyChange}/>{loading&&<p className="text-xs" role="status">Loading products/categories…</p>}{error&&<><p role="alert" className="text-xs text-red-700">{error}</p><Button size="sm" onClick={()=>setRevision(x=>x+1)}>Retry products/categories</Button></>}</div>;
}
