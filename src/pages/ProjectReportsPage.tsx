import React,{useEffect,useState} from 'react';
import {PageHeader} from '../components/ui/PageHeader';
import {Button} from '../components/ui/Button';
import {get,Directory,exportRecords} from '../api/workspace';
import {ProjectFilters,emptyFilters} from '../components/ProjectFilters';
import {Catalog} from '../components/ProjectForm';
import {ProjectTable,ProjectRow} from './ProjectsPage';
export function ProjectReportsPage(){const[filters,setFilters]=useState(emptyFilters),[catalog,setCatalog]=useState<Catalog>({types:[],stages:[]}),[data,setData]=useState<Directory<ProjectRow>|null>(null),[page,setPage]=useState(1),[error,setError]=useState('');
 useEffect(()=>{get<Catalog>('project-catalogs').then(setCatalog).catch(e=>setError(e.message))},[]);
 useEffect(()=>{let active=true;setError('');get<Directory<ProjectRow>>('projects',{...filters,page}).then(x=>{if(active)setData(x)}).catch(e=>{if(active){setError(e.message);setData(null)}});return()=>{active=false}},[filters,page]);
 const download=async(format:'csv'|'xlsx')=>{try{await exportRecords('projects/export',filters,format)}catch(e){setError((e as Error).message)}};
 return <div className="space-y-4"><PageHeader title="Project reports" description="Projects by creation date. Filters and exports use the same records as Projects."/><ProjectFilters value={filters} onChange={x=>{setPage(1);setFilters(x)}} catalog={catalog}/><div className="flex gap-2"><Button variant="primary" onClick={()=>download('xlsx')}>Export Excel</Button><Button onClick={()=>download('csv')}>Export CSV</Button></div>{error&&<p role="alert" className="text-red-700">{error}</p>}{data&&<><p>{data.count} matching projects</p><ProjectTable rows={data.results}/><div className="flex gap-3"><Button disabled={page<=1} onClick={()=>setPage(page-1)}>Previous</Button><span>Page {page} of {data.total_pages||1}</span><Button disabled={page>=data.total_pages} onClick={()=>setPage(page+1)}>Next</Button></div></>}</div>;
}
