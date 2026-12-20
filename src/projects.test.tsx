// @vitest-environment jsdom
import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {ProjectWorkAssignmentDrawer} from './components/ProjectWorkAssignmentDrawer';
import {ProjectWork} from './components/ProjectWork';
import {RecordFollowUpButton} from './components/FollowUps';
import {ProjectsPage} from './pages/ProjectsPage';
import {ProjectReportsPage} from './pages/ProjectReportsPage';
import {get,mutate} from './api/workspace';
vi.mock('./api/workspace',()=>({get:vi.fn(),mutate:vi.fn(),exportRecords:vi.fn()}));
vi.mock('./context/WorkspaceContext',()=>({useWorkspace:()=>({data:{permissions:{manage_employees:true},branches:[{id:1,name:'Main',status:'Active'}],employees:[{id:9,name:'Site engineer',branch_id:1,status:'Active'},{id:10,name:'Architect',branch_id:1,status:'Active'},{id:11,name:'Other branch employee',branch_id:2,status:'Active'}]}})}));
vi.mock('./context/AuthContext',()=>({useAuth:()=>({user:{id:1},selectOrganization:vi.fn()})}));
let project:any;
const catalog={units:['rooms'],interest_categories:['Tiles'],types:[{id:1,name:'Residential'}],stages:[{id:1,name:'Planning'},{id:2,name:'Execution'}]};
beforeEach(()=>{window.history.replaceState(null,'','/');vi.clearAllMocks();project={id:1,name:'Kitchen',customer:{id:3,name:'Customer One',mobile:'9800000001'},branch:{id:1,name:'Main'},project_type_id:1,project_type:'Residential',stage_id:1,stage:'Planning',status:'Planned',assigned_employee:null,site_address:'Site A',expected_quantity:null,quantity_unit:'',estimated_value:'1000',currency:'NPR',expected_completion:null,notes:'',created_at:'2026-12-10T10:00:00Z',attachments:[],contacts:[],activities:[],stage_history:[]};
 vi.mocked(get).mockImplementation(async(path:string)=>{if(path==='work')return {results:[],count:0,page:1,page_size:5,total_pages:1} as any;if(path==='project-catalogs')return catalog as any;if(path==='customers')return {results:[project.customer],total_pages:1} as any;if(path==='projects/1')return {...project} as any;return {results:[project],count:1,page:1,total_pages:1} as any});
 vi.mocked(mutate).mockImplementation(async(path:string,data:any)=>{if(path==='projects/1'){project={...project,...data,customer:project.customer,branch:project.branch,assigned_employee:{id:9,name:'Site engineer'},stage_id:data.stage,stage:catalog.stages.find(x=>x.id===data.stage)?.name};}if(path==='projects/1/stage'){project.stage=data.stage;project.stage_history=[{id:1,from_stage:'Planning',to_stage:data.stage,reason:data.reason,changed_at:'2026-12-11T00:00:00Z'}]}return project});
});
afterEach(cleanup);
it('adds a project using searchable customer and assigned-employee fields',async()=>{
 render(<ProjectsPage/>);fireEvent.click(await screen.findByRole('button',{name:'Add project'}));
 const dialog=await screen.findByRole('dialog');
 fireEvent.change(within(dialog).getByLabelText('Project name'),{target:{value:'Bathroom renovation'}});
 fireEvent.focus(within(dialog).getByLabelText('Customer'));
 fireEvent.click(await within(dialog).findByRole('option',{name:/Customer One/}));
 fireEvent.focus(within(dialog).getByLabelText('Assigned employee'));
 fireEvent.click(await within(dialog).findByRole('option',{name:'Site engineer'}));
 fireEvent.change(within(dialog).getByLabelText('Expected item name 1'),{target:{value:'Interior design'}});
 fireEvent.change(within(dialog).getByLabelText('Expected item quantity 1'),{target:{value:'4 BHK'}});
 fireEvent.change(within(dialog).getByLabelText('Expected item unit 1'),{target:{value:'rooms'}});
 fireEvent.click(within(dialog).getByRole('button',{name:'Add expected item'}));
 fireEvent.change(within(dialog).getByLabelText('Expected item name 2'),{target:{value:'Plot'}});
 fireEvent.change(within(dialog).getByLabelText('Expected item quantity 2'),{target:{value:'1200'}});
 fireEvent.change(within(dialog).getByLabelText('Expected item unit 2'),{target:{value:'sq ft'}});
 fireEvent.focus(within(dialog).getByLabelText('Interested items'));
 fireEvent.click(within(dialog).getByRole('option',{name:'Tiles'}));
 fireEvent.change(within(dialog).getByLabelText('Interested items'),{target:{value:'Custom interiors'}});
 fireEvent.click(within(dialog).getByRole('option',{name:'Add custom "Custom interiors"'}));
 expect(within(dialog).getByRole('button',{name:'Remove Custom interiors'})).toBeTruthy();
 for(const title of ['Company Details','Consultant Details','Contractor Details']){
   const section=within(dialog).getByText(title).closest('details');
   expect(section?.open).toBe(false);
 }

 fireEvent.click(within(dialog).getByRole('button',{name:'Save project'}));
 await screen.findByText('Project saved.');
 expect(mutate).toHaveBeenCalledWith('projects',expect.objectContaining({name:'Bathroom renovation',expected_items:[{name:'Interior design',quantity:'4 BHK',unit:'rooms'},{name:'Plot',quantity:'1200',unit:'sq ft'}],interested_materials:['Tiles','Custom interiors'],customer:3,assigned_employee:9,branch:1}));
});

