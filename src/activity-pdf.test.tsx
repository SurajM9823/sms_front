// @vitest-environment jsdom
import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {ProjectDetail} from './components/ProjectDetail';
import {WorkPage} from './pages/WorkPage';
import {ActivityTimeline} from './components/ActivityTimeline';
import {PdfDownloadButton} from './components/PdfDownloadButton';
import {get,downloadPdf} from './api/workspace';

vi.mock('./api/workspace',()=>({get:vi.fn(),mutate:vi.fn(),downloadPdf:vi.fn(),exportRecords:vi.fn()}));
vi.mock('./context/WorkspaceContext',()=>({useWorkspace:()=>({data:{permissions:{manage_employees:true,manage_branches:true},branches:[{id:1,name:'Main',status:'Active'}],employees:[]}})}));
vi.mock('./context/AuthContext',()=>({useAuth:()=>({user:{id:1,is_employee:false}})}));
vi.mock('./context/AppContext',()=>({useApp:()=>({effectiveBranchId:'all'})}));
const project={id:1,name:'Bathroom project',customer:{id:3,name:'Customer',mobile:'9800000001'},branch:{id:1,name:'Main'},project_type:null,project_type_id:null,stage:null,stage_id:null,status:'Active',site_address:'Teku',expected_quantity:null,quantity_unit:'',estimated_value:null,currency:'NPR',expected_completion:null,notes:'',assigned_employee:null,created_at:'2026-12-18T05:00:00Z',updated_at:'2026-12-18T05:00:00Z',contacts:[],attachments:[],stage_history:[],activities:[{id:8,type:'Site visit',notes:'Measured site',occurred_at:'2026-12-18T06:00:00Z',recorded_by:'Engineer'}]};
const work={id:7,title:'Measure the site',work_type:'Site visit',priority:'Medium',branch:{id:1,name:'Main'},customer:project.customer,project:{id:1,name:project.name},assigned_employee:{id:9,name:'Engineer'},assigned_employees:[{id:9,name:'Engineer'}],due_at:'2026-12-18T06:00:00Z',location:'Teku',instructions:'',outcome:'Measured',next_action:'Quote',next_date:null,occurred_at:'2026-12-18T06:00:00Z',version:1,status:'Submitted',created_by:'Owner',created_at:'2026-12-18T05:00:00Z',actions:[],attachments:[],history:[{id:9,action:'submit',actor:'Engineer',notes:'Visit complete',created_at:'2026-12-18T06:00:00Z',snapshot:{status:'Submitted',outcome:'Measured'}}]};
beforeEach(()=>{
  vi.clearAllMocks();window.history.replaceState(null,'','/projects/1');
  vi.mocked(downloadPdf).mockResolvedValue(undefined);
  vi.mocked(get).mockImplementation(async(path)=>{
    if(path==='projects/1')return project as never;
    if(path==='project-catalogs')return {types:[],stages:[]} as never;
    if(path==='work/7')return work as never;
    return {results:[],count:0,page:1,page_size:15,total_pages:1} as never;
  });
});
afterEach(cleanup);

it('downloads a full project and an individual project activity from its detail page',async()=>{
  render(<ProjectDetail id={1} onClose={()=>{}}/>);
  fireEvent.click(await screen.findByRole('button',{name:'Download project PDF'}));
  await waitFor(()=>expect(downloadPdf).toHaveBeenCalledWith('projects/1/pdf',{},'project-1-report.pdf'));
  fireEvent.click(screen.getByRole('tab',{name:/Activity timeline/}));
  fireEvent.click(await screen.findByRole('button',{name:'Download PDF: Site visit'}));
  await waitFor(()=>expect(downloadPdf).toHaveBeenCalledWith('projects/1/pdf',{activity:'activity-8'},'activity-activity-8.pdf'));
});

it('downloads visit details and the selected saved work event',async()=>{
  window.history.replaceState(null,'','/work/7?tab=activity');
  render(<WorkPage/>);
  fireEvent.click(await screen.findByRole('button',{name:'Download visit / work PDF'}));
  await waitFor(()=>expect(downloadPdf).toHaveBeenCalledWith('work/7/pdf',{},'work-7-report.pdf'));
  fireEvent.click(await screen.findByRole('button',{name:'Download PDF: Submit work / visit report'}));
  await waitFor(()=>expect(downloadPdf).toHaveBeenCalledWith('work/7/pdf',{activity:'event-9'},'activity-event-9.pdf'));
});

it('shows download failures and permits a retry',async()=>{
  vi.mocked(downloadPdf).mockRejectedValueOnce(new Error('Access to this report was revoked'));
  render(<PdfDownloadButton path="work/7/pdf"/>);
  fireEvent.click(screen.getByRole('button',{name:'Download PDF'}));
  expect((await screen.findByRole('alert')).textContent).toContain('Access to this report was revoked');
  fireEvent.click(screen.getByRole('button',{name:'Download PDF'}));
  await waitFor(()=>expect(downloadPdf).toHaveBeenCalledTimes(2));
});

it('only adds an icon to timeline entries that have a downloadable report',()=>{
  render(<ActivityTimeline emptyText="Empty" items={[{id:'one',title:'Saved event',date:'2026-12-18',pdfPath:'work/7/pdf',pdfActivity:'event-9'},{id:'two',title:'Other event',date:'2026-12-17'}]}/>);
  expect(screen.getByRole('button',{name:'Download PDF: Saved event'})).toBeTruthy();
  expect(screen.queryByRole('button',{name:'Download PDF: Other event'})).toBeNull();
});
