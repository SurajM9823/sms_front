// @vitest-environment node
import {expect,it,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

function worker(){
 const handlers:Record<string,(event:any)=>void>={};
 const self={addEventListener:(name:string,handler:any)=>handlers[name]=handler,location:{origin:'https://crm.example'},
  registration:{showNotification:vi.fn().mockResolvedValue(undefined)},clients:{claim:vi.fn(),matchAll:vi.fn().mockResolvedValue([]),openWindow:vi.fn()}};
 runInNewContext(readFileSync(new URL('../public/notifications-sw.js',import.meta.url),'utf8'),{self,URL});
 return {handlers,self};
}
it('shows persistent push notifications with deduplication tags and record links',async()=>{
 const {handlers,self}=worker();let finished:Promise<unknown>|undefined;
 handlers.push({data:{json:()=>({id:3,title:'Work assigned',body:'Kitchen',url:'/work/4'})},waitUntil:(promise:any)=>finished=promise});await finished;
 expect(self.registration.showNotification).toHaveBeenCalledWith('Work assigned',expect.objectContaining({tag:'workspace-3',data:{url:'/work/4'}}));
});
it('notification clicks focus the existing workspace and never open an external destination',async()=>{
 const {handlers,self}=worker();let finished:Promise<unknown>|undefined;
 const client={url:'https://crm.example/dashboard',navigate:vi.fn(),focus:vi.fn()};self.clients.matchAll.mockResolvedValue([client]);
 handlers.notificationclick({notification:{close:vi.fn(),data:{url:'/projects/8'}},waitUntil:(promise:any)=>finished=promise});await finished;
 expect(client.navigate).toHaveBeenCalledWith('https://crm.example/projects/8');expect(client.focus).toHaveBeenCalled();
 handlers.notificationclick({notification:{close:vi.fn(),data:{url:'https://evil.example'}},waitUntil:(promise:any)=>finished=promise});
 expect(self.clients.openWindow).not.toHaveBeenCalled();
});
