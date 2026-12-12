import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Bell, CheckCheck, ExternalLink, RotateCw} from 'lucide-react';
import {Directory, get, mutate} from '../api/workspace';
import {visitUrl} from '../navigation';

interface NotificationRecord {
  id: number;
  title: string;
  body: string;
  url: string;
  created_at: string;
  read_at: string | null;
  kind: string;
}

interface NotificationInbox extends Directory<NotificationRecord> {
  unread_count: number;
}

export function NotificationsPage() {
  const [data, setData] = useState<NotificationInbox | null>(null);
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const requestId = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++requestId.current;
    setLoading(true);
    try {
      const inbox = await get<NotificationInbox>('notifications', {
        page,
        page_size: 15,
        unread: unreadOnly ? 'true' : '',
      });
      if (request === requestId.current) {
        setData(inbox);
        setError('');
      }
    } catch (reason) {
      if (request === requestId.current) {
        setError(reason instanceof Error ? reason.message : 'Unable to load notifications.');
      }
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  }, [page, unreadOnly]);

  useEffect(() => {
    void refresh();
    const receive = () => void refresh();
    const visible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    window.addEventListener('workspace-notification', receive);
    document.addEventListener('visibilitychange', visible);
    return () => {
      ++requestId.current;
      window.removeEventListener('workspace-notification', receive);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [refresh]);

  const changeReadState = async (notice: NotificationRecord, action: 'read' | 'unread') => {
    setBusy(true);
    setError('');
    try {
      await mutate('notifications', {action, id: notice.id});
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update this notification.');
    } finally {
      setBusy(false);
    }
  };

  const openRecord = async (notice: NotificationRecord) => {
    setBusy(true);
    setError('');
    try {
      if (!notice.read_at) await mutate('notifications', {action: 'read', id: notice.id});
      visitUrl(notice.url);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to open this notification.');
    } finally {
      setBusy(false);
    }
  };

  const markPageRead = async () => {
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

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Notifications</h1>
          <p className="mt-1 text-sm text-slate-600">
            {data?.unread_count ?? 0} unread
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={unreadOnly}
              onChange={event => {
                setUnreadOnly(event.target.checked);
                setPage(1);
              }}
            />
            Unread only
          </label>
          <button
            type="button"
            disabled={busy || !data?.unread_count}
            onClick={() => void markPageRead()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-white disabled:opacity-50"
          >
            <CheckCheck className="h-4 w-4" />
            Mark through page read
          </button>
        </div>
      </header>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span>{error}</span>
          <button type="button" onClick={() => void refresh()} className="inline-flex items-center gap-1 underline">
            <RotateCw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      )}

      <div aria-busy={loading} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {!data?.results.length && !error ? (
          <div className="flex min-h-56 flex-col items-center justify-center gap-2 p-8 text-center">
            <Bell className="h-8 w-8 text-slate-300" />
            <p className="font-medium text-slate-700">{loading ? 'Loading notifications…' : 'You’re all caught up'}</p>
            {!loading && <p className="text-sm text-slate-500">New notifications will appear here.</p>}
          </div>
        ) : (
          data?.results.map(notice => (
            <article key={notice.id} className={`border-b border-slate-100 p-4 last:border-b-0 ${notice.read_at ? '' : 'bg-blue-50/70'}`}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <h2 className="flex items-start gap-2 font-semibold text-slate-900">
                    {!notice.read_at && <span aria-label="Unread" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blue-700" />}
                    <span>{notice.title}</span>
                  </h2>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-600">{notice.body}</p>
                  <time className="mt-2 block text-xs text-slate-500">{new Date(notice.created_at).toLocaleString()}</time>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void openRecord(notice)}
                    className="inline-flex items-center gap-1 rounded-md bg-blue-900 px-3 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50"
                  >
                    Go view <ExternalLink className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void changeReadState(notice, notice.read_at ? 'unread' : 'read')}
                    className="text-sm text-slate-600 underline hover:text-slate-900 disabled:opacity-50"
                  >
                    {notice.read_at ? 'Mark unread' : 'Mark read'}
                  </button>
                </div>
              </div>
            </article>
          ))
        )}
      </div>

      <footer className="flex items-center justify-between text-sm text-slate-600">
        <span>Page {data?.page ?? page} of {Math.max(data?.total_pages ?? 1, 1)}</span>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage(current => current - 1)}
            className="rounded-md border border-slate-300 px-3 py-1.5 hover:bg-white disabled:opacity-50"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={page >= (data?.total_pages ?? 1) || loading}
            onClick={() => setPage(current => current + 1)}
            className="rounded-md border border-slate-300 px-3 py-1.5 hover:bg-white disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </footer>
    </section>
  );
}
