// @vitest-environment jsdom
import React from 'react';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {cleanup,render,screen,fireEvent,waitFor,within} from '@testing-library/react';
import {CustomFormsPage} from './pages/CustomFormsPage';
import {CustomFormFields} from './components/CustomFormFields';
import {LinkedCustomForms} from './pages/CustomFormEntry';
import {get,mutate,exportRecords} from './api/workspace';
import {FormRecord,FormSchema} from './api/customForms';
vi.mock('./api/workspace',()=>({get:vi.fn(),mutate:vi.fn(),exportRecords:vi.fn(),url:(path:string)=>`/api/workspace/${path}/`}));
vi.mock('./context/WorkspaceContext',()=>({useWorkspace:()=>({data:{permissions:{manage_branches:true,manage_employees:true},branches:[{id:1,name:'Main',status:'Active'}]}})}));
let form:FormRecord,schema:FormSchema,failSave:boolean;
const directory=(results:any[])=>({results,count:results.length,page:1,page_size:15,total_pages:1});
function report(){return {...directory([{id:7,created_at:'2026-12-12T10:00:00Z',created_by:'Employee',branch:'Main',target:'',budget:'10.50',tags:'Tiles'}]),schema:form.schema,version:9,version_number:1,versions:[{id:9,number:1}],can_configure:true,report_revision:0,authors:[{id:12,name:'Employee'}],summary:{total_submissions:1,matching_submissions:1},columns:[{key:'created_at',label:'Submitted'},{key:'budget',label:'Budget'},{key:'tags',label:'Products'}]}}
beforeEach(()=>{
 vi.clearAllMocks();failSave=false;window.history.replaceState(null,'','/forms');
 schema={name:'Site inspection',target:'general',columns:4,fields:[{key:'budget',label:'Budget',type:'currency',span:1,required:true,report_column:true,filterable:true,sortable:true,new_row:false,max_length:500},{key:'tags',label:'Products',type:'multiselect',span:2,required:false,report_column:true,filterable:true,sortable:false,new_row:false,options:[{value:'tiles',label:'Tiles'},{value:'marble',label:'Marble'}]}]};
 form={id:1,name:schema.name,target:'general',active:true,revision:0,published_version:9,published_number:1,field_count:2,can_design:true,updated_at:'2026-12-12T10:00:00Z',schema,draft:schema,versions:[{id:9,number:1}]};
 vi.mocked(get).mockImplementation(async(path:string)=>{
  if(path==='custom-forms')return {...directory([form]),can_design:true} as any;
  if(path==='custom-forms/1')return JSON.parse(JSON.stringify(form));
  if(path==='custom-forms/1/report')return report() as any;
  if(path==='custom-form-submissions/7')return {id:7,form:'Site inspection',form_id:1,form_version_id:9,version:1,branch:'Main',branch_id:1,target:'',target_type:'general',target_id:null,values:{budget:'10.50',tags:['tiles']},revision:0,created_by:'Employee',created_at:'2026-12-12T10:00:00Z',can_edit:true,schema,files:[],history:[{id:1,values:{budget:'10.50',tags:['tiles']},reason:'',actor:'Employee',created_at:'2026-12-12T10:00:00Z'}]} as any;
  return directory([]) as any;
 });
 vi.mocked(mutate).mockImplementation(async(path:string,data:any)=>{
  if(failSave){failSave=false;throw new Error('Save failed. Retry.')}
  if(path==='custom-forms/1'){form={...form,revision:form.revision+1,draft:data.schema,schema:data.action==='publish'?data.schema:form.schema};return form as any}
  if(path==='custom-forms/1/submissions')return {id:7} as any;
  if(path==='custom-form-submissions/7')return {id:7,form:'Site inspection',form_id:1,form_version_id:9,version:1,branch:'Main',branch_id:1,target:'',values:data.values,revision:1,created_by:'Employee',created_at:'2026-12-12T10:00:00Z',can_edit:true,schema,files:[],history:[]} as any;
  return {saved:true} as any;
 });
 vi.mocked(exportRecords).mockResolvedValue(undefined);
});
afterEach(cleanup);

