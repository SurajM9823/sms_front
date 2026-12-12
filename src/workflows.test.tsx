// @vitest-environment jsdom
import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {get,mutate} from './api/workspace';
import {useRoute,navigatePage} from './navigation';
import {WorkPage} from './pages/WorkPage';
import {SiteVisitsPage} from './pages/SiteVisitsPage';
import {SmsWorkflowPage} from './pages/SmsWorkflowPage';
import {ProjectWork} from './components/ProjectWork';

vi.mock('./api/workspace',()=>({get:vi.fn(),mutate:vi.fn(),exportRecords:vi.fn(),url:(path:string)=>`/api/workspace/${path}/`}));
vi.mock('./context/AuthContext',()=>({useAuth:()=>({user:{id:1}})}));
vi.mock('./context/WorkspaceContext',()=>({useWorkspace:()=>({data:{permissions:{manage_branches:true,manage_employees:true},branches:[{id:1,name:'Main',status:'Active'}],employees:[{id:9,user_id:2,name:'First engineer',branch_id:1,status:'Active'},{id:10,user_id:3,name:'Second engineer',branch_id:1,status:'Active'}]}})}));
vi.mock('./context/AppContext',()=>({useApp:()=>{const route=useRoute();return {activeSubTab:route.subTab,navigate:navigatePage}}}));
let work:any,rule:any,messages:any[],queuePaused:boolean;
const directory=(results:any[])=>({results,count:results.length,page:1,page_size:15,total_pages:1});
beforeEach(()=>{
  vi.clearAllMocks();window.history.replaceState(null,'','/work');queuePaused=false;
  work={id:7,title:'Measure kitchen',work_type:'Site visit',priority:'High',status:'Assigned',customer:{id:3,name:'Customer One',mobile:'9800000001'},branch:{id:1,name:'Main'},project:{id:4,name:'Kitchen'},assigned_employee:{id:9,name:'First engineer'},due_at:'2027-01-10T06:00:00Z',location:'Site A',instructions:'Check floor',outcome:'',next_action:'',next_date:null,occurred_at:null,created_at:'2026-12-10T10:00:00Z',created_by:'Owner',version:0,overdue:false,actions:['start','submit','reassign','cancel'],history:[],attachments:[]};
  rule={trigger:'customer_registered',label:'Customer welcome',audience:'Customer',enabled:false,template:'Welcome {customer}',delay_minutes:0,lead_minutes:60,send_hour:9};messages=[{id:5,trigger:'manual',recipient:'9800000001',recipient_name:'Customer',message:'Hello',scheduled_at:'2027-01-01T06:00:00Z',status:'Pending',detail:''}];
  vi.mocked(get).mockImplementation(async(path:string)=>{
    if(path==='work/7')return {...work} as any;
    if(path==='work')return directory([work]) as any;
    if(path==='customers')return directory([work.customer]) as any;
    if(path==='projects')return directory([{id:4,name:'Kitchen',branch:{id:1},customer:work.customer,site_address:'Site A',inquiry_id:null}]) as any;
    if(path==='inquiries')return directory([]) as any;
    if(path==='sms/rules')return {results:[rule],placeholders:['customer','organization'],timezone:'Asia/Kathmandu'} as any;
    if(path==='sms/policy')return {quiet_hours_enabled:true,quiet_start_hour:20,quiet_end_hour:8,timezone:'Asia/Kathmandu'} as any;
    if(path==='sms/messages')return directory(messages) as any;
    if(path==='sms/queue')return {paused:queuePaused,counts:{Pending:messages.filter(m=>m.status==='Pending').length},due:1,gateway:{ready:true,enabled:true,has_token:true,error:''},worker:{online:true,heartbeat_at:'2026-12-11T00:00:00Z',error:''},campaigns:[]} as any;
    if(path==='sms/audience')return {count:2,skipped:1} as any;
    if(path==='site-visits')return directory([{id:1,...work,project:'Kitchen',customer:work.customer,branch:'Main',type:'Site visit',occurred_at:'2026-12-10T06:00:00Z',employee:'First engineer',work_id:7,status:'Submitted',outcome:'Measured floor'}]) as any;
    return directory([]) as any;
  });
  vi.mocked(mutate).mockImplementation(async(path:string,data:any)=>{
    if(path==='work')return work;
    if(path==='work/7'){
      if(data.action==='reassign')work={...work,assigned_employee:{id:10,name:'Second engineer'},version:1,history:[{id:1,action:'reassign',actor:'Owner',notes:data.notes,created_at:'2026-12-11T00:00:00Z',snapshot:{employee:'Second engineer',status:'Assigned',outcome:''}}]};
      if(data.action==='submit')work={...work,...data,status:'Submitted',actions:[],version:1};return work;
    }
    if(path==='sms/rules'){rule={...rule,...data};return {results:[rule],placeholders:['customer','organization'],timezone:'Asia/Kathmandu'}}
    if(path==='sms/messages/5'){messages=[{...messages[0],status:'Cancelled'}];return messages[0]}
    if(path==='sms/queue/action'){if(data.action==='pause'||data.action==='resume')queuePaused=data.action==='pause';if(data.action==='cancel_pending')messages=messages.map(m=>({...m,status:'Cancelled'}));return {changed:1} as any}
    return {created:1} as any;
  });
});
afterEach(cleanup);

