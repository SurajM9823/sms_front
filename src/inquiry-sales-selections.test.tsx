// @vitest-environment jsdom
import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {InquiryRegistration} from './components/InquiryRegistration';
import {RecordSale,SalesHistory} from './components/SalesWorkspace';
import {get,mutate} from './api/workspace';

vi.mock('./api/workspace',()=>({get:vi.fn(),mutate:vi.fn()}));
vi.mock('./context/WorkspaceContext',()=>({useWorkspace:()=>({data:{branches:[{id:1,name:'Main',status:'Active'},{id:2,name:'Other',status:'Active'}],employees:[{id:11,name:'First employee',branch_id:1,status:'Active'},{id:12,name:'Second employee',branch_id:1,status:'Active'},{id:13,name:'Other employee',branch_id:2,status:'Active'}]}})}));
vi.mock('./context/AppContext',()=>({useApp:()=>({effectiveBranchId:'1'})}));
const customer={id:41,name:'Customer',mobile:'9800000001',status:'Active',branch:{id:1,name:'Main'}};
let categories:{id:number;name:string}[];
beforeEach(()=>{
  vi.clearAllMocks();categories=[{id:1,name:'Tiles'},{id:2,name:'Marble'}];
  vi.mocked(get).mockImplementation(async(path:string)=>{
    if(path==='product-categories')return {results:categories} as any;
    if(path==='sales')return {results:[{id:1,customer,branch:customer.branch,inquiry:null,employee:null,employees:[{id:11,name:'First employee'},{id:12,name:'Second employee'}],categories:[{id:1,name:'Tiles'},{id:2,name:'Marble'}],reference:'INV-1',date:'2026-12-11',amount:'1000',notes:'',recorded_by:'Owner'}],page:1,page_size:15,count:1,total_pages:1} as any;
    return {results:[],total_pages:1} as any;
  });
  vi.mocked(mutate).mockImplementation(async(path:string,data:any)=>{if(path==='product-categories'){const option={id:3,name:data.name};categories=[...categories,option];return option}return {id:1} as any});
});
afterEach(cleanup);

async function selectEmployees(label:string){
  fireEvent.click(screen.getByRole('button',{name:label}));
  fireEvent.click(screen.getByRole('checkbox',{name:'First employee'}));
  fireEvent.click(screen.getByRole('checkbox',{name:'Second employee'}));
  expect(screen.queryByRole('checkbox',{name:'Other employee'})).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'Done'}));
}
async function selectCategories(){
  await waitFor(()=>expect((screen.getByRole('button',{name:'Products / categories of interest (optional)'}) as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByRole('button',{name:'Products / categories of interest (optional)'}));
  fireEvent.click(screen.getByRole('checkbox',{name:'Tiles'}));fireEvent.click(screen.getByRole('checkbox',{name:'Marble'}));
}

it('saves multiple inquiry employees, existing categories and a reusable custom category',async()=>{
  const saved=vi.fn();render(<InquiryRegistration open customer={customer} defaultBranch="1" types={[]} createType={vi.fn()} onClose={vi.fn()} onSaved={saved}/>);
  fireEvent.change(screen.getByLabelText('How did this interaction happen?'),{target:{value:'Phone inquiry'}});
  fireEvent.change(screen.getByLabelText('Customer requirements'),{target:{value:'Bathroom renovation'}});
  await selectEmployees('Assigned employees');await selectCategories();
  fireEvent.change(screen.getByLabelText('Search products / categories of interest (optional)'),{target:{value:'Custom stone'}});
  fireEvent.click(screen.getByRole('button',{name:'Add custom: Custom stone'}));
  await screen.findByRole('checkbox',{name:'Custom stone'});
  expect((screen.getByRole('checkbox',{name:'Custom stone'}) as HTMLInputElement).checked).toBe(true);
  fireEvent.click(screen.getByRole('button',{name:'Done'}));fireEvent.click(screen.getByRole('button',{name:'Save Inquiry'}));
  await waitFor(()=>expect(saved).toHaveBeenCalled());
  expect(mutate).toHaveBeenCalledWith('product-categories',{name:'Custom stone'});
  expect(mutate).toHaveBeenCalledWith('inquiries',expect.objectContaining({assigned_employees:[11,12],categories:[1,2,3],customer_id:41}));
});

it('clears selected employees when inquiry branch changes',async()=>{
  render(<InquiryRegistration open customer={customer} defaultBranch="1" types={[]} createType={vi.fn()} onClose={vi.fn()} onSaved={vi.fn()}/>);
  await selectEmployees('Assigned employees');
  fireEvent.change(screen.getByLabelText('Inquiry branch'),{target:{value:'2'}});
  expect(screen.queryByRole('button',{name:'Remove First employee from Assigned employees'})).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'Assigned employees'}));
  expect(screen.getByRole('checkbox',{name:'Other employee'})).toBeTruthy();
  expect(screen.queryByRole('checkbox',{name:'First employee'})).toBeNull();
});

it('retains both sale selections and the request reference across a failed save',async()=>{
  const saved=vi.fn();render(<RecordSale customer={customer} onClose={vi.fn()} onSaved={saved}/>);
  await waitFor(()=>expect((screen.getByLabelText('Related inquiry') as HTMLSelectElement).disabled).toBe(false));
  fireEvent.change(screen.getByLabelText('Related inquiry'),{target:{value:'direct'}});
  fireEvent.change(screen.getByLabelText('External invoice / reference'),{target:{value:'INV-1'}});
  fireEvent.change(screen.getByLabelText('Sale amount NPR'),{target:{value:'1000'}});
  await selectEmployees('Responsible employees');await selectCategories();fireEvent.click(screen.getByRole('button',{name:'Done'}));
  vi.mocked(mutate).mockRejectedValueOnce(new Error('Please retry'));
  fireEvent.click(screen.getByRole('button',{name:'Save Sale'}));await screen.findByText('Please retry');
  expect(screen.getByRole('button',{name:'Remove Second employee from Responsible employees'})).toBeTruthy();
  expect(screen.getByRole('button',{name:'Remove Marble from Products / categories of interest (optional)'})).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Save Sale'}));await waitFor(()=>expect(saved).toHaveBeenCalled());
  const calls=vi.mocked(mutate).mock.calls.filter(([path])=>path==='sales');
  expect(calls[0][1]).toMatchObject({employees:[11,12],categories:[1,2]});
  expect((calls[0][1] as any).request_id).toBe((calls[1][1] as any).request_id);
});

it('shows all employees and categories in sale history and details',async()=>{
  render(<SalesHistory/>);await screen.findByText('INV-1');
  expect(screen.getByText(/First employee, Second employee/)).toBeTruthy();
  expect(screen.getByText('Tiles, Marble')).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'View Sale'}));
  expect(screen.getAllByText('Tiles, Marble')).toHaveLength(2);
});
