import React, {FormEvent, useCallback, useEffect, useRef, useState} from 'react';
import {Bell, Check, Circle, File, MessageCircle, Paperclip, Plus, Send, Users, X} from 'lucide-react';
import {get, mutate, url} from '../api/workspace';
import {csrfToken} from '../api/auth';
import {useChat} from '../context/ChatContext';
import {visitUrl} from '../navigation';

interface ChatUser {
  id: number;
  name: string;
  branch: string;
  is_owner: boolean;
}

interface ChatConversation {
  id: number;
  kind: 'direct' | 'group';
  title: string;
  display_name: string;
  members: {id: number; name: string; branch: string}[];
  last_message: string;
  last_message_at: string | null;
  unread_count: number;
}

interface ChatMessage {
  id: number;
  conversation_id: number;
  sender: {id: number; name: string};
  content: string;
  created_at: string;
  attachments: {id: number; name: string; size: number}[];
}

interface MessagePage {
  results: ChatMessage[];
  has_more: boolean;
  next_before: number | null;
}

export function ChatPage() {
  const chat = useChat();
  const [users, setUsers] = useState<ChatUser[]>([]);
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [draft, setDraft] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [query, setQuery] = useState('');
  const [newConversationOpen, setNewConversationOpen] = useState(false);
  const [groupTitle, setGroupTitle] = useState('');
  const [groupMembers, setGroupMembers] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [pageError, setPageError] = useState('');
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | 'unsupported'>(
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  );
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeConversation = conversations.find(item => item.id === selectedId) ?? null;

  const loadConversations = useCallback(async () => {
    const result = await get<{results: ChatConversation[]}>('chat/conversations');
    setConversations(result.results);
    return result.results;
  }, []);

  const loadMessages = useCallback(async (id: number, before?: number) => {
    const result = await get<MessagePage>(`chat/conversations/${id}/messages`, before ? {before} : {});
    setMessages(current => {
      if (!before) return result.results;
      const known = new Set(current.map(message => message.id));
      return [...result.results.filter(message => !known.has(message.id)), ...current];
    });
    setHasMore(result.has_more);
    return result;
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      get<{results: ChatUser[]}>('chat/users'),
      loadConversations(),
    ]).then(([userResult, rows]) => {
      if (!active) return;
      setUsers(userResult.results);
      const requested = Number(new URLSearchParams(window.location.search).get('conversation'));
      const initial = rows.find(row => row.id === requested) ?? rows[0];
      if (initial) setSelectedId(initial.id);
    }).catch(error => {
      if (active) setPageError(error instanceof Error ? error.message : 'Unable to load chats.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => {active = false;};
  }, [loadConversations]);

  useEffect(() => {
    const syncConversationFromUrl = () => {
      const requested = Number(new URLSearchParams(window.location.search).get('conversation'));
      setSelectedId(Number.isInteger(requested) && requested > 0 ? requested : null);
    };
    window.addEventListener('popstate', syncConversationFromUrl);
    window.addEventListener('workspace-navigation', syncConversationFromUrl);
    return () => {
      window.removeEventListener('popstate', syncConversationFromUrl);
      window.removeEventListener('workspace-navigation', syncConversationFromUrl);
    };
  }, []);

  useEffect(() => {
    if (selectedId === null) {
      setMessages([]);
      return;
    }
    let active = true;
    setMessages([]);
    setPageError('');
    void loadMessages(selectedId).catch(error => {
      if (active) setPageError(error instanceof Error ? error.message : 'Unable to load chat history.');
    });
    void mutate(`chat/conversations/${selectedId}/read`, {}).then(() => {
      if (!active) return;
      setConversations(current => current.map(item => item.id === selectedId ? {...item, unread_count: 0} : item));
      void chat.refreshUnread();
    }).catch(error => {
      if (active) setPageError(error instanceof Error ? error.message : 'Unable to mark this chat as read.');
    });
    if (chat.socketState === 'open') chat.send({type: 'join', conversation_id: selectedId});
    return () => {
      active = false;
      if (chat.socketState === 'open') chat.send({type: 'leave', conversation_id: selectedId});
    };
  }, [selectedId, chat.socketState, chat.send, chat.refreshUnread, loadMessages]);

  useEffect(() => {
    const event = chat.lastEvent;
    const message = event?.message;
    if (!message) return;
    if (event.type === 'chat.message' || event.type === 'chat.notification') {
      setConversations(current => current.map(item => item.id === message.conversation_id
        ? {...item, last_message: message.content || message.attachments.map(file => file.name).join(', ') || 'Attachment', last_message_at: message.created_at}
        : item));
      if (message.conversation_id === selectedId) {
        setMessages(current => current.some(item => item.id === message.id) ? current : [...current, {
          ...message,
          attachments: message.attachments.map(file => ({...file})),
        }]);
        void mutate(`chat/conversations/${message.conversation_id}/read`, {}).then(() => chat.refreshUnread()).catch(error => {
          setPageError(error instanceof Error ? error.message : 'Unable to update read status.');
        });
      } else if (event.type === 'chat.notification') {
        setConversations(current => current.map(item => item.id === message.conversation_id
          ? {...item, unread_count: item.unread_count + 1}
          : item));
      }
    }
  }, [chat.lastEvent, chat.refreshUnread, selectedId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({behavior: 'smooth', block: 'end'});
  }, [messages.length]);

  const selectConversation = (id: number) => {
    setSelectedId(id);
    visitUrl(`/chat?conversation=${id}`);
  };

  const createDirect = async (target: ChatUser) => {
    try {
      const conversation = await mutate<ChatConversation>('chat/conversations', {kind: 'direct', user_id: target.id});
      setConversations(current => [conversation, ...current.filter(item => item.id !== conversation.id)]);
      setNewConversationOpen(false);
      selectConversation(conversation.id);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Unable to start a direct chat.');
    }
  };

  const createGroup = async (event: FormEvent) => {
    event.preventDefault();
    try {
      const conversation = await mutate<ChatConversation>('chat/conversations', {
        kind: 'group',
        title: groupTitle,
        members: groupMembers,
      });
      setConversations(current => [conversation, ...current]);
      setGroupTitle('');
      setGroupMembers([]);
      setNewConversationOpen(false);
      selectConversation(conversation.id);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Unable to create the group chat.');
    }
  };

  const markReadAndRefresh = useCallback(async (id: number) => {
    await mutate(`chat/conversations/${id}/read`, {});
    setConversations(current => current.map(item => item.id === id ? {...item, unread_count: 0} : item));
    await chat.refreshUnread();
  }, [chat.refreshUnread]);

  const loadOlder = async () => {
    const before = messages[0]?.id;
    if (selectedId === null || !before || loadingOlder) return;
    setLoadingOlder(true);
    try {
      await loadMessages(selectedId, before);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Unable to load older messages.');
    } finally {
      setLoadingOlder(false);
    }
  };

  const enableNotifications = async () => {
    const permission = await chat.requestNotificationPermission();
    setNotificationPermission(permission);
    if (permission === 'unsupported') setPageError('This browser does not support desktop notifications.');
    else if (permission === 'denied') setPageError('Notifications are blocked for this site. Allow them in your browser settings.');
  };

  const submitMessage = async (event: FormEvent) => {
    event.preventDefault();
    if (selectedId === null || sending || (!draft.trim() && files.length === 0)) return;
    const content = draft.trim();
    if (files.length === 0 && chat.socketState === 'open' && chat.send({
      type: 'message',
      conversation_id: selectedId,
      content,
    })) {
      setDraft('');
      chat.clearError();
      return;
    }
    setSending(true);
    setPageError('');
    try {
      if (files.length > 0) {
        const formData = new FormData();
        formData.append('content', content);
        files.forEach(file => formData.append('files', file));
        const token = await csrfToken();
        const response = await fetch(url(`chat/conversations/${selectedId}/messages`), {
          method: 'POST',
          credentials: 'include',
          headers: {'X-CSRFToken': token, Accept: 'application/json'},
          body: formData,
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Unable to send the message.');
        const saved = result as ChatMessage;
        setMessages(current => current.some(item => item.id === saved.id) ? current : [...current, saved]);
        await markReadAndRefresh(selectedId);
      } else {
        const saved = await mutate<ChatMessage>(`chat/conversations/${selectedId}/messages`, {content});
        setMessages(current => current.some(item => item.id === saved.id) ? current : [...current, saved]);
      }
      setDraft('');
      setFiles([]);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await loadConversations();
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Unable to send the message.');
    } finally {
      setSending(false);
    }
  };

  const filteredConversations = conversations.filter(item => {
    const term = query.trim().toLowerCase();
    return !term || item.display_name.toLowerCase().includes(term) || item.members.some(member => member.name.toLowerCase().includes(term));
  });

  return (
    <div className="min-h-[calc(100vh-7rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Employee chat</h1>
          <p className="mt-0.5 text-sm text-slate-500">Direct and group conversations with your organization.</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <Circle className={`h-2.5 w-2.5 fill-current ${chat.socketState === 'open' ? 'text-emerald-500' : 'text-amber-500'}`} />
            {chat.socketState === 'open' ? 'Live' : chat.socketState === 'connecting' ? 'Connecting' : 'Reconnecting'}
          </span>
          <button type="button" onClick={() => void enableNotifications()} disabled={notificationPermission === 'granted'} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:cursor-default disabled:bg-slate-50">
            <Bell className="h-4 w-4" /> {notificationPermission === 'granted' ? 'Notifications enabled' : 'Enable notifications'}
          </button>
        </div>
      </div>

      {(pageError || chat.error) && (
        <div role="alert" className="mx-4 mt-4 flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          <span>{pageError || chat.error}</span>
          <button type="button" aria-label="Dismiss error" onClick={() => {setPageError(''); chat.clearError();}}><X className="h-4 w-4" /></button>
        </div>
      )}

      <div className="grid min-h-[620px] grid-cols-1 md:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="border-b border-slate-200 md:border-b-0 md:border-r">
          <div className="flex items-center justify-between gap-2 p-3">
            <h2 className="text-sm font-semibold text-slate-800">Conversations</h2>
            <button type="button" onClick={() => setNewConversationOpen(open => !open)} className="inline-flex items-center gap-1 rounded-md bg-blue-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800">
              <Plus className="h-3.5 w-3.5" /> New
            </button>
          </div>
          <div className="px-3 pb-3">
            <input aria-label="Search conversations" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search conversations" className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100" />
          </div>
          {newConversationOpen && (
            <div className="mx-3 mb-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <h3 className="mb-2 text-sm font-semibold text-slate-800">Start a conversation</h3>
              <div className="max-h-36 space-y-1 overflow-y-auto">
                {users.map(person => (
                  <button key={person.id} type="button" onClick={() => void createDirect(person)} className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm hover:bg-white">
                    <span className="truncate">{person.name}</span><span className="ml-2 shrink-0 text-xs text-slate-500">{person.branch || 'Organization'}</span>
                  </button>
                ))}
                {users.length === 0 && <p className="py-2 text-xs text-slate-500">No other active employees are available.</p>}
              </div>
              <form onSubmit={createGroup} className="mt-3 border-t border-slate-200 pt-3">
                <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="chat-group-title">Group name</label>
                <input id="chat-group-title" value={groupTitle} onChange={event => setGroupTitle(event.target.value)} required maxLength={120} placeholder="e.g. Sales team" className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm" />
                <p className="mb-1 mt-2 text-xs font-medium text-slate-700">Select at least two other members</p>
                <div className="max-h-32 space-y-1 overflow-y-auto">
                  {users.map(person => (
                    <label key={person.id} className="flex items-center gap-2 rounded px-1 py-1 text-xs text-slate-700 hover:bg-white">
                      <input type="checkbox" checked={groupMembers.includes(person.id)} onChange={event => setGroupMembers(current => event.target.checked ? [...current, person.id] : current.filter(id => id !== person.id))} />
                      <span className="truncate">{person.name}</span>
                    </label>
                  ))}
                </div>
                <button type="submit" disabled={groupMembers.length < 2 || !groupTitle.trim()} className="mt-2 w-full rounded-md bg-slate-800 px-3 py-2 text-xs font-medium text-white disabled:cursor-not-allowed disabled:opacity-50">
                  <Users className="mr-1 inline h-3.5 w-3.5" /> Create group
                </button>
              </form>
            </div>
          )}
          <div className="max-h-[calc(100vh-15rem)] overflow-y-auto">
            {loading ? <p className="px-4 py-6 text-sm text-slate-500">Loading conversations…</p> : filteredConversations.map(item => (
              <button key={item.id} type="button" onClick={() => selectConversation(item.id)} className={`flex w-full items-start gap-3 border-t border-slate-100 px-4 py-3 text-left hover:bg-slate-50 ${selectedId === item.id ? 'bg-blue-50' : ''}`}>
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-900">
                  {item.kind === 'group' ? <Users className="h-4 w-4" /> : <MessageCircle className="h-4 w-4" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium text-slate-900">{item.display_name}</span>
                    {item.unread_count > 0 && <span className="rounded-full bg-blue-900 px-1.5 py-0.5 text-[10px] font-semibold text-white">{item.unread_count}</span>}
                  </div>
                  <p className="mt-1 truncate text-xs text-slate-500">{item.last_message || (item.kind === 'group' ? `${item.members.length} members` : 'No messages yet')}</p>
                </div>
              </button>
            ))}
            {!loading && filteredConversations.length === 0 && <p className="px-4 py-8 text-center text-sm text-slate-500">No conversations yet. Start one above.</p>}
          </div>
        </aside>

        <section className="flex min-h-[620px] min-w-0 flex-col">
          {activeConversation ? (
            <>
              <header className="border-b border-slate-200 px-5 py-3">
                <h2 className="font-semibold text-slate-900">{activeConversation.display_name}</h2>
                <p className="mt-0.5 truncate text-xs text-slate-500">{activeConversation.kind === 'group' ? activeConversation.members.map(member => member.name).join(', ') : activeConversation.members[0]?.branch || 'Direct conversation'}</p>
              </header>
              <div className="flex-1 space-y-4 overflow-y-auto p-4">
                {hasMore && <div className="text-center"><button type="button" disabled={loadingOlder} onClick={() => void loadOlder()} className="text-xs font-medium text-blue-800 hover:underline">{loadingOlder ? 'Loading…' : 'Load older messages'}</button></div>}
                {messages.map(message => (
                  <div key={message.id} className="flex flex-col items-start">
                    <div className="mb-1 flex items-baseline gap-2">
                      <span className="text-xs font-semibold text-slate-700">{message.sender.name}</span>
                      <time className="text-[10px] text-slate-400">{new Date(message.created_at).toLocaleString()}</time>
                    </div>
                    <div className="max-w-[90%] rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-800">
                      {message.content && <p className="whitespace-pre-wrap break-words">{message.content}</p>}
                      {message.attachments.map(attachment => (
                        <a key={attachment.id} href={url(`chat/messages/${message.id}/attachments/${attachment.id}`)} target="_blank" rel="noreferrer" className="mt-2 flex items-center gap-2 rounded border border-slate-200 bg-white px-2.5 py-2 text-xs text-blue-800 hover:bg-blue-50">
                          <File className="h-4 w-4 shrink-0" /><span className="truncate">{attachment.name}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                ))}
                {messages.length === 0 && <div className="py-16 text-center text-sm text-slate-500">No messages here yet. Say hello.</div>}
                <div ref={bottomRef} />
              </div>
              <form onSubmit={submitMessage} className="border-t border-slate-200 p-3">
                {files.length > 0 && (
                  <div className="mb-2 flex flex-wrap gap-2">
                    {files.map((file, index) => <span key={`${file.name}-${index}`} className="inline-flex max-w-full items-center gap-1 rounded bg-slate-100 px-2 py-1 text-xs text-slate-700"><Paperclip className="h-3 w-3" /><span className="max-w-48 truncate">{file.name}</span><button type="button" aria-label={`Remove ${file.name}`} onClick={() => setFiles(current => current.filter((_, position) => position !== index))}><X className="h-3 w-3" /></button></span>)}
                  </div>
                )}
                <div className="flex items-end gap-2">
                  <input ref={fileInputRef} type="file" multiple className="hidden" onChange={event => setFiles(current => [...current, ...Array.from(event.target.files ?? [])])} />
                  <button type="button" aria-label="Attach files" onClick={() => fileInputRef.current?.click()} className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"><Paperclip className="h-5 w-5" /></button>
                  <textarea value={draft} onChange={event => setDraft(event.target.value)} maxLength={5000} rows={2} placeholder="Write a message…" className="min-h-10 flex-1 resize-y rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100" />
                  <button type="submit" disabled={sending || (!draft.trim() && files.length === 0)} className="rounded-md bg-blue-900 p-2.5 text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50" aria-label="Send message">
                    {sending ? <Check className="h-4 w-4" /> : <Send className="h-4 w-4" />}
                  </button>
                </div>
                <p className="mt-1 pl-1 text-[10px] text-slate-400">Up to 10 files per message, 5 MB each.</p>
              </form>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center text-slate-500">
              <MessageCircle className="h-10 w-10 text-slate-300" />
              <p className="font-medium text-slate-700">Select a conversation</p>
              <p className="text-sm">Or start a direct chat or group from the conversation list.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