it('creates a linked project issue and opens its detail URL',async()=>{
  render(<WorkPage/>);fireEvent.click(screen.getByRole('button',{name:'Add work / site visit'}));
  fireEvent.change(screen.getByLabelText('Title / issue'),{target:{value:'Correct floor measurements'}});
  fireEvent.change(screen.getByLabelText('Work type',{selector:'select[required]'}),{target:{value:'Project issue'}});
  fireEvent.focus(screen.getByLabelText('Customer (optional)'));
  fireEvent.click(await screen.findByRole('option',{name:/Customer One/}));
  fireEvent.focus(screen.getByLabelText('Project (optional)'));
  fireEvent.click(await screen.findByRole('option',{name:/Kitchen/}));
  fireEvent.focus(screen.getByLabelText('Lead employee'));
  fireEvent.click(await within(await screen.findByRole('listbox',{name:'Lead employee options'})).findByRole('option',{name:'First engineer'}));
  fireEvent.click(screen.getByRole('button',{name:'Save work'}));
  await screen.findByRole('heading',{name:'Measure kitchen'});
  expect(window.location.pathname).toBe('/work/7');
  expect(mutate).toHaveBeenCalledWith('work',expect.objectContaining({title:'Correct floor measurements',work_type:'Project issue',project:4,customer:3,assigned_employee:9,request_id:expect.any(String)}));
});

it('creates an internal office task without a customer or project',async()=>{
  render(<WorkPage/>);fireEvent.click(screen.getByRole('button',{name:'Add work / site visit'}));
  fireEvent.change(screen.getByLabelText('Title / issue'),{target:{value:'Arrange archive files'}});
  fireEvent.change(screen.getByLabelText('Work type',{selector:'select[required]'}),{target:{value:'Office task'}});
  fireEvent.focus(screen.getByLabelText('Lead employee'));
  fireEvent.click(await within(await screen.findByRole('listbox',{name:'Lead employee options'})).findByRole('option',{name:'First engineer'}));
  fireEvent.click(screen.getByRole('button',{name:'Save work'}));
  await screen.findByRole('heading',{name:'Measure kitchen'});
  expect(mutate).toHaveBeenCalledWith('work',expect.objectContaining({title:'Arrange archive files',work_type:'Office task',customer:null,project:null,assigned_employee:9}));
});

