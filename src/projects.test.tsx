// @vitest-environment jsdom
import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {ProjectsPage} from './pages/ProjectsPage';
import {ProjectReportsPage} from './pages/ProjectReportsPage';
import {get,mutate} from './api/workspace';
vi.mock('./api/workspace',()=>({get:vi.fn(),mutate:vi.fn(),exportRecords:vi.fn()}));
vi.mock('./context/WorkspaceContext',()=>({useWorkspace:()=>({data:{branches:[{id:1,name:'Main',status:'Active'}],employees:[{id:9,name:'Site engineer',branch_id:1,status:'Active'}]}})}));
let project:any;
const catalog={types:[{id:1,name:'Residential'}],stages:[{id:1,name:'Planning'},{id:2,name:'Execution'}]};
beforeEach(()=>{window.history.replaceState(null,'','/');vi.clearAllMocks();project={id:1,name:'Kitchen',customer:{id:3,name:'Customer One',mobile:'9800000001'},branch:{id:1,name:'Main'},project_type_id:1,project_type:'Residential',stage_id:1,stage:'Planning',status:'Planned',assigned_employee:null,site_address:'Site A',expected_quantity:null,quantity_unit:'',estimated_value:'1000',currency:'NPR',expected_completion:null,notes:'',created_at:'2026-12-10T10:00:00Z',attachments:[],contacts:[],activities:[],stage_history:[]};
 vi.mocked(get).mockImplementation(async(path:string)=>{if(path==='work')return {results:[],count:0,page:1,page_size:5,total_pages:1} as any;if(path==='project-catalogs')return catalog as any;if(path==='customers')return {results:[project.customer],total_pages:1} as any;if(path==='projects/1')return {...project} as any;return {results:[project],count:1,page:1,total_pages:1} as any});
 vi.mocked(mutate).mockImplementation(async(path:string,data:any)=>{if(path==='projects/1'){project={...project,...data,customer:project.customer,branch:project.branch,assigned_employee:{id:9,name:'Site engineer'},stage_id:data.stage,stage:catalog.stages.find(x=>x.id===data.stage)?.name};}if(path==='projects/1/stage'){project.stage=data.stage;project.stage_history=[{id:1,from_stage:'Planning',to_stage:data.stage,reason:data.reason,changed_at:'2026-12-11T00:00:00Z'}]}return project});
});
afterEach(cleanup);
it('adds a project using searchable customer and assigned-employee fields',async()=>{
 render(<ProjectsPage/>);fireEvent.click(await screen.findByRole('button',{name:'Add project'}));
<<<<<<< HEAD
 fireEvent.change(screen.getByLabelText('Project name'),{target:{value:'Bathroom renovation'}});
 fireEvent.focus(screen.getByLabelText('Customer'));
 fireEvent.click(await screen.findByRole('option',{name:/Customer One/}));
 fireEvent.focus(within(screen.getByRole('dialog')).getByLabelText('Assigned employee'));
 fireEvent.click(await within(screen.getByRole('dialog')).findByRole('option',{name:'Site engineer'}));
 fireEvent.click(screen.getByRole('button',{name:'Save project'}));
=======
 const dialog=await screen.findByRole('dialog');
 fireEvent.change(within(dialog).getByLabelText('Project name'),{target:{value:'Bathroom renovation'}});
 fireEvent.focus(within(dialog).getByLabelText('Customer'));
 fireEvent.click(await within(dialog).findByRole('option',{name:/Customer One/}));
 fireEvent.focus(within(dialog).getByLabelText('Assigned employee'));
 fireEvent.click(await within(dialog).findByRole('option',{name:'Site engineer'}));
 fireEvent.click(within(dialog).getByRole('button',{name:'Save project'}));
>>>>>>> 69054b0eedd4e4511dda825ddc5e162f13444765
 await screen.findByText('Project saved.');
 expect(mutate).toHaveBeenCalledWith('projects',expect.objectContaining({name:'Bathroom renovation',customer:3,assigned_employee:9,branch:1}));
});

