// @vitest-environment jsdom
import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {OrganizationsPage} from './pages/OrganizationsPage';
import {OrganizationSwitcher} from './components/OrganizationSwitcher';
import {get,mutate} from './api/workspace';

const mocks=vi.hoisted(()=>({select:vi.fn()}));
vi.mock('./context/AuthContext',()=>({useAuth:()=>({user:{id:1,organization:{id:1,name:'Company A'},read_only:false},selectOrganization:mocks.select})}));
vi.mock('./api/workspace',()=>({get:vi.fn(),mutate:vi.fn(),exportRecords:vi.fn()}));
const options={organizations:[{id:1,name:'Company A',group_id:null,group_name:'',access_role:'admin',branches:[{id:11,name:'A branch',status:'Active'}]},{id:2,name:'Company B',group_id:7,group_name:'Parent Group',access_role:'admin',branches:[{id:22,name:'B branch',status:'Active'}]}],groups:[{id:7,name:'Parent Group',can_manage:true}],can_create_group:true};
beforeEach(()=>{
  window.history.replaceState(null,'','/organizations');vi.clearAllMocks();
  vi.mocked(get).mockImplementation(async(path)=>{
    if(path==='organizations')return options as never;
    if(path==='groups/overview')return {results:[{id:2,name:'Company B',group:'Parent Group',branches:1,employees:2,customers:3,inquiries:4,projects:1,work:1,sms:2,sales_count:1,sales_total:'250.00'}]} as never;
    if(path==='groups/records')return {results:[{id:8,organization_id:2,organization:'Company B',branch:'B branch',name:'INV-8',contact:'Buyer B',status:'',amount:'250',date:'2026-12-17',url:'/sales'}],count:1,page:1,page_size:15,total_pages:1} as never;
    if(path.includes('memberships'))return {members:[{id:1,username:'owner',role:'admin'}],assignments:[]} as never;
    throw Error(path);
  });
  vi.mocked(mutate).mockResolvedValue({});mocks.select.mockResolvedValue(undefined);
});
afterEach(cleanup);
it('uses organization and branch filters in consolidated records and summary',async()=>{
  render(<OrganizationsPage/>);
  await screen.findByText('INV-8');
  fireEvent.change(screen.getByLabelText('Organization filter'),{target:{value:'2'}});
  fireEvent.change(screen.getByLabelText('Branch filter'),{target:{value:'22'}});
  fireEvent.change(screen.getByLabelText('Sort records'),{target:{value:'amount_desc'}});
  await waitFor(()=>expect(get).toHaveBeenCalledWith('groups/records',expect.objectContaining({organization:'2',branch:'22',sort:'amount_desc'}),expect.any(AbortSignal)));
  await waitFor(()=>expect(get).toHaveBeenCalledWith('groups/overview',expect.objectContaining({organization:'2',branch:'22'}),expect.any(AbortSignal)));
});
it('switches to a record’s owning company before opening its page',async()=>{
  render(<OrganizationsPage/>);
  fireEvent.click(await screen.findByText('INV-8'));
  await waitFor(()=>expect(mocks.select).toHaveBeenCalledWith(2,'/sales'));
});
it('creates a company group from an independent owned organization',async()=>{
  render(<OrganizationsPage/>);
  fireEvent.click(await screen.findByRole('button',{name:'Create group'}));
  fireEvent.change(screen.getByLabelText('Name'),{target:{value:'New Parent'}});
  fireEvent.click(screen.getByRole('button',{name:'Save'}));
  await waitFor(()=>expect(mutate).toHaveBeenCalledWith('groups',{name:'New Parent',organization:1}));
});
it('grants an existing account reporting access for an entire group',async()=>{
  render(<OrganizationsPage/>);
  fireEvent.click(await screen.findByRole('button',{name:'Manage access'}));
  fireEvent.change(screen.getByLabelText('Existing account username'),{target:{value:'reporter'}});
  fireEvent.change(screen.getByLabelText('Access role'),{target:{value:'viewer'}});
  fireEvent.click(screen.getByRole('button',{name:'Save'}));
  await waitFor(()=>expect(mutate).toHaveBeenCalledWith('groups/7/memberships',expect.objectContaining({username:'reporter',role:'viewer',organization:undefined})));
});
it('selects a company from the top bar and shows all-organizations selection on group pages',async()=>{
  render(<OrganizationSwitcher/>);
  const select=await screen.findByLabelText('Current organization');
  expect((select as HTMLSelectElement).value).toBe('all');
  fireEvent.change(select,{target:{value:'2'}});
  await waitFor(()=>expect(mocks.select).toHaveBeenCalledWith(2));
});
it('shows permission errors instead of opening an inaccessible company',async()=>{
  mocks.select.mockRejectedValueOnce(new Error('Access revoked'));
  render(<OrganizationsPage/>);
  fireEvent.click(await screen.findByText('INV-8'));
  expect(await screen.findByRole('alert')).toHaveProperty('textContent','Access revoked');
});