it('offers creation in an empty record Forms tab and carries its context to the designer',async()=>{
 vi.mocked(get).mockResolvedValue({...directory([]),can_design:true} as any);
 vi.mocked(mutate).mockResolvedValue({id:8} as any);
 render(<LinkedCustomForms target="project" record={42} branch={1}/>);
 fireEvent.click(await screen.findByRole('button',{name:'Create form type'}));
 fireEvent.change(screen.getByLabelText('Form name'),{target:{value:'Site handover'}});
 fireEvent.click(screen.getByRole('button',{name:'Create and design'}));
 await waitFor(()=>expect(mutate).toHaveBeenCalledWith('custom-forms',{schema:{name:'Site handover',target:'project',columns:4,fields:[]}}));
 expect(window.location.pathname).toBe('/forms/8/design');
 expect(new URLSearchParams(window.location.search).get('record')).toBe('42');
});

it('fills a task form inside the record and locks the correct branch and task',async()=>{
 schema.target='work';form.target='work';
 const original=vi.mocked(get).getMockImplementation()!;
 vi.mocked(get).mockImplementation(async(path,query,signal)=>path==='custom-forms/1/records'?directory([{id:23,name:'Kitchen visit'}]) as any:original(path,query,signal));
 render(<LinkedCustomForms target="work" record={23} branch={1}/>);
 fireEvent.click(await screen.findByRole('button',{name:'Fill form'}));
 const dialog=await screen.findByRole('dialog');
 await within(dialog).findByText('Kitchen visit');
 expect(within(dialog).queryByLabelText('Linked record')).toBeNull();
 fireEvent.change(within(dialog).getByLabelText('Budget'),{target:{value:'25.50'}});
 fireEvent.click(within(dialog).getByRole('button',{name:'Submit form'}));
 await screen.findByText('Form submitted and linked to this record.');
 expect(mutate).toHaveBeenCalledWith('custom-forms/1/submissions',expect.objectContaining({record:23,branch:1,version:9}));
 expect(window.location.pathname).toBe('/forms');
});

