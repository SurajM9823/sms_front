import React,{useCallback,useEffect,useRef,useState} from 'react';
import {Bell,X} from 'lucide-react';
import {get,mutate,Directory} from '../api/workspace';
import {useAuth} from '../context/AuthContext';
import {useChat} from '../context/ChatContext';
import {useApp} from '../context/AppContext';
import {visitUrl} from '../navigation';

interface Notice {id:number;title:string;body:string;url:string;created_at:string;read_at:string|null;kind:string}
interface Inbox extends Directory<Notice>{unread_count:number;push_configured:boolean;public_key:string}
const supported=()=>typeof Notification!=='undefined'&&'serviceWorker' in navigator&&window.isSecureContext;

export function NotificationBell(){
 const {user}=useAuth();const {unreadCount:chatUnread}=useChat();const {pushToast}=useApp();
 const [open,setOpen]=useState(false),[data,setData]=useState<Inbox|null>(null),[page,setPage]=useState(1),[unreadOnly,setUnreadOnly]=useState(false);
 const [loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [permission,setPermission]=useState<string>(typeof Notification==='undefined'?'unsupported':Notification.permission);
 const [pushEnabled,setPushEnabled]=useState(false),[muted,setMuted]=useState(false);
 const root=useRef<HTMLDivElement>(null),sequence=useRef(0),pushRef=useRef(false),mutedRef=useRef(false);
 pushRef.current=pushEnabled;mutedRef.current=muted;
 const refresh=useCallback(async()=>{
  const version=++sequence.current;setLoading(true);
  try{const result=await get<Inbox>('notifications',{page,page_size:15,unread:unreadOnly?'true':''});if(version===sequence.current){setData(result);setError('')}}
  catch(e){if(version===sequence.current)setError((e as Error).message)}finally{if(version===sequence.current)setLoading(false)}
 },[page,unreadOnly,user?.id]);
 useEffect(()=>{if(!user)return;void refresh();const poll=window.setInterval(()=>void refresh(),30000);const visible=()=>{if(document.visibilityState==='visible')void refresh()};document.addEventListener('visibilitychange',visible);return()=>{++sequence.current;clearInterval(poll);document.removeEventListener('visibilitychange',visible)}},[refresh,user?.id]);
 useEffect(()=>{const outside=(e:MouseEvent)=>{if(root.current&&!root.current.contains(e.target as Node))setOpen(false)};const escape=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false)};document.addEventListener('mousedown',outside);document.addEventListener('keydown',escape);return()=>{document.removeEventListener('mousedown',outside);document.removeEventListener('keydown',escape)}},[]);
 useEffect(()=>{
  if(!user)return;
  try{setMuted(localStorage.getItem(`notification-muted-${user.id}`)==='true')}catch{/* Storage may be unavailable. */}
  if(!supported()||import.meta.env.MODE==='test')return;
  let disposed=false;
  navigator.serviceWorker.register('/notifications-sw.js',{scope:'/'}).then(async registration=>{
    const sub=await registration.pushManager?.getSubscription();
    if(disposed)return;
    // Rebind a shared browser to the authenticated account without prompting.
    if(sub&&Notification.permission==='granted'){
      try{await mutate('notifications/subscriptions',{subscription:sub.toJSON()});if(!disposed)setPushEnabled(true)}catch{/* Bell shows current server configuration. */}
    }
  }).catch(()=>{});
  return()=>{disposed=true};
 },[user?.id]);
 useEffect(()=>{
  const receive=(event:Event)=>{
   const notice=(event as CustomEvent<Notice>).detail;if(!notice)return;
   void refresh();pushToast(notice.title,'info',notice.body);
   if(!supported()||Notification.permission!=='granted'||pushRef.current||mutedRef.current)return;
   void navigator.serviceWorker.ready.then(reg=>reg.showNotification(notice.title,{body:notice.body,tag:`workspace-${notice.id}`,data:{url:notice.url}})).catch(()=>{});
  };
  window.addEventListener('workspace-notification',receive);return()=>window.removeEventListener('workspace-notification',receive);
 },[refresh,pushToast]);
 async function read(notice:Notice,openRecord=false){
  setBusy(true);try{await mutate('notifications',{action:notice.read_at&&!openRecord?'unread':'read',id:notice.id});await refresh();if(openRecord){setOpen(false);visitUrl(notice.url)}}catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 async function readAll(){if(!data?.results.length)return;setBusy(true);try{await mutate('notifications',{action:'read_all',through:Math.max(...data.results.map(r=>r.id))});await refresh()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 async function enable(){
  setBusy(true);setError('');try{
   if(!supported())throw new Error('Browser notifications require HTTPS and a supported browser.');
   const result=await Notification.requestPermission();setPermission(result);
   if(result!=='granted')throw new Error(result==='denied'?'Notifications are blocked. Allow them in your browser site settings.':'Permission was not granted. You can enable alerts later.');
   const registration=await navigator.serviceWorker.register('/notifications-sw.js',{scope:'/'});await navigator.serviceWorker.ready;
   if(data?.push_configured&&'PushManager' in window){
    let subscription=await registration.pushManager.getSubscription();
    const raw=atob(data.public_key.replace(/-/g,'+').replace(/_/g,'/'));const key=Uint8Array.from(raw,c=>c.charCodeAt(0));
    if(subscription){const old=new Uint8Array(subscription.options.applicationServerKey||new ArrayBuffer(0));if(old.length!==key.length||old.some((v,i)=>v!==key[i])){await subscription.unsubscribe();subscription=null}}
    subscription=subscription||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
    await mutate('notifications/subscriptions',{subscription:subscription.toJSON()});setPushEnabled(true);
   }
   setMuted(false);if(user)localStorage.setItem(`notification-muted-${user.id}`,'false');
   await registration.showNotification('Notifications enabled',{body:data?.push_configured?'You will receive important workspace alerts.':'Alerts work while connected. Server push setup is needed for alerts when the site is closed.',tag:'workspace-enabled',data:{url:'/dashboard'}});
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 async function disable(){setBusy(true);try{const registration=await navigator.serviceWorker.getRegistration('/');const sub=await registration?.pushManager?.getSubscription();if(sub){await mutate('notifications/subscriptions',{endpoint:sub.endpoint},'DELETE');await sub.unsubscribe()}setPushEnabled(false);setMuted(true);if(user)localStorage.setItem(`notification-muted-${user.id}`,'true')}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 const total=data?.unread_count||0;
 return <div ref={root} className="relative">
  <button type="button" aria-label="Alerts and notifications" aria-expanded={open} onClick={()=>{setOpen(!open);if(!open)void refresh()}} className="relative h-8 w-8 flex items-center justify-center rounded-md text-slate-600 hover:bg-slate-100"><Bell size={17}/>{total>0&&<span className="absolute -top-1 -right-1 bg-red-700 text-white rounded-full text-[10px] px-1">{total>99?'99+':total}</span>}</button>
  {open&&<section aria-label="Notification inbox" className="absolute right-0 mt-2 w-[min(390px,calc(100vw-24px))] bg-white border border-slate-200 rounded-lg shadow-xl z-50 text-xs">
   <div className="p-3 border-b flex items-center justify-between"><h2 className="font-semibold text-sm">Notifications <span className="text-slate-500 font-normal">({data?.unread_count||0} unread)</span></h2><button aria-label="Close notifications" onClick={()=>setOpen(false)}><X size={16}/></button></div>
   <div className="p-3 border-b space-y-2"><p>{permission==='unsupported'?'Browser alerts are unsupported.':permission==='denied'?'Browser alerts blocked; allow them in site settings.':muted?'Browser alerts paused on this device.':pushEnabled?'Browser push enabled on this device.':permission==='granted'?'Browser permission granted. Enable push to finish connecting this device.':'Enable browser alerts for important updates.'}</p>
    {!data?.push_configured&&<p className="text-slate-500">Server Web Push setup is pending. The inbox and live alerts still work.</p>}
    <div className="flex gap-3 flex-wrap"><button disabled={busy||!supported()} className="text-blue-800 underline disabled:opacity-50" onClick={()=>void enable()}>{pushEnabled?'Reconnect browser alerts':'Enable browser alerts'}</button>{permission==='granted'&&<button disabled={busy} onClick={()=>void disable()} className="underline">Pause browser alerts</button>}<button disabled={busy} className="underline" onClick={async()=>{setBusy(true);try{await mutate('notifications/test',{});await refresh()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}}>Send test alert</button></div>
   </div>
   <div className="p-3 flex justify-between border-b"><label><input type="checkbox" checked={unreadOnly} onChange={e=>{setUnreadOnly(e.target.checked);setPage(1)}}/> Unread only</label><button disabled={busy||!data?.unread_count} onClick={()=>void readAll()} className="text-blue-800 disabled:opacity-50">Mark all through this page as read</button></div>
   {error&&<div role="alert" className="p-3 text-red-700">{error} <button className="underline" onClick={()=>void refresh()}>Retry</button></div>}
   <div className="max-h-[45vh] overflow-y-auto" aria-busy={loading}>
    {chatUnread>0&&<button className="w-full p-3 text-left border-b text-blue-800" onClick={()=>{setOpen(false);visitUrl('/chat')}}>{chatUnread} unread chat message{chatUnread===1?'':'s'} — open Chat</button>}
    {!data?.results?.length&&!error&&<p className="p-5 text-slate-500">{loading?'Loading notifications…':'No notifications to show.'}</p>}
    {(data?.results||[]).map(notice=><article key={notice.id} className={`p-3 border-b ${notice.read_at?'':'bg-blue-50'}`}><button disabled={busy} onClick={()=>void read(notice,true)} className="text-left w-full"><p className="font-semibold">{!notice.read_at&&<span aria-label="Unread">● </span>}{notice.title}</p><p className="whitespace-pre-wrap text-slate-600 mt-1 break-words">{notice.body}</p><time className="text-[11px] text-slate-500">{new Date(notice.created_at).toLocaleString()}</time></button><button disabled={busy} className="mt-1 text-blue-800 underline" onClick={()=>void read(notice)}>{notice.read_at?'Mark unread':'Mark read'}</button></article>)}
   </div>
   <div className="p-3 flex justify-between"><button disabled={page<=1||loading} onClick={()=>setPage(p=>p-1)}>Previous</button><span>Page {data?.page||1} of {data?.total_pages||1}</span><button disabled={page>=(data?.total_pages||1)||loading} onClick={()=>setPage(p=>p+1)}>Older</button></div>
  </section>}
 </div>;
}
