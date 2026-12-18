import {MapLink} from './MapLink';
import React,{useEffect,useState} from 'react';
import {get,ReportSource} from '../api/workspace';
import {visitUrl} from '../navigation';
import {LiveTable,Notice,filterControlClass} from './WorkspaceUI';
import {Button} from './ui/Button';

export function ReportSourceTable({sources,selected,onSelect}:{sources:ReportSource[];selected?:string[];onSelect?:(key:string,checked:boolean)=>void}){
 return <LiveTable rows={sources.map((source,index)=>({...source,id:index}))} loading={false} error="" columns={[
  ...(onSelect?[{label:'Include',cell:(source:ReportSource)=><input aria-label={`Include ${source.title}`} type="checkbox" checked={selected?.includes(source.key)||false} onChange={e=>onSelect(source.key,e.target.checked)}/>}]:[]),
  {label:'Recorded work',cell:source=><>{onSelect?<a className="text-blue-800 underline" href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a>:<button type="button" className="text-blue-800 underline text-left" onClick={()=>visitUrl(source.url)}>{source.title}</button>}<p className="text-xs text-slate-500">{source.type} · {source.status}</p></>},
  {label:'Customer / project',cell:source=><>{source.customer}<p className="text-xs">{source.project}</p></>},
  {label:'Date / location',cell:source=><>{new Date(source.date).toLocaleString()}<p className="text-xs text-slate-500">{source.date_basis}</p><p><MapLink value={source.location}/></p></>},
  {label:'Discussion / outcome',cell:source=><div className="max-w-sm text-xs whitespace-pre-wrap">{source.people&&<p>{source.people}</p>}{source.discussed&&<p>{source.discussed}</p>}{source.outcome&&<p>{source.outcome}</p>}{source.next_action&&<p>{source.next_action} {source.next_date}</p>}{source.files?.map(file=><a key={file.id} href={file.url} className="block text-blue-800 underline">{file.name}</a>)}</div>}
 ]}/>;
}

interface Props{kind:'daily'|'field';employee:string;date:string;mode:string;keys:string[];reportId?:number;onMode:(mode:string)=>void;onKeys:(keys:string[])=>void;onSummary:(summary:Record<string,string>)=>void;onBusy:(busy:boolean)=>void}
export function RecordedReportWork({kind,employee,date,mode,keys,reportId,onMode,onKeys,onSummary,onBusy}:Props){
 const [sources,setSources]=useState<ReportSource[]>([]),[summary,setSummary]=useState<Record<string,string>>({}),[error,setError]=useState(''),[loading,setLoading]=useState(false);
 const key=JSON.stringify({employee,date,mode,keys,reportId});
 useEffect(()=>{
  if(mode==='manual'||!employee||!date){setSources([]);setError('');setLoading(false);onBusy(false);return}
  const controller=new AbortController();setSources([]);setSummary({});setLoading(true);onBusy(true);setError('');
  get<{results:ReportSource[];summary:Record<string,string>}>(`reports/${kind}/sources`,{employee,date,...(mode==='selected'?{source_keys:JSON.stringify(keys)}:{}),...(reportId?{report:reportId}:{})},controller.signal).then(result=>{
   if(controller.signal.aborted)return;setSources(result.results||[]);setSummary(result.summary||{});setLoading(false);onBusy(false);
   if(!result.results?.length&&mode==='auto')onMode('manual');
  }).catch(e=>{if(!controller.signal.aborted){setError(e.message);setLoading(false);onBusy(false)}});
  return()=>controller.abort();
 },[kind,key]);
 const selected=mode==='auto'?sources.map(source=>source.key):keys;
 return <section className="space-y-3 border rounded p-3 bg-slate-50"><div className="flex flex-wrap gap-3 items-end"><label className="text-xs font-medium">Report entry<select aria-label="Report entry" className={`block ${filterControlClass}`} value={mode} onChange={e=>{if(e.target.value==='selected')onKeys(sources.map(source=>source.key));onMode(e.target.value)}}><option value="auto">Automatically link recorded work</option><option value="selected">Choose recorded work</option><option value="manual">Manual entry</option></select></label>{mode!=='manual'&&<Button size="sm" disabled={loading||!selected.length} onClick={()=>onSummary(summary)}>Use recorded work</Button>}</div><Notice error={error}/>{mode!=='manual'&&(loading?<p role="status" className="text-xs">Loading recorded work…</p>:<ReportSourceTable sources={sources} selected={selected} onSelect={(key,checked)=>{onKeys(checked?[...selected,key]:selected.filter(item=>item!==key));onMode('selected')}}/>)}</section>;
}