it('keeps record context through design, publication and opening the entry form',async()=>{
 schema.target='project';form.target='project';
 window.history.replaceState(null,'','/forms/1/design?target=project&record=42&branch=1');render(<CustomFormsPage/>);
 expect(await screen.findByRole('button',{name:'Back to record'})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Fill form'}));
 expect(new URLSearchParams(window.location.search).get('record')).toBe('42');
 expect(new URLSearchParams(window.location.search).get('branch')).toBe('1');
});

it('shows compact table summaries and applies submitter and configured selection filters to exports',async()=>{
 window.history.replaceState(null,'','/forms/1/report');render(<CustomFormsPage/>);
 await screen.findByRole('cell',{name:'10.50'});
 expect(screen.getByText('Matching entries:')).toBeTruthy();
 expect(screen.getByText('Version entries:')).toBeTruthy();
 fireEvent.change(screen.getByLabelText('Submitted by'),{target:{value:'12'}});
 fireEvent.click(screen.getByRole('button',{name:'Add field filter'}));
 fireEvent.change(screen.getByLabelText('Filter field 1'),{target:{value:'tags'}});
 fireEvent.change(screen.getByLabelText('Filter value 1'),{target:{value:'tiles'}});
 fireEvent.click(screen.getByRole('button',{name:'Apply filters'}));
 await waitFor(()=>expect(get).toHaveBeenCalledWith('custom-forms/1/report',expect.objectContaining({author:'12',filters:JSON.stringify([{key:'tags',op:'eq',value:'tiles'}])}),expect.any(AbortSignal)));
 fireEvent.click(screen.getByRole('button',{name:'CSV'}));
 await waitFor(()=>expect(exportRecords).toHaveBeenCalledWith('custom-forms/1/report',expect.objectContaining({author:'12',filters:JSON.stringify([{key:'tags',op:'eq',value:'tiles'}])}),'csv'));
 fireEvent.click(screen.getByRole('button',{name:'Clear filters'}));
 await waitFor(()=>expect((screen.getByLabelText('Submitted by') as HTMLSelectElement).value).toBe('all'));
 expect(new URLSearchParams(window.location.search).get('version')).toBe('9');
});

it('opens published forms directly from the designer and returns to their report',async()=>{
 window.history.replaceState(null,'','/forms/1/design');render(<CustomFormsPage/>);
 fireEvent.click(await screen.findByRole('button',{name:'Fill form'}));
 expect(window.location.pathname).toBe('/forms/1/new');
 const dialog=await screen.findByRole('dialog');
 fireEvent.click(await within(dialog).findByRole('button',{name:'View report'}));
 await screen.findByRole('cell',{name:'10.50'});
 expect(window.location.pathname).toBe('/forms/1/report');
});

it('provides a ready-to-fill directory and preserves linked record context',async()=>{
 window.history.replaceState(null,'','/forms?target=project&record=42&branch=1');
 form.target='project';render(<CustomFormsPage/>);
 fireEvent.click(screen.getByRole('button',{name:'Ready to fill'}));
 await waitFor(()=>expect(get).toHaveBeenCalledWith('custom-forms',expect.objectContaining({available:'true',target:'project'}),expect.any(AbortSignal)));
 fireEvent.click(await screen.findByRole('button',{name:'Fill form'}));
 expect(window.location.pathname).toBe('/forms/1/new');
 expect(new URLSearchParams(window.location.search).get('record')).toBe('42');
 expect(new URLSearchParams(window.location.search).get('branch')).toBe('1');
});

it('explains why draft forms cannot accept entries',async()=>{
 form.published_version=null;form.schema=null;
 render(<CustomFormsPage/>);
 await screen.findByText('Publish to enable entries');
 expect(screen.queryByRole('button',{name:'Fill form'})).toBeNull();
 expect(screen.queryByRole('button',{name:'View report'})).toBeNull();
 expect(screen.getByRole('button',{name:'Design'})).toBeTruthy();
});

it('lets employees fill published forms without displaying design actions',async()=>{
 form.can_design=false;
 vi.mocked(get).mockImplementation(async path=>path==='custom-forms'?{...directory([form]),can_design:false} as any:form as any);
 render(<CustomFormsPage/>);
 await screen.findByRole('button',{name:'Fill form'});
 expect(screen.queryByRole('button',{name:'Design'})).toBeNull();
 expect(screen.queryByRole('button',{name:'Add form'})).toBeNull();
 expect((await screen.findByRole('status')).textContent).toContain('Only the organization owner can create or design custom forms.');
});

it('uses the standard form directory with working design, fill and report actions',async()=>{
 render(<CustomFormsPage/>);await screen.findByRole('cell',{name:'Site inspection'});
 expect(screen.getByRole('columnheader',{name:'Version'})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Design'}));
 await screen.findByLabelText('Columns per row');
 expect(window.location.pathname).toBe('/forms/1/design');
});

it('designs five-column layouts, adds radio options and publishes report controls',async()=>{
 window.history.replaceState(null,'','/forms/1/design');render(<CustomFormsPage/>);
 fireEvent.change(await screen.findByLabelText('Columns per row'),{target:{value:'5'}});
 fireEvent.click(screen.getByRole('button',{name:'Add field'}));const modal=screen.getByRole('dialog');
 fireEvent.change(within(modal).getByLabelText('Field label'),{target:{value:'Site condition'}});
 fireEvent.change(within(modal).getByLabelText('Field type'),{target:{value:'radio'}});
 fireEvent.change(within(modal).getByLabelText('Options'),{target:{value:'Ready\nNeeds work'}});
 fireEvent.click(within(modal).getByLabelText('Use in filters'));fireEvent.click(within(modal).getByLabelText('Allow sorting'));
 fireEvent.click(within(modal).getByRole('button',{name:'Save field'}));
 await screen.findByRole('cell',{name:'Site condition'});
 fireEvent.click(screen.getByRole('button',{name:'Preview'}));
 expect(screen.getByRole('dialog').querySelector('.custom-form-grid')?.getAttribute('style')).toContain('--form-columns: 5');
 expect(within(screen.getByRole('dialog')).getByRole('radio',{name:'Ready'})).toBeTruthy();
 fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'Close modal'}));
 fireEvent.click(screen.getByRole('button',{name:'Publish'}));await screen.findByText('Published.');
 expect(mutate).toHaveBeenCalledWith('custom-forms/1',expect.objectContaining({action:'publish',schema:expect.objectContaining({columns:5,fields:expect.arrayContaining([expect.objectContaining({label:'Site condition',type:'radio',filterable:true,sortable:true,options:expect.arrayContaining([expect.objectContaining({label:'Ready'})])})])})}));
});

