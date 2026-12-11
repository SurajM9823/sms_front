import React,{useEffect,useState} from 'react';
import {PageHeader} from '../components/ui/PageHeader';
import {Button} from '../components/ui/Button';
import {get,Directory,exportRecords} from '../api/workspace';
import {ProjectFilters,emptyFilters} from '../components/ProjectFilters';
import {Catalog} from '../components/ProjectForm';
import {ProjectTable,ProjectRow} from './ProjectsPage';
export function ProjectReportsPage({embedded = false}:{embedded?: boolean}){const[filters,setFilters]=useState(emptyFilters),[catalog,setCatalog]=useState<Catalog>({types:[],stages:[]}),[data,setData]=useState<Directory<ProjectRow>|null>(null),[page,setPage]=useState(1),[error,setError]=useState('');
 useEffect(()=>{get<Catalog>('project-catalogs').then(setCatalog).catch(e=>setError(e.message))},[]);
 useEffect(()=>{let active=true;setError('');get<Directory<ProjectRow>>('projects',{...filters,page}).then(x=>{if(active)setData(x)}).catch(e=>{if(active){setError(e.message);setData(null)}});return()=>{active=false}},[filters,page]);
 const download=async(format:'csv'|'xlsx')=>{try{await exportRecords('projects/export',filters,format)}catch(e){setError((e as Error).message)}};
 return <div className="space-y-4">{!embedded && <PageHeader title="Project reports" description="Projects by creation date. Filters and exports use the same records as Projects."/>}<ProjectFilters value={filters} onChange={x=>{setPage(1);setFilters(x)}} catalog={catalog} actions={<><Button size="sm" onClick={()=>download('xlsx')} className="!bg-[#16a34a] !text-white !border-[#16a34a] hover:!bg-[#15803d]">Export Excel</Button><Button size="sm" onClick={()=>download('csv')} className="!bg-[#0e6b6e] !text-white !border-[#0e6b6e] hover:!bg-[#0a5457]">Export CSV</Button><Button size="sm" onClick={()=>window.print()} className="!bg-[#0e6b6e] !text-white !border-[#0e6b6e] hover:!bg-[#0a5457]">Print / PDF</Button></>} summary={data?<span><strong className="font-semibold text-[#0F172A]">Matching Projects:</strong> {data.count}</span>:undefined}/>{error&&<p role="alert" className="text-red-700">{error}</p>}{data&&<><ProjectTable rows={data.results}/><div className="flex flex-wrap justify-between items-center gap-3 text-[12.5px] text-slate-600"><span>Page {page} of {data.total_pages||1}</span><div className="flex gap-2"><Button size="sm" variant="secondary" disabled={page<=1} onClick={()=>setPage(page-1)}>Previous</Button><Button size="sm" variant="secondary" disabled={page>=data.total_pages} onClick={()=>setPage(page+1)}>Next</Button></div></div></>}</div>;
}
