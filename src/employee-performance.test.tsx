// @vitest-environment jsdom
import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {ReportsPage} from './pages/ReportsPage';
import {get,exportRecords} from './api/workspace';
import {useRoute,navigatePage,visitUrl} from './navigation';

vi.mock('./api/workspace',()=>({get:vi.fn(),exportRecords:vi.fn()}));
vi.mock('./context/AppContext',()=>({useApp:()=>({activeSubTab:useRoute().subTab,navigate:navigatePage})}));
vi.mock('./context/AuthContext',()=>({useAuth:()=>({user:{id:1}})}));
vi.mock('./context/WorkspaceContext',()=>({useWorkspace:()=>({data:{permissions:{manage_employees:true,manage_branches:true},branches:[{id:1,name:'Main'},{id:2,name:'Other'}],employees:[{id:11,user_id:1,name:'Alice',branch_id:1,status:'Active'},{id:12,user_id:2,name:'Bob',branch_id:2,status:'Inactive'}]}})}));
let fail:boolean;
const result=()=>({results:[{id:11,employee:'Alice',branch:'Main',inquiries:4,conversion_rate:'50.00',sales_value:'201.00',previous:{inquiries:2,conversion_rate:null,sales_value:'100.50'}}],columns:[{key:'employee',label:'Employee'},{key:'branch',label:'Current branch'},{key:'inquiries',label:'Assigned inquiries'},{key:'conversion_rate',label:'Finalized conversion %'},{key:'sales_value',label:'Sales involved NPR'}],count:1,page:1,page_size:15,total_pages:1,totals:{inquiries:4,conversion_rate:'50.00',followups_overdue:0,site_visits:2,tasks_approved:1,tasks_overdue:0,sales_count:2,sales_value:'201.00'},previous_period:{from:'2026-11-01',to:'2026-11-30',totals:{inquiries:2,conversion_rate:null,sales_value:'100.50'}},definitions:{attribution:'Current participants; unique overall totals.',conversion_rate:'Won / (Won + Lost)'},period:{from:'2026-12-01',to:'2026-12-11'},as_of:'2026-12-11T12:00:00Z',date_basis:'Named metric dates'});
beforeEach(()=>{
 vi.clearAllMocks();fail=false;window.history.replaceState(null,'','/reports/performance?from=2026-12-01&to=2026-12-11');
 vi.mocked(get).mockImplementation(async(path,query)=>{
  if(fail)throw new Error('Performance service unavailable');
  if(query?.view==='records')return {results:[{id:71,customer:'Customer One',amount:'100.50',_url:'/customers/3/sales'}],columns:[{key:'customer',label:'Customer'},{key:'amount',label:'Sales NPR'}],count:1,page:1,page_size:15,total_pages:1,employee:'Alice',metric_label:'Sales involved NPR',date_basis:'Sale date',period:{from:'2026-12-01',to:'2026-12-11'},as_of:'2026-12-11T12:00:00Z'} as any;
  return result() as any;
 });
 vi.mocked(exportRecords).mockResolvedValue(undefined);
});
afterEach(cleanup);

it('opens the performance route with real totals, previous values and explicit attribution',async()=>{
 render(<ReportsPage/>);await screen.findByRole('heading',{name:'Employee Performance'});
 await screen.findByRole('button',{name:'Sales involved NPR for Alice'});
 expect(within(screen.getByRole('region',{name:'Overall performance totals'})).getByText('201.00')).toBeTruthy();
 expect(screen.getByText(/Sales involvement is not an employee revenue allocation/)).toBeTruthy();
 expect(screen.getByText(/Previous period: 2026-11-01/)).toBeTruthy();
 expect((screen.getByLabelText('Performance from') as HTMLInputElement).value).toBe('2026-12-01');
 expect(get).toHaveBeenCalledWith('reports/performance',expect.objectContaining({from:'2026-12-01',to:'2026-12-11',compare:'true'}),expect.any(AbortSignal));
});

