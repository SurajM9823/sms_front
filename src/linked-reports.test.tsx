// @vitest-environment jsdom
import React from 'react';
import {afterEach,beforeEach,it,expect,vi} from 'vitest';
import {cleanup,render,screen,fireEvent,waitFor,within} from '@testing-library/react';
import {EmployeeReports} from './pages/EmployeeReports';
import {get,mutate} from './api/workspace';
vi.mock('./api/workspace',()=>({get:vi.fn(),mutate:vi.fn(),exportRecords:vi.fn()}));
vi.mock('./context/AuthContext',()=>({useAuth:()=>({user:{id:3,branch:{id:1,name:'Main'}}})}));
vi.mock('./context/WorkspaceContext',()=>({useWorkspace:()=>({data:{permissions:{manage_employees:false,view_all_branches:false},branches:[{id:1,name:'Main'}],employees:[{id:9,user_id:3,name:'Employee',branch_id:1,status:'Active'}]}})}));
const work={key:'work:7',id:7,kind:'work',title:'Measure kitchen',type:'Site visit',customer:'Customer One',customer_id:4,mobile:'9800000001',project:'Kitchen',status:'Submitted',date:'2026-12-12T10:00:00Z',date_basis:'Actual visit',location:'Site A',people:'Owner',discussed:'Tile layout',outcome:'Measured',next_action:'Quote',next_date:'2026-12-15',url:'/work/7',files:[]};
let reports:any[],fail:boolean;
const directory=(results:any[])=>({results,count:results.length,page:1,page_size:15,total_pages:1});
beforeEach(()=>{
 vi.clearAllMocks();fail=false;reports=[];window.history.replaceState(null,'','/employees/daily');
 vi.mocked(get).mockImplementation(async(path:string,params:any)=>{
  if(path.endsWith('/sources')){
   if(fail)throw new Error('Unable to load recorded work');
   return {results:[work],count:1,summary:path.includes('/field/')?{customer_or_org:'Customer One',location:'Site A',purpose:'Site visit',work_details:'Tile layout',outcome:'Measured',next_follow_up:'2026-12-15'}:{work_completed:'Measure kitchen · Customer One · Submitted\nMeasured',work_pending:'',remarks:''}} as any;
  }
  if(path==='reports/daily/5'||path==='reports/field/5')return {...reports[0],history:[{id:1,actor:'Employee',reason:'',created_at:work.date,data:reports[0]}]} as any;
  return directory(reports) as any;
 });
 vi.mocked(mutate).mockImplementation(async(path:string,data:any)=>{
  if(path==='reports/daily'||path==='reports/field'){const record={id:5,employee_id:9,employee_name:'Employee',branch_id:1,branch_name:'Main',...data,work_completed:data.work_completed||'Measure kitchen · Measured',linked_sources:data.source_mode==='manual'?[]:[work],revision:0};reports=[record];return record as any}
  return {} as any;
 });
});
afterEach(cleanup);

it('automatically loads work for the selected employee and saves links without retyping the narrative',async()=>{
 render(<EmployeeReports kind="daily"/>);fireEvent.click(screen.getByRole('button',{name:'Add daily report'}));
 const dialog=screen.getByRole('dialog');fireEvent.change(within(dialog).getByLabelText('Employee'),{target:{value:'9'}});
 await within(dialog).findByRole('link',{name:'Measure kitchen'});
 expect((within(dialog).getByLabelText('Report entry') as HTMLSelectElement).value).toBe('auto');
 fireEvent.click(within(dialog).getByRole('button',{name:'Save report'}));
 await waitFor(()=>expect(mutate).toHaveBeenCalledWith('reports/daily',expect.objectContaining({source_mode:'auto',employee:'9',work_completed:''}),'POST'));
 await screen.findByRole('cell',{name:/Measure kitchen/});
});

it('fills fields explicitly from source summaries and supports selected evidence',async()=>{
 render(<EmployeeReports kind="field"/>);fireEvent.click(screen.getByRole('button',{name:'Add field report'}));
 const dialog=screen.getByRole('dialog');fireEvent.change(within(dialog).getByLabelText('Employee'),{target:{value:'9'}});
 await within(dialog).findByRole('link',{name:'Measure kitchen'});
 fireEvent.click(within(dialog).getByRole('button',{name:'Use recorded work'}));
 expect((within(dialog).getByLabelText('customer or org') as HTMLTextAreaElement).value).toBe('Customer One');
 expect((within(dialog).getByLabelText('work details') as HTMLTextAreaElement).value).toBe('Tile layout');
 fireEvent.change(within(dialog).getByLabelText('Report entry'),{target:{value:'selected'}});
 await waitFor(()=>expect(within(dialog).getByLabelText('Include Measure kitchen')).toBeTruthy());
 fireEvent.click(within(dialog).getByRole('button',{name:'Save report'}));
 await waitFor(()=>expect(mutate).toHaveBeenCalledWith('reports/field',expect.objectContaining({source_mode:'selected',source_keys:['work:7'],customer_or_org:'Customer One'}),'POST'));
});

it('opens saved source records and retains the report history',async()=>{
 reports=[{id:5,employee_id:9,employee_name:'Employee',branch_name:'Main',date:'2026-12-12',work_completed:'Measured',source_mode:'auto',revision:0,linked_sources:[work]}];
 render(<EmployeeReports kind="daily"/>);fireEvent.click(await screen.findByRole('button',{name:'View'}));
 const dialog=screen.getByRole('dialog');await within(dialog).findByText('Report history');
 fireEvent.click(within(dialog).getAllByRole('button',{name:'Measure kitchen'})[0]);
 expect(window.location.pathname).toBe('/work/7');
});

it('requires a reason when changing a linked report and sends its current revision',async()=>{
 reports=[{id:5,employee_id:9,employee_name:'Employee',branch_name:'Main',date:'2026-12-12',work_completed:'Measured',source_mode:'auto',revision:2,linked_sources:[work]}];
 render(<EmployeeReports kind="daily"/>);fireEvent.click(await screen.findByRole('button',{name:'Edit'}));
 const dialog=screen.getByRole('dialog');await within(dialog).findByRole('link',{name:'Measure kitchen'});
 fireEvent.change(within(dialog).getByLabelText('Change reason'),{target:{value:'Added details'}});
 fireEvent.click(within(dialog).getByRole('button',{name:'Save report'}));
 await waitFor(()=>expect(mutate).toHaveBeenCalledWith('reports/daily/5',expect.objectContaining({revision:2,reason:'Added details',source_mode:'selected',source_keys:['work:7']}),'PATCH'));
});

it('shows source loading failures without discarding manually entered notes',async()=>{
 fail=true;render(<EmployeeReports kind="daily"/>);fireEvent.click(screen.getByRole('button',{name:'Add daily report'}));
 const dialog=screen.getByRole('dialog');fireEvent.change(within(dialog).getByLabelText('remarks'),{target:{value:'Keep this note'}});fireEvent.change(within(dialog).getByLabelText('Employee'),{target:{value:'9'}});
 await within(dialog).findByText('Unable to load recorded work');
 expect((within(dialog).getByLabelText('remarks') as HTMLTextAreaElement).value).toBe('Keep this note');
 fireEvent.change(within(dialog).getByLabelText('Report entry'),{target:{value:'manual'}});
 expect((within(dialog).getByLabelText('work completed') as HTMLTextAreaElement).required).toBe(true);
});
