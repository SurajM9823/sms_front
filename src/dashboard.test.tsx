// @vitest-environment jsdom
import React from 'react';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {get} from './api/workspace';
import {DashboardPage} from './pages/DashboardPage';
vi.mock('./api/workspace',()=>({get:vi.fn(),mutate:vi.fn()}));
vi.mock('./context/AuthContext',()=>({useAuth:()=>({user:{id:1}})}));
vi.mock('./context/ChatContext',()=>({useChat:()=>({unreadCount:2})}));
vi.mock('./context/WorkspaceContext',()=>({useWorkspace:()=>({data:{permissions:{manage_employees:true},branches:[{id:1,name:'Main'}],employees:[]}})}));
const directory={results:[],count:0,page:1,page_size:15,total_pages:1};
beforeEach(()=>{window.history.replaceState({},'','/dashboard?from=2026-12-01&to=2026-12-12');vi.clearAllMocks();vi.mocked(get).mockImplementation(async(path,query)=>{
 if(path==='calendar/events')return {...directory,truncated:false} as never;
 if(path==='notifications')return {...directory,unread_count:3} as never;
 if(path==='reports/performance')return directory as never;
 if(query?.section==='overview')return {scope:'Organization',departments:['Sales'],cards:[{key:'sales',label:'Recorded sales NPR',value:'25000.00',previous:'12500.00',change:'100.0'}]} as never;
 if(query?.section==='sales')return {total:'25000.00',count:4,trend:[{label:'2026-12-12',value:'25000.00',count:4}],branches:[],categories:[]} as never;
 if(query?.section==='crm')return {stages:[],sources:[],conversion:{rate:null,won:0,lost:0},followups:{statuses:[],outcomes:[],completion_rate:null,rescheduled:0}} as never;
 if(query?.section==='projects')return {attention:[],health:[]} as never;
 if(query?.section==='operations')return {today:'2026-12-12',counts:{'Overdue tasks':2},alerts:[],missing:[]} as never;
 if(query?.section==='customers')return {recent:[],active:[],repeat_customers:0,multiple_inquiries:0,lost_opportunities:0} as never;
 if(query?.section==='communications')return {sms_available:false} as never;
 return {...directory,columns:[]} as never;
})});
afterEach(cleanup);
it('uses the shared calendar and live modules without fabricated unavailable metrics',async()=>{
 render(<DashboardPage/>);
 expect(await screen.findByText('25000.00')).toBeTruthy();
 expect(screen.getByLabelText('Dashboard calendar')).toBeTruthy();
 expect(screen.getByRole('heading',{name:'Employee performance'})).toBeTruthy();
 expect(screen.getByRole('heading',{name:'Unavailable metrics'})).toBeTruthy();
 expect(await screen.findByText('Finalized conversion:',{exact:false})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:/Recorded sales NPR/}));
 await screen.findByRole('heading',{name:'Dashboard records'});
 await waitFor(()=>expect(get).toHaveBeenCalledWith('dashboard',expect.objectContaining({section:'records',metric:'sales',from:'2026-12-01'}),expect.any(AbortSignal)));
});
it('keeps filters in the address and isolates a failed widget',async()=>{
 const original=vi.mocked(get).getMockImplementation()!;
 vi.mocked(get).mockImplementation(async(path,query,signal)=>{if(path==='dashboard'&&query?.section==='sales')throw new Error('Sales unavailable');return original(path,query,signal)});
 render(<DashboardPage/>);
 await screen.findByText('Sales unavailable');
 expect(screen.getByLabelText('Dashboard calendar')).toBeTruthy();
 fireEvent.change(screen.getByLabelText('Dashboard department'),{target:{value:'Sales'}});
 await waitFor(()=>expect(window.location.search).toContain('department=Sales'));
 await waitFor(()=>expect(get).toHaveBeenCalledWith('calendar/events',expect.objectContaining({department:'Sales'}),expect.any(AbortSignal)));
});
