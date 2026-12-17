import React,{useEffect,useState} from 'react';
import {get,mutate} from '../api/workspace';
import {useAuth} from '../context/AuthContext';
import {OrganizationOptions} from '../components/OrganizationSwitcher';
import {PageHeader} from '../components/ui/PageHeader';
import {Button} from '../components/ui/Button';
import {Modal} from '../components/ui/Modal';
import {Notice,LiveTable,FilterCard,ExportActions,ServerPagination,TextField,filterControlClass,useDirectory} from '../components/WorkspaceUI';

interface Summary {id:number;name:string;group:string;branches:number;employees:number;customers:number;inquiries:number;projects:number;work:number;sms:number;sales_count:number;sales_total:string}
interface RecordRow {id:number;organization_id:number;organization:string;branch:string;name:string;contact:string;status:string;amount:string;date:string;url:string}
interface Membership {id:number;username:string;role:string;organization_name?:string;branch_name?:string}
const kinds=[['sales','Sales'],['customers','Customers'],['inquiries','Inquiries'],['projects','Projects'],['work','Tasks & site visits'],['employees','Employees'],['sms','SMS'],['visits','Customer visits'],['daily','Daily reports'],['field','Field reports']];

export function OrganizationsPage(){
  const {user,selectOrganization}=useAuth();
  const [options,setOptions]=useState<OrganizationOptions>({organizations:[],groups:[],can_create_group:false});
  const [summary,setSummary]=useState<Summary[]>([]);
  const [error,setError]=useState(''); const [busy,setBusy]=useState(false);const [revision,setRevision]=useState(0);
  const [filters,setFilters]=useState({group:'all',organization:'all',branch:'all',kind:'sales',search:'',status:'all',sort:'date_desc',from:'',to:''});
  const [page,setPage]=useState(1);const [size,setSize]=useState(15);
  const directory=useDirectory<RecordRow>('groups/records',{...filters,page,page_size:size});
  const [mode,setMode]=useState<''|'group'|'organization'|'link'|'access'>('');
  const [draft,setDraft]=useState({name:'',group:'',organization:'',username:'',role:'admin',branch:''});
  const [members,setMembers]=useState<Membership[]>([]);const [assignments,setAssignments]=useState<Membership[]>([]);
  const managed=options.groups.filter(g=>g.can_manage);
  const organizations=options.organizations.filter(o=>filters.group==='all'||String(o.group_id)===filters.group);
  const branches=organizations.filter(o=>filters.organization==='all'||String(o.id)===filters.organization).flatMap(o=>o.branches.map(b=>({...b,name:`${o.name} / ${b.name}`})));
  function filter(key:string,value:string){setFilters(prev=>({...prev,[key]:value,...(key==='group'?{organization:'all',branch:'all'}:key==='organization'?{branch:'all'}:{})}));setPage(1);}
  useEffect(()=>{const controller=new AbortController();get<OrganizationOptions>('organizations',{},controller.signal).then(setOptions).catch(e=>{if(!controller.signal.aborted)setError(e.message);});return()=>controller.abort();},[revision]);
  useEffect(()=>{const controller=new AbortController();get<{results:Summary[]}>('groups/overview',{group:filters.group,organization:filters.organization,branch:filters.branch,from:filters.from,to:filters.to},controller.signal).then(data=>{setSummary(data.results);setError('');}).catch(e=>{if(!controller.signal.aborted){setSummary([]);setError(e.message);}});return()=>controller.abort();},[filters.group,filters.organization,filters.branch,filters.from,filters.to,revision]);
  useEffect(()=>{if(mode!=='access'||!draft.group)return;const controller=new AbortController();get<{members:Membership[];assignments:Membership[]}>(`groups/${draft.group}/memberships`,{},controller.signal).then(data=>{setMembers(data.members);setAssignments(data.assignments);}).catch(e=>{if(!controller.signal.aborted)setError(e.message);});return()=>controller.abort();},[mode,draft.group,revision]);
  function open(next:typeof mode){setMode(next);setError('');setDraft({name:'',group:String(managed[0]?.id||''),organization:next==='group'?String(user?.organization?.id||''):'',username:'',role:'admin',branch:''});}
  async function save(e:React.FormEvent){
    e.preventDefault();setBusy(true);setError('');
    try{
      if(mode==='group')await mutate('groups',{name:draft.name,organization:Number(draft.organization)});
      if(mode==='organization')await mutate(`groups/${draft.group}/organizations`,{name:draft.name});
      if(mode==='link')await mutate(`groups/${draft.group}/organizations`,{organization:Number(draft.organization)});
      if(mode==='access')await mutate(`groups/${draft.group}/memberships`,{username:draft.username,role:draft.role,organization:draft.organization?Number(draft.organization):undefined,branch:draft.branch?Number(draft.branch):undefined});
      setRevision(v=>v+1);if(mode!=='access')setMode('');
    }catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  async function revoke(row:Membership,assignment=false){setBusy(true);setError('');try{await mutate(`groups/${draft.group}/memberships`,assignment?{assignment:row.id}:{id:row.id},'DELETE');setRevision(v=>v+1);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
  async function enter(id:number,path='/dashboard'){setBusy(true);setError('');try{await selectOrganization(id,path);}catch(e){setError((e as Error).message);setBusy(false);}}
  const selected=filters.organization!=='all'?Number(filters.organization):null;
  return <div className="space-y-4">
    <PageHeader title="Company Group" actions={<>{options.can_create_group&&<Button size="sm" onClick={()=>open('group')}>Create group</Button>}{managed.length>0&&<><Button size="sm" onClick={()=>open('organization')}>Add organization</Button><Button size="sm" variant="secondary" onClick={()=>open('link')}>Link organization</Button><Button size="sm" variant="secondary" onClick={()=>open('access')}>Manage access</Button></>}</>}/>
    <Notice error={!mode?error:''}/>
    <FilterCard summary={<><span>Organizations: <strong>{summary.length}</strong></span><span>Branches: <strong>{summary.reduce((n,r)=>n+r.branches,0)}</strong></span><span>Employees: <strong>{summary.reduce((n,r)=>n+r.employees,0)}</strong></span><span>Sales · NPR: <strong>{summary.reduce((n,r)=>n+Number(r.sales_total),0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}</strong></span></>}>
      <label>Group <select aria-label="Group filter" className={filterControlClass} value={filters.group} onChange={e=>filter('group',e.target.value)}><option value="all">All groups</option>{options.groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
      <label>Organization <select aria-label="Organization filter" className={filterControlClass} value={filters.organization} onChange={e=>filter('organization',e.target.value)}><option value="all">All organizations</option>{organizations.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
      <label>From <input aria-label="From date" type="date" className={filterControlClass} value={filters.from} onChange={e=>filter('from',e.target.value)}/></label><label>To <input aria-label="To date" type="date" className={filterControlClass} value={filters.to} onChange={e=>filter('to',e.target.value)}/></label>
    </FilterCard>
    <LiveTable rows={summary} loading={false} error="" columns={[{label:'Organization',cell:r=><button className="text-blue-800 underline" disabled={busy} onClick={()=>void enter(r.id)}>{r.name}</button>},{label:'Group',cell:r=>r.group||'Independent'},{label:'Customers',cell:r=><button onClick={()=>{filter('organization',String(r.id));filter('kind','customers');}}>{r.customers}</button>},{label:'Inquiries',cell:r=><button onClick={()=>{filter('organization',String(r.id));filter('kind','inquiries');}}>{r.inquiries}</button>},{label:'Projects',cell:r=><button onClick={()=>{filter('organization',String(r.id));filter('kind','projects');}}>{r.projects}</button>},{label:'Sales · NPR',cell:r=><button onClick={()=>{filter('organization',String(r.id));filter('kind','sales');}}>{Number(r.sales_total).toLocaleString(undefined,{minimumFractionDigits:2})}</button>}]}/>
    <FilterCard summary={<span>Records: <strong>{directory.data.count}</strong></span>}>
      <label>Records <select aria-label="Record type" className={filterControlClass} value={filters.kind} onChange={e=>{filter('kind',e.target.value);filter('status','all');}}>{kinds.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
      <label>Branch <select aria-label="Branch filter" className={filterControlClass} value={filters.branch} onChange={e=>filter('branch',e.target.value)}><option value="all">All branches</option>{branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
      <input aria-label="Search records" placeholder="Search records" className={filterControlClass} value={filters.search} onChange={e=>filter('search',e.target.value)}/>
      <input aria-label="Status filter" placeholder="Status" className={filterControlClass} value={filters.status==='all'?'':filters.status} onChange={e=>filter('status',e.target.value||'all')}/>
      <label>Sort <select aria-label="Sort records" className={filterControlClass} value={filters.sort} onChange={e=>filter('sort',e.target.value)}><option value="date_desc">Newest first</option><option value="date_asc">Oldest first</option><option value="organization">Organization</option><option value="name">Record name</option><option value="amount_desc">Highest amount</option></select></label>
      <ExportActions path="groups/records" query={filters} disabled={directory.loading}/>
      {selected&&!user?.read_only&&<Button size="sm" disabled={busy} onClick={()=>void enter(selected,filters.kind==='inquiries'?'/inquiries':filters.kind==='sms'?'/sms/campaigns':filters.kind==='work'?'/work':filters.kind==='daily'?'/employees/daily':filters.kind==='field'?'/employees/field':filters.kind==='visits'?'/reports/visits':`/${filters.kind}`)}>Open {kinds.find(k=>k[0]===filters.kind)?.[1]}</Button>}
    </FilterCard>
    <LiveTable rows={directory.data.results} loading={directory.loading} error={directory.error} columns={[{label:'Organization',cell:r=>r.organization},{label:'Branch',cell:r=>r.branch||'—'},{label:'Record',cell:r=><button className="text-blue-800 underline text-left" disabled={busy} onClick={()=>void enter(r.organization_id,r.url)}>{r.name||`#${r.id}`}</button>},{label:'Customer / contact',cell:r=>r.contact},{label:'Status',cell:r=>r.status},{label:'Amount · NPR',cell:r=>r.amount},{label:'Date',cell:r=>r.date}]}/>
    <ServerPagination data={directory.data} setPage={setPage} setSize={value=>{setSize(value);setPage(1);}}/>
    <Modal open={!!mode} onClose={()=>!busy&&setMode('')} title={mode==='group'?'Create company group':mode==='organization'?'Add organization':mode==='link'?'Link existing organization':'Manage shared access'}>
      <form className="space-y-4" onSubmit={save}><Notice error={error}/>
        {mode!=='group'&&<label className="block">Group<select required aria-label="Access group" className="block border rounded p-2 w-full" value={draft.group} onChange={e=>setDraft({...draft,group:e.target.value,organization:'',branch:''})}><option value="">Choose group</option>{managed.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>}
        {(mode==='group'||mode==='organization')&&<TextField label="Name" value={draft.name} onChange={name=>setDraft({...draft,name})} required/>}
        {(mode==='group'||mode==='link'||mode==='access')&&<label className="block">Organization<select aria-label="Access organization" required={mode!=='access'} className="block border rounded p-2 w-full" value={draft.organization} onChange={e=>setDraft({...draft,organization:e.target.value,branch:''})}><option value="">{mode==='access'?'Entire group':'Choose organization'}</option>{options.organizations.filter(o=>mode==='access'?String(o.group_id)===draft.group:!o.group_id&&['admin'].includes(o.access_role)).map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>}
        {mode==='access'&&<><TextField label="Existing account username" value={draft.username} onChange={username=>setDraft({...draft,username})} required/><label className="block">Role<select aria-label="Access role" className="block border rounded p-2 w-full" value={draft.role} onChange={e=>setDraft({...draft,role:e.target.value,branch:''})}><option value="admin">Administrator</option><option value="viewer">Reporting viewer</option>{draft.organization&&<option value="manager">Branch manager</option>}</select></label>{draft.organization&&draft.role!=='admin'&&<label className="block">Branch<select required={draft.role==='manager'} aria-label="Access branch" className="block border rounded p-2 w-full" value={draft.branch} onChange={e=>setDraft({...draft,branch:e.target.value})}><option value="">All branches</option>{options.organizations.find(o=>String(o.id)===draft.organization)?.branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}
        <div className="space-y-2 text-sm">{members.map(row=><div key={`m${row.id}`} className="flex justify-between gap-2"><span>{row.username} · Group {row.role}</span><button type="button" disabled={busy} className="text-red-700" onClick={()=>void revoke(row)}>Remove</button></div>)}{assignments.map(row=><div key={`a${row.id}`} className="flex justify-between gap-2"><span>{row.username} · {row.organization_name} {row.branch_name} · {row.role}</span><button type="button" disabled={busy} className="text-red-700" onClick={()=>void revoke(row,true)}>Remove</button></div>)}</div></>}
        <Button type="submit" disabled={busy}>{busy?'Saving…':'Save'}</Button>
      </form>
    </Modal>
  </div>;
}
