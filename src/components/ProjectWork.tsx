import React, {useEffect, useState} from 'react';
import {useDirectory, Notice} from './WorkspaceUI';
import {Button} from './ui/Button';
import {visitUrl} from '../navigation';
import {Drawer} from './ui/Drawer';
import {WorkDetail} from '../pages/WorkPage';
import type {WorkRecord} from '../pages/WorkPage';
import {ProjectWorkAssignmentDrawer} from './ProjectWorkAssignmentDrawer';

export function ProjectWork({project,customer,branch,onWorkRows}:{project:{id:number;name:string};customer:{id:number;name:string};branch:{id:number;name:string};onWorkRows?:(rows:WorkRecord[])=>void}){
  const directory=useDirectory<WorkRecord>('work',{project:project.id,page_size:100});
  const [selectedWork,setSelectedWork]=useState<number|null>(null);
  const [assigning,setAssigning]=useState(false);
  const [message,setMessage]=useState('');
  useEffect(()=>{if(!directory.loading)onWorkRows?.(directory.data.results)},[directory.data.results,directory.loading,onWorkRows]);
  return <>
    <section className="bg-white border rounded-lg p-5 space-y-3"><div className="flex flex-wrap justify-between gap-2"><div><h2 className="font-semibold">Tasks, visits and project issues</h2><p className="text-xs text-slate-500">{directory.data.count} linked work record(s)</p></div><Button onClick={()=>setAssigning(true)}>Assign work</Button></div><Notice error={directory.error}/>{message&&<p role="status" className="text-sm text-green-700">{message}</p>}{directory.loading?<p>Loading work…</p>:directory.data.results.length?directory.data.results.slice(0,5).map(work=><article key={work.id} className="flex flex-wrap items-start justify-between gap-3 border-t border-slate-100 pt-3"><div className="min-w-0"><button className="text-left font-medium text-blue-800 hover:underline" onClick={()=>setSelectedWork(work.id)}>{work.title}</button><p className="mt-0.5 text-xs text-slate-500">{work.work_type} · {work.status} · {work.assigned_employees?.map(employee=>employee.name).join(', ')||work.assigned_employee.name}</p>{work.outcome&&<p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{work.outcome}</p>}</div><Button size="sm" variant="secondary" onClick={()=>setSelectedWork(work.id)}>Open visit</Button></article>):<p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-5 text-center text-sm text-slate-500">No work or visits linked to this project yet.</p>}{directory.data.count>5&&<Button size="sm" variant="ghost" onClick={()=>visitUrl(`/work?project=${project.id}&customer=${customer.id}&branch=${branch.id}`)}>View all {directory.data.count} work records</Button>}</section>
    {selectedWork&&<Drawer open onClose={()=>{setSelectedWork(null);directory.reload()}} title="Project visit / work" widthClass="max-w-6xl"><WorkDetail id={selectedWork} onClose={()=>{setSelectedWork(null);directory.reload()}}/></Drawer>}
    {assigning&&<ProjectWorkAssignmentDrawer project={project} customer={customer} branch={branch} onClose={()=>setAssigning(false)} onSaved={()=>{setAssigning(false);setMessage('Work assigned to the project.');directory.reload()}}/>}
  </>;
}