it('opens a full detail view, cancels edits, then saves fields and assignment',async()=>{
 render(<ProjectsPage/>);fireEvent.click(await screen.findByRole('button',{name:'Kitchen'}));
 await screen.findByRole('heading',{name:'Project information'});expect(screen.queryByRole('dialog')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Edit project'}));
 fireEvent.change(screen.getByLabelText('Project name'),{target:{value:'Discarded'}});fireEvent.click(screen.getByRole('button',{name:'Cancel edit'}));
 await waitFor(()=>expect(screen.queryByLabelText('Project name')).toBeNull());expect(mutate).not.toHaveBeenCalled();
<<<<<<< HEAD
 fireEvent.click(screen.getByRole('button',{name:'Edit project'}));fireEvent.change(screen.getByLabelText('Project name'),{target:{value:'Updated kitchen'}});fireEvent.focus(screen.getByLabelText('Assigned employee'));fireEvent.click(await screen.findByRole('option',{name:'Site engineer'}));fireEvent.change(screen.getByLabelText('Status'),{target:{value:'Active'}});
=======
 fireEvent.click(screen.getByRole('button',{name:'Edit project'}));
 fireEvent.change(screen.getByLabelText('Project name'),{target:{value:'Updated kitchen'}});
 fireEvent.focus(screen.getByLabelText('Assigned employee'));
 fireEvent.click(await screen.findByRole('option',{name:'Site engineer'}));
 fireEvent.change(screen.getByLabelText('Status'),{target:{value:'Active'}});
>>>>>>> 69054b0eedd4e4511dda825ddc5e162f13444765
 fireEvent.click(screen.getByRole('button',{name:'Save changes'}));await screen.findByText('Project saved.');expect(mutate).toHaveBeenCalledWith('projects/1',expect.objectContaining({name:'Updated kitchen',assigned_employee:9,status:'Active'}),'PATCH');expect(screen.getByRole('heading',{name:'Updated kitchen'})).toBeTruthy();
});
it('changes phase and renders phase history with customer identity',async()=>{
 render(<ProjectsPage/>);fireEvent.click(await screen.findByRole('button',{name:'Kitchen'}));await screen.findByRole('heading',{name:'Project information'});
 fireEvent.change(screen.getByLabelText('Phase'),{target:{value:'Execution'}});fireEvent.change(screen.getByLabelText('Reason'),{target:{value:'Site approved'}});fireEvent.click(screen.getByRole('button',{name:'Change phase'}));
 await screen.findByText('Phase updated.');expect(mutate).toHaveBeenCalledWith('projects/1/stage',{stage:'Execution',reason:'Site approved'});fireEvent.click(screen.getByRole('tab',{name:/Activity timeline/}));expect(await screen.findByText(/Site approved/)).toBeTruthy();expect(screen.getAllByText(/9800000001/).length).toBeGreaterThan(0);
});
it('loads reports with the same project filters',async()=>{
 render(<ProjectReportsPage/>);await screen.findByText('Kitchen');fireEvent.change(screen.getByLabelText('Status'),{target:{value:'Active'}});fireEvent.change(screen.getByLabelText('Created from'),{target:{value:'2026-12-01'}});
 await waitFor(()=>expect(get).toHaveBeenCalledWith('projects',expect.objectContaining({status:'Active',from:'2026-12-01'})));
});

it('restores project details from a direct URL after remount',async()=>{
 window.history.replaceState(null,'','/projects/1');
 const first=render(<ProjectsPage/>);
 await screen.findByRole('heading',{name:'Project information'});
 expect(window.location.pathname).toBe('/projects/1');first.unmount();
 render(<ProjectsPage/>);await screen.findByRole('heading',{name:'Project information'});
 fireEvent.click(screen.getByRole('button',{name:'Back to projects'}));
 await screen.findByRole('button',{name:'Kitchen'});expect(window.location.pathname).toBe('/projects');
});
