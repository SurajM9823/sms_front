// @vitest-environment jsdom
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {downloadPdf} from './api/workspace';
vi.mock('./api/auth',()=>({API_BASE:'/api',activeOrganizationId:()=>4,csrfToken:vi.fn(),ApiError:class extends Error{constructor(message:string,public status:number){super(message)}}}));
const click=vi.fn();
beforeEach(()=>{
  click.mockReset();vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(click);
  vi.stubGlobal('URL',class extends URL{static createObjectURL=vi.fn(()=> 'blob:pdf');static revokeObjectURL=vi.fn()});
});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
it('downloads PDF bytes with the explicit selected company and requested activity',async()=>{
  const fetcher=vi.fn().mockResolvedValue(new Response('%PDF-1.7 test',{headers:{'Content-Type':'application/pdf'}}));vi.stubGlobal('fetch',fetcher);
  await downloadPdf('projects/1/pdf',{activity:'activity-8'},'project-1.pdf');
  expect(fetcher).toHaveBeenCalledWith('/api/workspace/projects/1/pdf/?workspace_organization=4&activity=activity-8',expect.objectContaining({credentials:'include',cache:'no-store'}));
  expect(click).toHaveBeenCalledTimes(1);
});
it('does not save an HTML error response as a PDF',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response('<html>Error</html>',{headers:{'Content-Type':'text/html'}})));
  await expect(downloadPdf('work/7/pdf')).rejects.toThrow('did not return a PDF');
  expect(click).not.toHaveBeenCalled();
});
it('shows authorization errors instead of downloading a JSON file',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(JSON.stringify({error:'Access denied'}),{status:403,headers:{'Content-Type':'application/json'}})));
  await expect(downloadPdf('work/7/pdf')).rejects.toThrow('Access denied');
  expect(click).not.toHaveBeenCalled();
});
