import React from 'react';
import {useDirectory, Notice} from './WorkspaceUI';
import {Button} from './ui/Button';
import {visitUrl} from '../navigation';
import type {WorkRecord} from '../pages/WorkPage';

export function ProjectWork({id,customer,branch}:{id:number;customer:number;branch:number}){
  const directory=useDirectory<WorkRecord>('work',{project:id,page_size:5});
  return <section className="bg-white border rounded-lg p-5 space-y-3"><div className="flex flex-wrap justify-between gap-2"><h2 className="font-semibold">Tasks, visits and project issues</h2><Button onClick={()=>visitUrl(`/work?project=${id}&customer=${customer}&branch=${branch}`)}>Manage / assign work</Button></div><Notice error={directory.error}/>{directory.loading?<p>Loading work…</p>:directory.data.results.length?directory.data.results.map(work=><article key={work.id} className="border-t pt-3"><button className="text-blue-800 underline" onClick={()=>visitUrl(`/work/${work.id}`)}>{work.title}</button><p>{work.work_type} · {work.status} · {work.assigned_employee.name}</p><p>{work.outcome}</p></article>):<p>No work or issues recorded for this project.</p>}<p className="text-sm text-slate-500">{directory.data.count} work records. Open a record to review outcomes, corrections and reassignment history.</p></section>;
}