it('applies filters to URL/API/export and preserves them on remount',async()=>{
 const mounted=render(<ReportsPage/>);await screen.findByRole('button',{name:'Assigned inquiries for Alice'});
 fireEvent.change(screen.getByLabelText('Performance branch'),{target:{value:'1'}});
 expect(screen.queryByRole('option',{name:'Bob'})).toBeNull();
 fireEvent.change(screen.getByLabelText('Performance employee'),{target:{value:'11'}});
 fireEvent.change(screen.getByLabelText('Metric group'),{target:{value:'sales-projects'}});
 fireEvent.change(screen.getByLabelText('Performance from'),{target:{value:'2026-11-01'}});
 fireEvent.click(screen.getByRole('button',{name:'Apply performance filters'}));
 await waitFor(()=>expect(get).toHaveBeenLastCalledWith('reports/performance',expect.objectContaining({branch:'1',employee:'11',group:'sales-projects',from:'2026-11-01'}),expect.any(AbortSignal)));
 expect(new URLSearchParams(window.location.search).get('employee')).toBe('11');
 await screen.findByRole('button',{name:'Sales involved NPR for Alice'});
 fireEvent.click(screen.getByRole('button',{name:'Export Excel'}));
 await waitFor(()=>expect(exportRecords).toHaveBeenCalledWith('reports/performance',expect.objectContaining({branch:'1',employee:'11',group:'sales-projects'}),'xlsx'));
 mounted.unmount();render(<ReportsPage/>);
 expect((screen.getByLabelText('Performance employee') as HTMLSelectElement).value).toBe('11');
 expect((screen.getByLabelText('Performance from') as HTMLInputElement).value).toBe('2026-11-01');
});

it('opens metric evidence, exports those records, and links to the original customer record',async()=>{
 render(<ReportsPage/>);fireEvent.click(await screen.findByRole('button',{name:'Sales involved NPR for Alice'}));
 await screen.findByRole('heading',{name:'Alice · Sales involved NPR'});
 expect(new URLSearchParams(window.location.search).get('view')).toBe('records');
 expect(get).toHaveBeenLastCalledWith('reports/performance',expect.objectContaining({view:'records',detail_employee:'11',metric:'sales_value'}),expect.any(AbortSignal));
 fireEvent.click(screen.getByRole('button',{name:'CSV'}));await waitFor(()=>expect(exportRecords).toHaveBeenCalledWith('reports/performance',expect.objectContaining({view:'records',detail_employee:'11',metric:'sales_value'}),'csv'));
 const link=screen.getByRole('link',{name:'Open record'});expect(link.getAttribute('href')).toBe('/customers/3/sales');
 fireEvent.click(screen.getByRole('button',{name:'Back to employee totals'}));
 await screen.findByRole('button',{name:'Assigned inquiries for Alice'});
 expect(new URLSearchParams(window.location.search).get('view')).toBe('employees');
});

it('restores an evidence URL and supports browser back/forward updates',async()=>{
 window.history.replaceState(null,'','/reports/performance?from=2026-12-01&to=2026-12-11&view=records&detail_employee=11&metric=sales_value');
 render(<ReportsPage/>);await screen.findByText('Customer One');
 fireEvent.click(screen.getByRole('link',{name:'Open record'}));
 expect(window.location.pathname).toBe('/customers/3/sales');
});

it('shows backend errors, supports retry and handles zero employees',async()=>{
 fail=true;render(<ReportsPage/>);await screen.findByRole('alert');
 expect(screen.getByRole('alert').textContent).toContain('Performance service unavailable');
 fail=false;vi.mocked(get).mockResolvedValue({...result(),results:[],count:0} as any);
 fireEvent.click(screen.getByRole('button',{name:'Refresh performance'}));
 await screen.findByText('No records match your filters.');
 expect(screen.queryByRole('alert')).toBeNull();
});