it('reassigns work with a required reason and preserves history',async()=>{
  window.history.replaceState(null,'','/work/7');render(<WorkPage/>);
  fireEvent.click(await screen.findByRole('button',{name:'Reassign work'}));
  fireEvent.change(screen.getByLabelText('New employee'),{target:{value:'10'}});
  fireEvent.change(screen.getByLabelText('Review notes / reason'),{target:{value:'Specialist needed'}});
  fireEvent.click(screen.getByRole('button',{name:'Confirm reassign'}));
  await screen.findByText('Work updated.');
  expect(mutate).toHaveBeenCalledWith('work/7',expect.objectContaining({action:'reassign',version:0,assigned_employee:'10',notes:'Specialist needed'}));
  fireEvent.click(screen.getByRole('tab',{name:/Activity timeline/}));
  expect(await screen.findByText('Specialist needed')).toBeTruthy();
});

it('assigns work from a project detail drawer without navigating away',async()=>{
  window.history.replaceState(null,'','/projects/4');
  render(<ProjectWork project={{id:4,name:'Kitchen'}} customer={{id:3,name:'Customer One'}} branch={{id:1,name:'Main'}}/>);
  fireEvent.click(await screen.findByRole('button',{name:'Assign work'}));
  fireEvent.change(screen.getByLabelText('Title / issue'),{target:{value:'Check tile delivery'}});
  fireEvent.change(screen.getByLabelText('Work type'),{target:{value:'Project issue'}});
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'Assign work'}));
  await screen.findByText('Work assigned to the project.');
  expect(window.location.pathname).toBe('/projects/4');
  expect(mutate).toHaveBeenCalledWith('work',expect.objectContaining({title:'Check tile delivery',work_type:'Project issue',project:4,customer:3,branch:1,assigned_employee:9,request_id:expect.any(String)}));
});

it('submits an actual visit outcome and next action for review',async()=>{
  window.history.replaceState(null,'','/work/7');render(<WorkPage/>);
  fireEvent.click(await screen.findByRole('button',{name:'Submit work / visit report'}));
  fireEvent.change(screen.getByLabelText('Work performed / outcome'),{target:{value:'Measured the site'}});
  fireEvent.change(screen.getByLabelText('Next action'),{target:{value:'Prepare quote'}});
  fireEvent.click(screen.getByRole('button',{name:'Confirm submit'}));await screen.findByText('Work updated.');
  expect(mutate).toHaveBeenCalledWith('work/7',expect.objectContaining({action:'submit',outcome:'Measured the site',next_action:'Prepare quote',occurred_at:expect.stringContaining('T')}));
  expect(screen.queryByRole('button',{name:'Approve work'})).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'Back to work'}));
  await screen.findByText('Submitted');
  expect(window.location.pathname).toBe('/work');
});

it('displays site reports and sends the selected actual-date filters',async()=>{
  window.history.replaceState(null,'','/site-visits');render(<SiteVisitsPage/>);await screen.findByText('Measured floor');
  fireEvent.change(screen.getByLabelText('Visit from'),{target:{value:'2026-12-01'}});
  await waitFor(()=>expect(get).toHaveBeenCalledWith('site-visits',expect.objectContaining({from:'2026-12-01'}),expect.any(AbortSignal)));
});

it('saves server-backed automation switches and templates',async()=>{
  window.history.replaceState(null,'','/sms/automation');render(<SmsWorkflowPage/>);
  fireEvent.click(await screen.findByLabelText('Enable customer welcome'));
  fireEvent.change(screen.getByLabelText('Message template'),{target:{value:'Hello {customer}, welcome to {organization}'}});
  fireEvent.click(screen.getByRole('button',{name:'Save customer welcome'}));await screen.findByText('Rule and template saved.');
  expect(mutate).toHaveBeenCalledWith('sms/rules',expect.objectContaining({trigger:'customer_registered',enabled:true,template:'Hello {customer}, welcome to {organization}'}),'PATCH');
});

