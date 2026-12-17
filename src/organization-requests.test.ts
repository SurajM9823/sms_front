// @vitest-environment jsdom
import {afterEach,beforeEach,expect,it,vi} from 'vitest';

const json=(data:unknown)=>new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}});
const profile=(id:number)=>({user:{id:10,username:'admin',organization:{id,name:`Company ${id}`}}});
beforeEach(()=>{sessionStorage.clear();vi.resetModules();});
afterEach(()=>{vi.unstubAllGlobals();sessionStorage.clear();});

it('pins an in-flight write to its original organization while the admin switches companies',async()=>{
  let release!:(value:Response)=>void;
  let csrfCalls=0;
  const calls:string[]=[];
  vi.stubGlobal('fetch',vi.fn(async(input:RequestInfo|URL)=>{
    const address=String(input);calls.push(address);
    if(address.includes('/auth/me/'))return json(profile(1));
    if(address.includes('/auth/csrf/')){
      csrfCalls++;
      if(csrfCalls===1)return new Promise<Response>(resolve=>{release=resolve;});
      return json({csrfToken:'token'});
    }
    if(address.includes('/auth/organization/'))return json(profile(2));
    if(address.includes('/workspace/sales/'))return json({id:100});
    throw Error(address);
  }));
  const auth=await import('./api/auth');const workspace=await import('./api/workspace');
  await auth.currentUser();
  const pending=workspace.mutate('sales',{amount:'100'});
  await auth.switchOrganization(2);
  release(json({csrfToken:'token'}));await pending;
  const sale=calls.find(address=>address.includes('/workspace/sales/'))!;
  expect(new URL(sale,'http://localhost').searchParams.get('workspace_organization')).toBe('1');
  expect(new URL(workspace.url('customers'),'http://localhost').searchParams.get('workspace_organization')).toBe('2');
});

it('sends the tab’s saved organization when restoring its session',async()=>{
  sessionStorage.setItem('workspace-organization','7');
  const fetcher=vi.fn(async()=>json(profile(7)));vi.stubGlobal('fetch',fetcher);
  const auth=await import('./api/auth');await auth.currentUser();
  expect(fetcher).toHaveBeenCalledWith(expect.stringContaining('/auth/me/'),expect.objectContaining({headers:expect.objectContaining({'X-Organization-ID':'7'})}));
});

it('does not let a late session refresh overwrite a completed company switch',async()=>{
  let release!:(value:Response)=>void;
  vi.stubGlobal('fetch',vi.fn(async(input:RequestInfo|URL)=>{
    const address=String(input);
    if(address.includes('/auth/me/'))return new Promise<Response>(resolve=>{release=resolve;});
    if(address.includes('/auth/csrf/'))return json({csrfToken:'token'});
    if(address.includes('/auth/organization/'))return json(profile(2));
    throw Error(address);
  }));
  const auth=await import('./api/auth');
  const pending=auth.currentUser();
  await auth.switchOrganization(2);
  release(json(profile(1)));await pending;
  expect(auth.activeOrganizationId()).toBe(2);
  expect(sessionStorage.getItem('workspace-organization')).toBe('2');
});