it('opens a full detail view, cancels edits, then saves fields and assignment',async()=>{
 render(<ProjectsPage/>);fireEvent.click(await screen.findByRole('button',{name:'Kitchen'}));
 await screen.findByRole('heading',{name:'Project information'});expect(screen.queryByRole('dialog')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Edit project'}));
 fireEvent.change(screen.getByLabelText('Project name'),{target:{value:'Discarded'}});fireEvent.click(screen.getByRole('button',{name:'Cancel edit'}));
 await waitFor(()=>expect(screen.queryByLabelText('Project name')).toBeNull());expect(mutate).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'Edit project'}));
 fireEvent.change(screen.getByLabelText('Project name'),{target:{value:'Updated kitchen'}});
 fireEvent.focus(screen.getByLabelText('Assigned employee'));
 fireEvent.click(await screen.findByRole('option',{name:'Site engineer'}));
 fireEvent.change(screen.getByLabelText('Status'),{target:{value:'Active'}});
 fireEvent.click(screen.getByRole('button',{name:'Save changes'}));await screen.findByText('Project saved.');expect(mutate).toHaveBeenCalledWith('projects/1',expect.objectContaining({name:'Updated kitchen',assigned_employee:9,status:'Active'}),'PATCH');expect(screen.getByRole('heading',{name:'Updated kitchen'})).toBeTruthy();
});
it('changes phase and renders phase history with customer identity',async()=>{
 render(<ProjectsPage/>);fireEvent.click(await screen.findByRole('button',{name:'Kitchen'}));await screen.findByRole('heading',{name:'Project information'});
 fireEvent.change(screen.getByLabelText('Phase'),{target:{value:'Execution'}});fireEvent.change(screen.getByLabelText('Reason'),{target:{value:'Site approved'}});fireEvent.click(screen.getByRole('button',{name:'Change phase'}));
 await screen.findByText('Phase updated.');expect(mutate).toHaveBeenCalledWith('projects/1/stage',{stage:'Execution',reason:'Site approved'});fireEvent.click(screen.getByRole('tab',{name:/Activity timeline/}));expect(await screen.findByText(/Site approved/)).toBeTruthy();expect(screen.getAllByText(/9800000001/).length).toBeGreaterThan(0);
});
it('loads reports with the same project filters',async()=>{
 project.expected_completion='2027-03-31';render(<ProjectReportsPage/>);await screen.findAllByText('Kitchen');expect(screen.getByRole('columnheader',{name:'Deadline'})).toBeTruthy();expect(screen.getByText('2027-03-31')).toBeTruthy();fireEvent.change(screen.getByLabelText('Status'),{target:{value:'Active'}});fireEvent.change(screen.getByLabelText('Created from'),{target:{value:'2026-12-01'}});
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

it('records a follow-up from the customer page using the selected inquiry',async()=>{
 const original=vi.mocked(get).getMockImplementation()!;
 vi.mocked(get).mockImplementation(async(path:string,params:any)=>path==='inquiries'?{results:[{id:8,branch:project.branch,customer_name:project.customer.name,assigned_employee:null,status:'Contacted',can_schedule:true}],total_pages:1} as any:original(path,params));
 render(<RecordFollowUpButton customerId={3}/>);
 fireEvent.click(screen.getByRole('button',{name:'Record follow-up'}));
 await waitFor(()=>expect(screen.getByRole('option',{name:/#8/})).toBeTruthy());
 fireEvent.change(screen.getByLabelText('Follow-up inquiry'),{target:{value:'8'}});
 fireEvent.change(await screen.findByLabelText('Follow-up date and time'),{target:{value:'2027-12-20T10:00'}});
 fireEvent.click(screen.getByRole('button',{name:'Save Follow-up'}));
 await waitFor(()=>expect(mutate).toHaveBeenCalledWith('follow-ups',expect.objectContaining({inquiry:8,action:'Call'})));
});
it('opens a project site visit and its report in the same page',async()=>{
 window.history.replaceState(null,'','/projects/1?tab=tasks');
 const work={id:12,title:'Measure site',work_type:'Site visit',status:'Assigned',priority:'Medium',branch:project.branch,customer:project.customer,assigned_employee:{id:9,name:'Site engineer'},due_at:'2027-01-01T10:00:00Z',created_at:'2026-12-18T10:00:00Z',created_by:'Owner',history:[],attachments:[],actions:['submit'],location:'Site A',outcome:'',next_action:'',next_date:null};
 const original=vi.mocked(get).getMockImplementation()!;
 vi.mocked(get).mockImplementation(async(path:string,params:any)=>path==='work'?{results:[work],count:1,total_pages:1} as any:path==='work/12'?work as any:original(path,params));
 render(<ProjectWork project={project} customer={project.customer} branch={project.branch}/>);
 fireEvent.click(await screen.findByRole('button',{name:'Open visit'}));
 const dialog=await screen.findByRole('dialog');
 await within(dialog).findByRole('heading',{name:'Assignment details'});
 fireEvent.click(within(dialog).getByRole('button',{name:'Submit work / visit report'}));
 expect(await within(dialog).findByLabelText(/Work performed \/ outcome/)).toBeTruthy();
 expect(window.location.pathname+window.location.search).toBe('/projects/1?tab=tasks');
});

it('assigns project work to multiple employees in the same branch',async()=>{
 const saved=vi.fn();
 render(<ProjectWorkAssignmentDrawer project={project} customer={project.customer} branch={project.branch} onClose={()=>{}} onSaved={saved}/>);
 fireEvent.change(screen.getByLabelText('Title / issue'),{target:{value:'Joint site measurement'}});
 fireEvent.click(screen.getByRole('button',{name:'Assigned employees'}));
 expect(screen.queryByRole('checkbox',{name:'Other branch employee'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Clear selection'}));
 fireEvent.click(screen.getByRole('button',{name:'Done'}));
 fireEvent.click(screen.getByRole('button',{name:'Assign work'}));
 expect(await screen.findByRole('alert')).toHaveProperty('textContent','Select at least one employee.');
 expect(mutate).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'Assigned employees'}));
 fireEvent.click(screen.getByRole('checkbox',{name:'Site engineer'}));
 fireEvent.click(screen.getByRole('checkbox',{name:'Architect'}));
 fireEvent.click(screen.getByRole('button',{name:'Done'}));
 fireEvent.click(screen.getByRole('button',{name:'Assign work'}));
 await waitFor(()=>expect(mutate).toHaveBeenCalledWith('work',expect.objectContaining({project:1,assigned_employee:9,assigned_employees:[9,10]})));
 await waitFor(()=>expect(saved).toHaveBeenCalledOnce());
});

it('provides a wide custom form column and synchronized top report scrollbar',async()=>{
 render(<ProjectReportsPage/>);
 await screen.findAllByText('Kitchen');
 const top=screen.getByRole('region',{name:'Report horizontal scroll'});
 const viewport=top.parentElement!.children[1] as HTMLElement;
 top.scrollLeft=320;fireEvent.scroll(top);
 expect(viewport.scrollLeft).toBe(320);
 viewport.scrollLeft=120;fireEvent.scroll(viewport);
 expect(top.scrollLeft).toBe(120);
 const customColumn=screen.getByRole('table').querySelectorAll('col')[17];
 expect(customColumn.style.width).toBe('640px');
 fireEvent.change(screen.getByLabelText('Search projects'),{target:{value:'Matte'}});
 await waitFor(()=>expect(get).toHaveBeenCalledWith('projects',expect.objectContaining({search:'Matte',page:1})));
 fireEvent.click(screen.getByRole('button',{name:'Clear'}));
 await waitFor(()=>expect(get).toHaveBeenCalledWith('projects',expect.objectContaining({search:'',status:'',page:1})));
});