it('queues a manually scheduled message and opens persistent history',async()=>{
  window.history.replaceState(null,'','/sms/campaigns');render(<SmsWorkflowPage/>);
  fireEvent.change(screen.getByLabelText(/Recipient mobile numbers/),{target:{value:'9800000001'}});
  fireEvent.change(screen.getByLabelText('Message',{selector:'textarea'}),{target:{value:'Scheduled greeting'}});
  fireEvent.change(screen.getByLabelText('Schedule date and time (optional)'),{target:{value:'2027-01-02T10:00'}});
  fireEvent.click(screen.getByRole('button',{name:'Schedule messages'}));await screen.findByText('Hello');
  expect(mutate).toHaveBeenCalledWith('sms/messages',expect.objectContaining({recipients:['9800000001'],message:'Scheduled greeting',scheduled_at:expect.stringContaining('T'),request_id:expect.any(String)}));
  expect(window.location.pathname).toBe('/sms/history');
  fireEvent.click(screen.getByRole('button',{name:'Cancel message'}));await screen.findByText('Cancelled');
});

it('retains a failed message and reuses its request reference on retry',async()=>{
  window.history.replaceState(null,'','/sms/campaigns');render(<SmsWorkflowPage/>);
  fireEvent.change(screen.getByLabelText(/Recipient mobile numbers/),{target:{value:'9800000001'}});
  fireEvent.change(screen.getByLabelText('Message',{selector:'textarea'}),{target:{value:'Please retain this message'}});
  vi.mocked(mutate).mockRejectedValueOnce(new Error('Connection interrupted'));
  fireEvent.click(screen.getByRole('button',{name:'Queue messages'}));await screen.findByText('Connection interrupted');
  expect((screen.getByLabelText('Message',{selector:'textarea'}) as HTMLTextAreaElement).value).toBe('Please retain this message');
  fireEvent.click(screen.getByRole('button',{name:'Queue messages'}));await screen.findByText('Hello');
  const calls=vi.mocked(mutate).mock.calls.filter(([path])=>path==='sms/messages');
  expect(calls).toHaveLength(2);expect((calls[0][1] as any).request_id).toBe((calls[1][1] as any).request_id);
});

it('queues all customers in one campaign without manually entering numbers',async()=>{
  window.history.replaceState(null,'','/sms/campaigns');render(<SmsWorkflowPage/>);
  fireEvent.change(screen.getByLabelText('Send to'),{target:{value:'all_customers'}});
  await screen.findByText(/2 unique recipients/);
  fireEvent.change(screen.getByLabelText('Message',{selector:'textarea'}),{target:{value:'Customer campaign'}});
  vi.mocked(mutate).mockResolvedValueOnce({created:2,campaign_id:77});
  fireEvent.click(screen.getByRole('button',{name:'Queue messages'}));await screen.findByText('Hello');
  expect(mutate).toHaveBeenCalledWith('sms/messages',expect.objectContaining({audience:'all_customers',message:'Customer campaign',recipients:[]}));
  expect(window.location.pathname+window.location.search).toBe('/sms/history?campaign=77');
  expect(get).toHaveBeenCalledWith('sms/messages',expect.objectContaining({campaign:'77'}),expect.any(AbortSignal));
});

it('pauses the queue and cancels selected pending messages',async()=>{
  window.history.replaceState(null,'','/sms/history');render(<SmsWorkflowPage/>);
  await screen.findByText('Hello');fireEvent.click(screen.getByRole('button',{name:'Pause sending'}));
  await screen.findByRole('button',{name:'Resume sending'});
  expect(mutate).toHaveBeenCalledWith('sms/queue/action',{action:'pause'});
  fireEvent.click(screen.getByLabelText('Select all messages on page'));
  fireEvent.click(screen.getByRole('button',{name:'Cancel selected pending'}));await screen.findByText('Cancelled');
  expect(mutate).toHaveBeenCalledWith('sms/queue/action',{action:'cancel_pending',ids:[5]});
});
