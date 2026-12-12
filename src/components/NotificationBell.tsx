import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ArrowUpRight, Bell, X} from 'lucide-react';
import {Directory, get, mutate} from '../api/workspace';
import {useAuth} from '../context/AuthContext';
import {useChat} from '../context/ChatContext';
import {useApp} from '../context/AppContext';
import {visitUrl} from '../navigation';

interface Notice {
  id: number;
  title: string;
  body: string;
  url: string;
  created_at: string;
  read_at: string | null;
  kind: string;
}

interface Inbox extends Directory<Notice> {
  unread_count: number;
  push_configured: boolean;
  public_key: string;
}

const supported = () => typeof Notification !== 'undefined'
  && 'serviceWorker' in navigator
  && window.isSecureContext;

export function NotificationBell() {
  const {user} = useAuth();
  const {unreadCount: chatUnread} = useChat();
  const {pushToast} = useApp();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Inbox | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pushEnabled, setPushEnabled] = useState(false);
  const [muted, setMuted] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const sequence = useRef(0);
  const pushRef = useRef(false);
  const mutedRef = useRef(false);
  pushRef.current = pushEnabled;
  mutedRef.current = muted;

  const refresh = useCallback(async () => {
    const version = ++sequence.current;
    setLoading(true);
    try {
      const result = await get<Inbox>('notifications', {page: 1, page_size: 5});
      if (version === sequence.current) {
        setData(result);
        setError('');
      }
    } catch (reason) {
      if (version === sequence.current) {
        setError(reason instanceof Error ? reason.message : 'Unable to load notifications.');
      }
    } finally {
      if (version === sequence.current) setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    void refresh();
    const poll = window.setInterval(() => void refresh(), 30000);
    const visible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', visible);
    return () => {
      ++sequence.current;
      clearInterval(poll);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [refresh, user?.id]);

  useEffect(() => {
    const outside = (event: MouseEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    try {
      setMuted(localStorage.getItem(`notification-muted-${user.id}`) === 'true');
    } catch {
      // Storage may be unavailable.
    }
    if (!supported() || import.meta.env.MODE === 'test') return;
    let disposed = false;
    navigator.serviceWorker.register('/notifications-sw.js', {scope: '/'}).then(async registration => {
      const subscription = await registration.pushManager?.getSubscription();
      if (disposed) return;
      if (subscription && Notification.permission === 'granted') {
        try {
          await mutate('notifications/subscriptions', {subscription: subscription.toJSON()});
          if (!disposed) setPushEnabled(true);
        } catch {
          // Push delivery can remain unavailable while the in-app inbox works.
        }
      }
    }).catch(() => {});
    return () => {
      disposed = true;
    };
  }, [user?.id]);

  useEffect(() => {
    const receive = (event: Event) => {
      const notice = (event as CustomEvent<Notice>).detail;
      if (!notice) return;
      void refresh();
      pushToast(notice.title, 'info', notice.body);
      if (!supported() || Notification.permission !== 'granted' || pushRef.current || mutedRef.current) return;
      void navigator.serviceWorker.ready.then(registration =>
        registration.showNotification(notice.title, {
          body: notice.body,
          tag: `workspace-${notice.id}`,
          data: {url: notice.url},
        }),
      ).catch(() => {});
    };
    window.addEventListener('workspace-notification', receive);
    return () => window.removeEventListener('workspace-notification', receive);
  }, [refresh, pushToast]);

  const changeReadState = async (notice: Notice, openRecord = false) => {
    setBusy(true);
    setError('');
    try {
      await mutate('notifications', {
        action: notice.read_at && !openRecord ? 'unread' : 'read',
        id: notice.id,
      });
      await refresh();
      if (openRecord) {
        setOpen(false);
        visitUrl(notice.url);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update this notification.');
    } finally {
      setBusy(false);
    }
  };

  const markVisibleRead = async () => {
    if (!data?.results.length) return;
    setBusy(true);
    setError('');
    try {
      await mutate('notifications', {
        action: 'read_all',
        through: Math.max(...data.results.map(notice => notice.id)),
      });
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to mark notifications as read.');
    } finally {
      setBusy(false);
    }
  };

  const enablePush = async () => {
    if (!data?.push_configured) return;
    setBusy(true);
    setError('');
    try {
      if (!supported()) throw new Error('Browser notifications require HTTPS and a supported browser.');
      const result = await Notification.requestPermission();
      if (result !== 'granted') {
        throw new Error(result === 'denied'
          ? 'Notifications are blocked. Allow them in your browser site settings.'
          : 'Permission was not granted.');
      }
      const registration = await navigator.serviceWorker.register('/notifications-sw.js', {scope: '/'});
      await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      const raw = atob(data.public_key.replace(/-/g, '+').replace(/_/g, '/'));
      const key = Uint8Array.from(raw, character => character.charCodeAt(0));
      if (subscription) {
        const old = new Uint8Array(subscription.options.applicationServerKey || new ArrayBuffer(0));
        if (old.length !== key.length || old.some((value, index) => value !== key[index])) {
          await subscription.unsubscribe();
          subscription = null;
        }
      }
      subscription = subscription || await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: key,
      });
      await mutate('notifications/subscriptions', {subscription: subscription.toJSON()});
      setPushEnabled(true);
      setMuted(false);
      if (user) localStorage.setItem(`notification-muted-${user.id}`, 'false');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to enable browser alerts.');
    } finally {
      setBusy(false);
    }
  };

  const pausePush = async () => {
    setBusy(true);
    setError('');
    try {
      const registration = await navigator.serviceWorker.getRegistration('/');
      const subscription = await registration?.pushManager?.getSubscription();
      if (subscription) {
        await mutate('notifications/subscriptions', {endpoint: subscription.endpoint}, 'DELETE');
        await subscription.unsubscribe();
      }
      setPushEnabled(false);
      setMuted(true);
      if (user) localStorage.setItem(`notification-muted-${user.id}`, 'true');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to pause browser alerts.');
    } finally {
      setBusy(false);
    }
  };

  const total = data?.unread_count || 0;
  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-label="Alerts and notifications"
        aria-expanded={open}
        onClick={() => {
          setOpen(current => !current);
          if (!open) void refresh();
        }}
        className="relative flex h-8 w-8 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100"
      >
        <Bell size={17} />
        {total > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-red-700 px-1 text-[10px] text-white">{total > 99 ? '99+' : total}</span>}
      </button>
      {open && (
        <section aria-label="Notification inbox" className="absolute right-0 z-50 mt-2 w-[min(390px,calc(100vw-24px))] rounded-lg border border-slate-200 bg-white text-xs shadow-xl">
          <div className="flex items-center justify-between border-b p-3">
            <h2 className="text-sm font-semibold">Notifications <span className="font-normal text-slate-500">({total} unread)</span></h2>
            <button type="button" aria-label="Close notifications" onClick={() => setOpen(false)}><X size={16} /></button>
          </div>
          {data?.push_configured && (
            <div className="flex items-center justify-between border-b px-3 py-2">
              <span className="text-slate-600">Browser alerts</span>
              {pushEnabled && !muted ? (
                <button type="button" disabled={busy} onClick={() => void pausePush()} className="text-slate-600 underline disabled:opacity-50">Pause browser alerts</button>
              ) : (
                <button type="button" disabled={busy || !supported()} onClick={() => void enablePush()} className="text-blue-800 underline disabled:opacity-50">Enable browser alerts</button>
              )}
            </div>
          )}
          {error && <div role="alert" className="p-3 text-red-700">{error} <button type="button" className="underline" onClick={() => void refresh()}>Retry</button></div>}
          <div className="max-h-[45vh] overflow-y-auto" aria-busy={loading}>
            {chatUnread > 0 && (
              <button type="button" className="w-full border-b p-3 text-left text-blue-800" onClick={() => {setOpen(false); visitUrl('/chat');}}>
                {chatUnread} unread chat message{chatUnread === 1 ? '' : 's'} — open Chat
              </button>
            )}
            {!data?.results.length && !error && <p className="p-5 text-slate-500">{loading ? 'Loading notifications…' : 'You’re all caught up.'}</p>}
            {data?.results.map(notice => (
              <article key={notice.id} className={`border-b p-3 last:border-b-0 ${notice.read_at ? '' : 'bg-blue-50'}`}>
                <p className="font-semibold text-slate-900">{!notice.read_at && <span aria-label="Unread">● </span>}{notice.title}</p>
                <p className="mt-1 whitespace-pre-wrap break-words text-slate-600">{notice.body}</p>
                <time className="mt-1 block text-[11px] text-slate-500">{new Date(notice.created_at).toLocaleString()}</time>
                <div className="mt-2 flex items-center gap-3">
                  <button type="button" disabled={busy} onClick={() => void changeReadState(notice, true)} className="inline-flex items-center gap-1 font-medium text-blue-800 underline disabled:opacity-50">
                    Go view <ArrowUpRight className="h-3 w-3" />
                  </button>
                  <button type="button" disabled={busy} onClick={() => void changeReadState(notice)} className="text-slate-600 underline disabled:opacity-50">
                    {notice.read_at ? 'Mark unread' : 'Mark read'}
                  </button>
                </div>
              </article>
            ))}
          </div>
          <div className="flex items-center justify-between border-t p-3">
            <button type="button" disabled={busy || !total} onClick={() => void markVisibleRead()} className="text-slate-600 underline disabled:opacity-50">Mark through here read</button>
            <button type="button" onClick={() => {setOpen(false); visitUrl('/notifications');}} className="font-medium text-blue-800 underline">View all</button>
          </div>
        </section>
      )}
    </div>
  );
}