it('submits typed answers and preserves the request reference when a save fails',async()=>{
 window.history.replaceState(null,'','/forms/1/new');render(<CustomFormsPage/>);
 fireEvent.change(await screen.findByLabelText('Budget'),{target:{value:'25.50'}});
 fireEvent.click(screen.getByRole('checkbox',{name:'Tiles'}));
 failSave=true;fireEvent.click(screen.getByRole('button',{name:'Submit form'}));await screen.findByRole('alert');
 expect((screen.getByLabelText('Budget') as HTMLInputElement).value).toBe('25.50');
 const first=(vi.mocked(mutate).mock.calls.find(([path])=>path==='custom-forms/1/submissions')![1] as any).request_id;
 fireEvent.click(screen.getByRole('button',{name:'Submit form'}));await screen.findByRole('button',{name:'Correct submission'});
 expect(window.location.pathname).toBe('/forms/submissions/7');
 const attempts=vi.mocked(mutate).mock.calls.filter(([path])=>path==='custom-forms/1/submissions');
 expect(attempts[1][1]).toEqual(expect.objectContaining({request_id:first,values:{budget:'25.50',tags:['tiles']},branch:1,version:9}));
});

it('filters, sorts and exports the selected published version, retaining URL state',async()=>{
 window.history.replaceState(null,'','/forms/1/report');render(<CustomFormsPage/>);
 await screen.findByRole('cell',{name:'10.50'});
 await waitFor(()=>expect(new URLSearchParams(window.location.search).get('version')).toBe('9'));
 fireEvent.click(screen.getByRole('button',{name:'Add field filter'}));
 fireEvent.change(screen.getByLabelText('Filter condition 1'),{target:{value:'gte'}});
 fireEvent.change(screen.getByLabelText('Filter value 1'),{target:{value:'5'}});
 fireEvent.change(screen.getByLabelText('Form report sort'),{target:{value:'budget'}});
 fireEvent.click(screen.getByRole('button',{name:'Apply filters'}));
 await waitFor(()=>expect(get).toHaveBeenLastCalledWith('custom-forms/1/report',expect.objectContaining({version:'9',sort:'budget',filters:JSON.stringify([{key:'budget',op:'gte',value:'5'}])}),expect.any(AbortSignal)));
 fireEvent.click(screen.getByRole('button',{name:'CSV'}));
 await waitFor(()=>expect(exportRecords).toHaveBeenCalledWith('custom-forms/1/report',expect.objectContaining({version:'9',sort:'budget'}),'csv'));
});

it('updates reporting flags on the existing version without publishing a new form',async()=>{
 window.history.replaceState(null,'','/forms/1/report?version=9');render(<CustomFormsPage/>);
 fireEvent.click(await screen.findByRole('button',{name:'Configure report fields'}));
 fireEvent.click(screen.getByLabelText('Filter Budget'));
 fireEvent.click(screen.getByRole('button',{name:'Save report settings'}));
 await waitFor(()=>expect(mutate).toHaveBeenCalledWith('custom-forms/1/report',expect.objectContaining({version:9,revision:0,settings:expect.objectContaining({budget:expect.objectContaining({filterable:false})})})));
});

it('corrects a saved submission with a required reason and the original form schema',async()=>{
 window.history.replaceState(null,'','/forms/submissions/7');render(<CustomFormsPage/>);
 fireEvent.click(await screen.findByRole('button',{name:'Correct submission'}));
 fireEvent.change(screen.getByLabelText('Budget'),{target:{value:'12.00'}});fireEvent.change(screen.getByLabelText('Correction reason'),{target:{value:'Corrected measurement'}});
 fireEvent.click(screen.getByRole('button',{name:'Save correction'}));
 await waitFor(()=>expect(mutate).toHaveBeenCalledWith('custom-form-submissions/7',expect.objectContaining({revision:0,reason:'Corrected measurement',values:{budget:'12.00',tags:['tiles']}})));
});

it('renders multiple field types without injecting HTML',()=>{
 const fields=[{...schema.fields[0],key:'yes',label:'Confirmed',type:'boolean',required:false},{...schema.fields[0],key:'consent',label:'Consent',type:'checkbox',required:false},{...schema.fields[0],key:'heading',label:'<script>alert(1)</script>',type:'heading',required:false}];
 const change=vi.fn();render(<CustomFormFields schema={{...schema,columns:5,fields}} values={{yes:false,consent:true}} onChange={change}/>);
 expect((screen.getByLabelText('Confirmed') as HTMLSelectElement).value).toBe('false');
 expect((screen.getByLabelText('Consent') as HTMLInputElement).checked).toBe(true);
 expect(screen.getByText('<script>alert(1)</script>')).toBeTruthy();expect(document.querySelector('script')).toBeNull();
});
