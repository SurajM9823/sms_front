// @vitest-environment jsdom
import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {ProjectImportExport} from './components/ProjectImportExport';
import {exportRecords} from './api/workspace';

const mocks=vi.hoisted(()=>({refresh:vi.fn(),fetch:vi.fn()}));
vi.mock('./context/WorkspaceContext',()=>({useWorkspace:()=>({refresh:mocks.refresh})}));
vi.mock('./api/auth',()=>({csrfToken:async()=>'token'}));
vi.mock('./api/workspace',()=>({exportRecords:vi.fn(),url:(path:string)=>`/api/workspace/${path}/`}));
beforeEach(()=>{vi.clearAllMocks();vi.stubGlobal('fetch',mocks.fetch)});
afterEach(()=>{cleanup();vi.unstubAllGlobals()});

it('downloads filtered editable exports and the complete Excel template',async()=>{
 render(<ProjectImportExport onDone={()=>{}} filters={{branch:1,status:'Active'}}/>);
 fireEvent.click(screen.getByRole('button',{name:'Export'}));
 await waitFor(()=>expect(exportRecords).toHaveBeenCalledWith('projects/export',{branch:1,status:'Active',layout:'import'},'xlsx'));
 fireEvent.click(screen.getByRole('button',{name:'Import'}));
 fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'Download Excel template'}));
 await waitFor(()=>expect(exportRecords).toHaveBeenCalledWith('projects/export',{layout:'import',template:1},'xlsx'));
 expect(screen.getByRole('link',{name:'Download import guide'}).getAttribute('href')).toBe('/project-import-guide.md');
});

it('shows rollback errors and refreshes employee options only after a successful upload',async()=>{
 const done=vi.fn();
 mocks.fetch.mockResolvedValueOnce({ok:false,json:async()=>({error:'Everything was rolled back.',row_errors:['Row 3: Add Customer name']})});
 render(<ProjectImportExport onDone={done}/>);
 fireEvent.click(screen.getByRole('button',{name:'Import'}));
 const dialog=screen.getByRole('dialog');
 fireEvent.change(within(dialog).getByLabelText('Project import file'),{target:{files:[new File(['data'],'projects.csv',{type:'text/csv'})]}});
 fireEvent.click(within(dialog).getByRole('button',{name:'Import'}));
 expect(await screen.findByRole('alert')).toHaveProperty('textContent','Row 3: Add Customer name');
 expect(done).not.toHaveBeenCalled();expect(mocks.refresh).not.toHaveBeenCalled();
 mocks.fetch.mockResolvedValueOnce({ok:true,json:async()=>({created:2,updated:1,warnings:['Status mapped to Active']})});
 fireEvent.click(within(dialog).getByRole('button',{name:'Import'}));
 await screen.findByText('Created 2 and updated 1 project(s).');
 await waitFor(()=>expect(done).toHaveBeenCalledOnce());
 expect(mocks.refresh).toHaveBeenCalledOnce();
 expect(screen.queryByRole('alert')).toBeNull();
 expect(screen.getByText('Status mapped to Active')).toBeTruthy();
});
