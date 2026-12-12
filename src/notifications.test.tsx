// @vitest-environment jsdom
import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {NotificationBell} from './components/NotificationBell';
import {NotificationsPage} from './pages/NotificationsPage';
import {get,mutate} from './api/workspace';

const toast=vi.fn();
vi.mock('./api/workspace',()=>({get:vi.fn(),mutate:vi.fn()}));
vi.mock('./context/AuthContext',()=>({useAuth:()=>({user:{id:7}})}));
vi.mock('./context/ChatContext',()=>({useChat:()=>({unreadCount:0})}));
vi.mock('./context/AppContext',()=>({useApp:()=>({pushToast:toast})}));
let rows:any[],registration:any,subscription:any;
beforeEach(()=>{
 vi.clearAllMocks();localStorage.clear();window.history.replaceState(null,'','/dashboard');
 rows=[{id:2,title:'Work awaiting review: Kitchen',body:'Customer One · Main\nMeasurements complete',url:'/work/4',created_at:'2026-12-11T10:00:00Z',read_at:null,kind:'work_submit'}];
 vi.mocked(get).mockImplementation(async()=>({results:rows.map(r=>({...r})),unread_count:rows.filter(r=>!r.read_at).length,count:rows.length,page:1,total_pages:1,page_size:15,push_configured:true,public_key:btoa('public-key')} as any));
 vi.mocked(mutate).mockImplementation(async(path:string,data:any)=>{if(path==='notifications'){rows=rows.map(r=>data.action==='read_all'||r.id===data.id?{...r,read_at:data.action==='unread'?null:'2026-12-11T12:00:00Z'}:r)}return {} as any});
 subscription={endpoint:'https://fcm.googleapis.com/device',toJSON:()=>({endpoint:'https://fcm.googleapis.com/device',keys:{p256dh:'key',auth:'key'}}),unsubscribe:vi.fn().mockResolvedValue(true)};
 registration={pushManager:{getSubscription:vi.fn().mockResolvedValue(null),subscribe:vi.fn().mockResolvedValue(subscription)},showNotification:vi.fn().mockResolvedValue(undefined)};
 Object.defineProperty(navigator,'serviceWorker',{configurable:true,value:{register:vi.fn().mockResolvedValue(registration),ready:Promise.resolve(registration),getRegistration:vi.fn().mockResolvedValue(registration)}});
 vi.stubGlobal('isSecureContext',true);vi.stubGlobal('PushManager',function(){});
 vi.stubGlobal('Notification',{permission:'default',requestPermission:vi.fn().mockResolvedValue('granted')});
});
afterEach(()=>{cleanup();vi.unstubAllGlobals()});

it('shows a clean preview, marks notifications read/unread and opens the exact work record',async()=>{
 render(<NotificationBell/>);fireEvent.click(screen.getByRole('button',{name:'Alerts and notifications'}));
 await screen.findByText('Work awaiting review: Kitchen');
 expect(screen.getByText('(1 unread)')).toBeTruthy();
 expect(screen.queryByText(/Server Web Push setup is pending/)).toBeNull();
 expect(screen.queryByText(/Enable push to finish connecting/)).toBeNull();
 expect(screen.queryByRole('button',{name:'Send test alert'})).toBeNull();
 expect(screen.getByRole('button',{name:'View all'})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Mark read'}));await screen.findByRole('button',{name:'Mark unread'});
 fireEvent.click(screen.getByRole('button',{name:'Mark unread'}));await screen.findByRole('button',{name:'Mark read'});
 fireEvent.click(screen.getByRole('button',{name:/Go view/}));
 await waitFor(()=>expect(window.location.pathname).toBe('/work/4'));
 expect(screen.queryByRole('region',{name:'Notification inbox'})).toBeNull();
});

it('subscribes only after permission on a user click and can pause this device',async()=>{
 render(<NotificationBell/>);fireEvent.click(screen.getByRole('button',{name:'Alerts and notifications'}));await screen.findByText('Work awaiting review: Kitchen');
 expect(Notification.requestPermission).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'Enable browser alerts'}));
 await screen.findByRole('button',{name:'Pause browser alerts'});
 expect(mutate).toHaveBeenCalledWith('notifications/subscriptions',{subscription:subscription.toJSON()});
 registration.pushManager.getSubscription.mockResolvedValue(subscription);
 fireEvent.click(screen.getByRole('button',{name:'Pause browser alerts'}));
 await screen.findByRole('button',{name:'Enable browser alerts'});
 expect(mutate).toHaveBeenCalledWith('notifications/subscriptions',{endpoint:subscription.endpoint},'DELETE');
 expect(subscription.unsubscribe).toHaveBeenCalledOnce();
});

it('shows denied permission help without saving a subscription',async()=>{
 vi.mocked(Notification.requestPermission).mockResolvedValue('denied');
 render(<NotificationBell/>);fireEvent.click(screen.getByRole('button',{name:'Alerts and notifications'}));await screen.findByText('Work awaiting review: Kitchen');
 fireEvent.click(screen.getByRole('button',{name:'Enable browser alerts'}));
 await screen.findByText(/Notifications are blocked/);
 expect(registration.pushManager.subscribe).not.toHaveBeenCalled();
});

it('receives live notifications and uses a browser alert when push is not subscribed',async()=>{
 render(<NotificationBell/>);await waitFor(()=>expect(get).toHaveBeenCalled());
 (Notification as any).permission='granted';
 await act(async()=>window.dispatchEvent(new CustomEvent('workspace-notification',{detail:rows[0]})));
 await waitFor(()=>expect(registration.showNotification).toHaveBeenCalledWith(rows[0].title,expect.objectContaining({tag:'workspace-2',data:{url:'/work/4'}})));
 expect(toast).toHaveBeenCalledWith(rows[0].title,'info',rows[0].body);
});

it('shows fetch errors and retries without pretending the inbox is empty',async()=>{
 vi.mocked(get).mockRejectedValue(new Error('Server unavailable'));
 render(<NotificationBell/>);await waitFor(()=>expect(get).toHaveBeenCalled());
 fireEvent.click(screen.getByRole('button',{name:'Alerts and notifications'}));
 await screen.findByRole('alert');
 expect(screen.getByRole('alert').textContent).toContain('Server unavailable');
 vi.mocked(get).mockResolvedValue({results:rows,unread_count:1,count:1,page:1,total_pages:1,page_size:15,push_configured:false,public_key:''});
 fireEvent.click(screen.getByRole('button',{name:'Retry'}));
 await screen.findByText('Work awaiting review: Kitchen');
 expect(screen.queryByText('No notifications to show.')).toBeNull();
});

it('provides a full inbox with a Go view action for the related record',async()=>{
 render(<NotificationsPage/>);
 await screen.findByText('Work awaiting review: Kitchen');
 fireEvent.click(screen.getByRole('button',{name:/Go view/}));
 await waitFor(()=>expect(window.location.pathname).toBe('/work/4'));
 expect(mutate).toHaveBeenCalledWith('notifications',{action:'read',id:2});
});
