import React, {useEffect, useState} from 'react';
import {useAuth} from '../context/AuthContext';
import {get} from '../api/workspace';
import {visitUrl, useRoute, navigationHref} from '../navigation';

export interface OrganizationOption {id:number;name:string;group_id:number|null;group_name:string;access_role:string;can_manage_access?:boolean;is_owner?:boolean;can_manage_org_access?:boolean;manageable_access_branch_ids?:number[];manageable_access_branches?:{id:number;name:string;status:string}[];delegable_permissions_by_branch?:Record<string,string[]>;branches:{id:number;name:string;status:string}[]}
export interface OrganizationOptions {organizations:OrganizationOption[];groups:{id:number;name:string;can_manage:boolean}[];can_create_group:boolean}

export function OrganizationSwitcher() {
  const {user, selectOrganization} = useAuth();
  const route = useRoute();
  const [options,setOptions]=useState<OrganizationOption[]>([]);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    get<OrganizationOptions>('organizations',{},controller.signal).then(data=>setOptions(data.organizations || [])).catch(e=>{if(!controller.signal.aborted)setError(e.message);});
    return ()=>controller.abort();
  },[user?.id,user?.organization?.id]);
  async function change(value:string) {
    if(value==='all'){visitUrl('/organizations');return;}
    setBusy(true);setError('');
    try {
      if(route.section==='organizations')await selectOrganization(Number(value));
      else await selectOrganization(Number(value),navigationHref(route.section,route.subTab));
    }catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  if(!options.length)return null;
  return <div className="flex flex-col min-w-0">
    <select aria-label="Current organization" title="Organization" className="h-8 max-w-[180px] rounded-[6px] border border-slate-300 bg-white px-2 text-[12.5px]" disabled={busy}
      value={route.section==='organizations'?'all':String(user?.organization?.id || '')} onChange={e=>void change(e.target.value)}>
      <option value="all">All organizations</option>
      {options.map(org=><option key={org.id} value={org.id}>{org.name}</option>)}
    </select>
    {error&&<span role="alert" className="text-xs text-red-700 max-w-[220px]">{error}</span>}
  </div>;
}
