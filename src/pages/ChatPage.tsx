import React, {FormEvent, useCallback, useEffect, useRef, useState} from 'react';
import {ArrowLeft, Bell, Check, Circle, File, MessageCircle, Paperclip, Plus, Send, Users, X} from 'lucide-react';
import {get, mutate, url} from '../api/workspace';
import {csrfToken} from '../api/auth';
import {useAuth} from '../context/AuthContext';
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

interface CachedMessagePage extends MessagePage {
  has_more_known: boolean;
}

const chatListCache = new Map<number, {users: ChatUser[]; conversations: ChatConversation[]}>();
const messageCache = new Map<string, CachedMessagePage>();

function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]) {
  const byId = new Map(current.map(message => [message.id, message]));
  incoming.forEach(message => byId.set(message.id, message));
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

function mergeConversationSnapshots(current: ChatConversation[], fetched: ChatConversation[]) {
  const currentById = new Map(current.map(conversation => [conversation.id, conversation]));
  return fetched.map(conversation => {
    const local = currentById.get(conversation.id);
    if (!local) return conversation;
    const localTime = Date.parse(local.last_message_at || '1970-01-01T00:00:00Z');
    const fetchedTime = Date.parse(conversation.last_message_at || '1970-01-01T00:00:00Z');
    return localTime > fetchedTime
      ? {...conversation, last_message: local.last_message, last_message_at: local.last_message_at, unread_count: local.unread_count}
      : conversation;
  }).sort((left, right) =>
    Date.parse(right.last_message_at || '1970-01-01T00:00:00Z') -
    Date.parse(left.last_message_at || '1970-01-01T00:00:00Z'));
}

export function ChatPage() {
  const chat = useChat();
  const {user: authUser} = useAuth();
  const {connectionVersion} = chat;
  const cacheUserId = authUser?.id ?? null;
  const [users, setUsers] = useState<ChatUser[]>([]);
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [listsInitialized, setListsInitialized] = useState(false);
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
  const [typingUsers, setTypingUsers] = useState<Map<number, string>>(() => new Map());
  const messagesPaneRef = useRef<HTMLDivElement>(null);
  const shouldStickToBottomRef = useRef(true);
  const processedMessageIdsRef = useRef(new Set(chat.lastEvent?.message ? [chat.lastEvent.message.id] : []));
  const selectedIdRef = useRef<number | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  const typingTimersRef = useRef(new Map<number, number>());
  const typingTimerRef = useRef<number | undefined>(undefined);
  const lastTypingSentAtRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeConversation = conversations.find(item => item.id === selectedId) ?? null;

  const loadConversations = useCallback(async () => {
    const result = await get<{results: ChatConversation[]}>('chat/conversations');
    return result.results;
  }, []);

  const loadMessages = useCallback(async (id: number, before?: number) => {
    const result = await get<MessagePage>(`chat/conversations/${id}/messages`, before ? {before} : {});
    const key = `${cacheUserId}:${id}`;
    const cached = messageCache.get(key);
    const combined = mergeMessages(cached?.results ?? [], result.results);
    const page = {
      ...result,
      results: combined,
      has_more: before || !cached?.has_more_known ? result.has_more : cached.has_more,
      has_more_known: true,
    };
    messageCache.set(key, page);
    return page;
  }, [cacheUserId]);

  const syncLatest = useCallback(async () => {
    const conversationId = selectedIdRef.current;
    const [rows, page] = await Promise.all([
      loadConversations(),
      conversationId === null ? Promise.resolve(null) : loadMessages(conversationId),
    ]);
    setConversations(current => mergeConversationSnapshots(current, rows));
    if (!page || conversationId === null || selectedIdRef.current !== conversationId) return;
    const previousLast = messagesRef.current[messagesRef.current.length - 1];
    const mergedMessages = mergeMessages(messagesRef.current, page.results);
    const latest = mergedMessages[mergedMessages.length - 1];
    const hasNewRemoteMessage = Boolean(
      latest && (!previousLast || latest.id > previousLast.id) && latest.sender.id !== authUser?.id,
    );
    if (hasNewRemoteMessage) {
      shouldStickToBottomRef.current = true;
      void mutate(`chat/conversations/${conversationId}/read`, {}).then(() => {
        setConversations(current => current.map(item => item.id === conversationId ? {...item, unread_count: 0} : item));
        void chat.refreshUnread();
      }).catch(error => {
        setPageError(error instanceof Error ? error.message : 'Unable to update read status.');
      });
    }
    messagesRef.current = mergedMessages;
    setMessages(mergedMessages);
    setHasMore(page.has_more);
    if (shouldStickToBottomRef.current) {
      requestAnimationFrame(() => {
        const pane = messagesPaneRef.current;
        if (pane && shouldStickToBottomRef.current) pane.scrollTop = pane.scrollHeight;
      });
    }
  }, [authUser?.id, chat.refreshUnread, loadConversations, loadMessages]);

  useEffect(() => {
    if (!connectionVersion) return;
    void syncLatest().catch(error => {
      setPageError(error instanceof Error ? error.message : 'Unable to refresh the live chat.');
    });
  }, [connectionVersion, syncLatest]);

  useEffect(() => {
    const refreshVisibleChat = () => {
      if (!document.hidden) {
        void syncLatest().catch(error => {
          setPageError(error instanceof Error ? error.message : 'Unable to refresh the live chat.');
        });
      }
    };
    const timer = window.setInterval(refreshVisibleChat, 30000);
    window.addEventListener('focus', refreshVisibleChat);
    document.addEventListener('visibilitychange', refreshVisibleChat);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshVisibleChat);
      document.removeEventListener('visibilitychange', refreshVisibleChat);
    };
  }, [syncLatest]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    let active = true;
    const cached = cacheUserId === null ? undefined : chatListCache.get(cacheUserId);
    if (cached) {
      setUsers(cached.users);
      setConversations(cached.conversations);
      setListsInitialized(true);
      setLoading(false);
      const requested = Number(new URLSearchParams(window.location.search).get('conversation'));
      const initial = cached.conversations.find(row => row.id === requested) ?? cached.conversations[0];
      setSelectedId(current => current ?? initial?.id ?? null);
    } else {
      setLoading(true);
      setListsInitialized(false);
    }

    void loadConversations().then(rows => {
      if (!active) return;
      setConversations(rows);
      setListsInitialized(true);
      setLoading(false);
      const requested = Number(new URLSearchParams(window.location.search).get('conversation'));
      const initial = rows.find(row => row.id === requested) ?? rows[0];
      setSelectedId(current => current && rows.some(row => row.id === current) ? current : initial?.id ?? null);
    }).catch(error => {
      if (!active) return;
      setLoading(false);
      setPageError(error instanceof Error ? error.message : 'Unable to load chats.');
    });

    void get<{results: ChatUser[]}>('chat/users').then(result => {
      if (active) setUsers(result.results);
    }).catch(error => {
      if (active) setPageError(error instanceof Error ? error.message : 'Unable to load chat contacts.');
    });
    return () => {active = false;};
  }, [cacheUserId, loadConversations]);

  useEffect(() => {
    if (cacheUserId !== null && listsInitialized) {
      chatListCache.set(cacheUserId, {users, conversations});
    }
  }, [cacheUserId, conversations, listsInitialized, users]);

  useEffect(() => {
    const syncConversationFromUrl = () => {
      const requested = Number(new URLSearchParams(window.location.search).get('conversation'));
      const nextId = Number.isInteger(requested) && requested > 0 ? requested : null;
      selectedIdRef.current = nextId;
      setSelectedId(nextId);
    };
    window.addEventListener('popstate', syncConversationFromUrl);
    window.addEventListener('workspace-navigation', syncConversationFromUrl);
    return () => {
      window.removeEventListener('popstate', syncConversationFromUrl);
      window.removeEventListener('workspace-navigation', syncConversationFromUrl);
    };
  }, []);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    if (selectedId === null) {
      setMessages([]);
      messagesRef.current = [];
      setHasMore(false);
      return;
    }
    let active = true;
    setPageError('');
    shouldStickToBottomRef.current = true;
    const cached = messageCache.get(`${cacheUserId}:${selectedId}`);
    setMessages(cached?.results ?? []);
    messagesRef.current = cached?.results ?? [];
    setHasMore(cached?.has_more ?? false);
    requestAnimationFrame(() => {
      const pane = messagesPaneRef.current;
      if (pane) pane.scrollTop = pane.scrollHeight;
    });
    void loadMessages(selectedId).then(page => {
      if (!active) return;
      const mergedMessages = mergeMessages(messagesRef.current, page.results);
      setMessages(mergedMessages);
      messagesRef.current = mergedMessages;
      setHasMore(page.has_more);
      if (active && shouldStickToBottomRef.current) {
        requestAnimationFrame(() => {
          const pane = messagesPaneRef.current;
          if (pane && shouldStickToBottomRef.current) pane.scrollTop = pane.scrollHeight;
        });
      }
    }).catch(error => {
      if (active) setPageError(error instanceof Error ? error.message : 'Unable to load chat history.');
    });
    void mutate(`chat/conversations/${selectedId}/read`, {}).then(() => {
      if (!active) return;
      setConversations(current => current.map(item => item.id === selectedId ? {...item, unread_count: 0} : item));
      void chat.refreshUnread();
    }).catch(error => {
      if (active) setPageError(error instanceof Error ? error.message : 'Unable to mark this chat as read.');
    });
    return () => {
      active = false;
    };
  }, [selectedId, cacheUserId, chat.refreshUnread, loadMessages]);

  useEffect(() => {
    if (selectedId === null || chat.socketState !== 'open') return;
    chat.send({type: 'join', conversation_id: selectedId});
    return () => {
      if (typingTimerRef.current !== undefined) window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = undefined;
      lastTypingSentAtRef.current = 0;
      chat.send({type: 'typing', conversation_id: selectedId, active: false});
      chat.send({type: 'leave', conversation_id: selectedId});
    };
  }, [selectedId, chat.socketState, chat.send]);

  const stopTyping = useCallback((conversationId: number | null = selectedIdRef.current) => {
    if (typingTimerRef.current !== undefined) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = undefined;
    if (conversationId !== null) chat.send({type: 'typing', conversation_id: conversationId, active: false});
    lastTypingSentAtRef.current = 0;
  }, [chat.send]);

  const handleDraftChange = (value: string) => {
    setDraft(value);
    const conversationId = selectedIdRef.current;
    if (conversationId === null) return;
    if (!value.trim()) {
      stopTyping(conversationId);
      return;
    }
    if (Date.now() - lastTypingSentAtRef.current > 1200) {
      chat.send({type: 'typing', conversation_id: conversationId, active: true});
      lastTypingSentAtRef.current = Date.now();
    }
    if (typingTimerRef.current !== undefined) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => stopTyping(conversationId), 1800);
  };

  useEffect(() => {
    for (const timer of typingTimersRef.current.values()) window.clearTimeout(timer);
    typingTimersRef.current.clear();
    setTypingUsers(new Map());
    return () => {
      for (const timer of typingTimersRef.current.values()) window.clearTimeout(timer);
      typingTimersRef.current.clear();
    };
  }, [selectedId]);

  useEffect(() => {
    const event = chat.lastEvent;
    if (event?.type !== 'chat.typing' || event.conversation_id !== selectedId ||
        event.user_id === undefined || event.user_id === authUser?.id) return;
    const userId = event.user_id;
    const existingTimer = typingTimersRef.current.get(userId);
    if (existingTimer !== undefined) window.clearTimeout(existingTimer);
    if (!event.active) {
      typingTimersRef.current.delete(userId);
      setTypingUsers(current => {
        const next = new Map(current);
        next.delete(userId);
        return next;
      });
      return;
    }
    setTypingUsers(current => new Map(current).set(userId, event.user_name || 'Someone'));
    typingTimersRef.current.set(userId, window.setTimeout(() => {
      typingTimersRef.current.delete(userId);
      setTypingUsers(current => {
        const next = new Map(current);
        next.delete(userId);
        return next;
      });
    }, 3000));
  }, [authUser?.id, chat.lastEvent, selectedId]);

  const appendMessage = useCallback((message: ChatMessage, forceBottom = false) => {
    const key = `${cacheUserId}:${message.conversation_id}`;
    const cached = messageCache.get(key) ?? {
      results: [],
      has_more: false,
      next_before: null,
      has_more_known: false,
    };
    messageCache.set(key, {...cached, results: mergeMessages(cached.results, [message])});
    if (message.conversation_id !== selectedId) return;
    setMessages(current => {
      const merged = mergeMessages(current, [message]);
      messagesRef.current = merged;
      return merged;
    });
    const pane = messagesPaneRef.current;
    const nearBottom = !pane || pane.scrollHeight - pane.scrollTop - pane.clientHeight < 120;
    if (forceBottom || nearBottom) {
      shouldStickToBottomRef.current = true;
      requestAnimationFrame(() => {
        const currentPane = messagesPaneRef.current;
        if (currentPane) currentPane.scrollTo({top: currentPane.scrollHeight, behavior: 'auto'});
      });
    }
  }, [cacheUserId, selectedId]);

  useEffect(() => {
    const event = chat.lastEvent;
    const message = event?.message;
    if (!message) return;
    if (processedMessageIdsRef.current.has(message.id)) return;
    processedMessageIdsRef.current.add(message.id);
    if (processedMessageIdsRef.current.size > 200) {
      const oldest = processedMessageIdsRef.current.values().next().value;
      if (oldest !== undefined) processedMessageIdsRef.current.delete(oldest);
    }
    if (event.type === 'chat.message' || event.type === 'chat.notification') {
      const preview = message.content || message.attachments.map(file => file.name).join(', ') || 'Attachment';
      setConversations(current => current.map(item => item.id === message.conversation_id
        ? {
          ...item,
          last_message: preview,
          last_message_at: message.created_at,
          unread_count: event.type === 'chat.notification' && message.conversation_id !== selectedId
            ? item.unread_count + 1
            : item.unread_count,
        }
        : item).sort((left, right) =>
        Date.parse(right.last_message_at || '1970-01-01T00:00:00Z') -
        Date.parse(left.last_message_at || '1970-01-01T00:00:00Z')));
      const chatMessage: ChatMessage = {...message, attachments: message.attachments.map(file => ({...file}))};
      appendMessage(chatMessage, message.conversation_id === selectedId);
      if (message.conversation_id === selectedId) {
        void mutate(`chat/conversations/${message.conversation_id}/read`, {}).then(() => chat.refreshUnread()).catch(error => {
          setPageError(error instanceof Error ? error.message : 'Unable to update read status.');
        });
      }
    }
  }, [appendMessage, chat.lastEvent, chat.refreshUnread, selectedId]);

  const selectConversation = (id: number) => {
    selectedIdRef.current = id;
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
    const conversationId = selectedId;
    const pane = messagesPaneRef.current;
    const previousHeight = pane?.scrollHeight ?? 0;
    const previousTop = pane?.scrollTop ?? 0;
    setLoadingOlder(true);
    try {
      const page = await loadMessages(conversationId, before);
      if (selectedIdRef.current !== conversationId) return;
      setMessages(page.results);
      messagesRef.current = page.results;
      setHasMore(page.has_more);
      requestAnimationFrame(() => {
        if (selectedIdRef.current === conversationId && pane === messagesPaneRef.current && pane) {
          pane.scrollTop = previousTop + pane.scrollHeight - previousHeight;
        }
      });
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
    stopTyping(selectedId);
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
        const destination = url(`chat/conversations/${selectedId}/messages`);
        const token = await csrfToken();
        const response = await fetch(destination, {
          method: 'POST',
          credentials: 'include',
          headers: {'X-CSRFToken': token, Accept: 'application/json'},
          body: formData,
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Unable to send the message.');
        const saved = result as ChatMessage;
        appendMessage(saved);
        await markReadAndRefresh(selectedId);
      } else {
        const saved = await mutate<ChatMessage>(`chat/conversations/${selectedId}/messages`, {content});
        appendMessage(saved);
      }
      setDraft('');
      setFiles([]);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setConversations(await loadConversations());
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
    <div className="flex h-[calc(100dvh-7rem)] min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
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
        <div role="alert" className="mx-4 mt-3 flex shrink-0 items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          <span>{pageError || chat.error}</span>
          <button type="button" aria-label="Dismiss error" onClick={() => {setPageError(''); chat.clearError();}}><X className="h-4 w-4" /></button>
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[300px_minmax(0,1fr)]">
        <aside className={`${selectedId !== null ? 'hidden md:flex' : 'flex'} min-h-0 flex-col overflow-hidden border-b border-slate-200 md:border-b-0 md:border-r`}>
          <div className="flex shrink-0 items-center justify-between gap-2 p-3">
            <h2 className="text-sm font-semibold text-slate-800">Conversations</h2>
            <button type="button" onClick={() => setNewConversationOpen(open => !open)} className="inline-flex items-center gap-1 rounded-md bg-blue-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800">
              <Plus className="h-3.5 w-3.5" /> New
            </button>
          </div>
          <div className="shrink-0 px-3 pb-3">
            <input aria-label="Search conversations" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search conversations" className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100" />
          </div>
          {newConversationOpen && (
            <div className="mx-3 mb-3 max-h-[45%] shrink-0 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3">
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
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {loading ? <p className="px-4 py-6 text-sm text-slate-500">Loading conversations…</p> : filteredConversations.map(item => (
              <button key={item.id} type="button" onClick={() => selectConversation(item.id)} className={`flex w-full items-start gap-3 border-t border-slate-100 px-4 py-3 text-left hover:bg-slate-50 ${selectedId === item.id ? 'bg-blue-50' : ''}`}>
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-900">
                  {item.kind === 'group' ? <Users className="h-4 w-4" /> : <MessageCircle className="h-4 w-4" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium text-slate-900">{item.display_name}</span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      {item.last_message_at && <time className="text-[10px] text-slate-400">{new Date(item.last_message_at).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'})}</time>}
                      {item.unread_count > 0 && <span className="rounded-full bg-blue-900 px-1.5 py-0.5 text-[10px] font-semibold text-white">{item.unread_count}</span>}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs text-slate-500">{item.last_message || (item.kind === 'group' ? `${item.members.length} members` : 'No messages yet')}</p>
                </div>
              </button>
            ))}
            {!loading && filteredConversations.length === 0 && <p className="px-4 py-8 text-center text-sm text-slate-500">No conversations yet. Start one above.</p>}
          </div>
        </aside>

        <section className={`${selectedId === null ? 'hidden md:flex' : 'flex'} min-h-0 min-w-0 flex-col`}>
          {activeConversation ? (
            <>
              <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 px-4 py-3">
                <button type="button" aria-label="Back to conversations" onClick={() => {selectedIdRef.current = null; setSelectedId(null); visitUrl('/chat');}} className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 md:hidden">
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <div className="min-w-0">
                  <h2 className="truncate font-semibold text-slate-900">{activeConversation.display_name}</h2>
                  <p className="mt-0.5 truncate text-xs text-slate-500">{activeConversation.kind === 'group' ? activeConversation.members.map(member => member.name).join(', ') : activeConversation.members[0]?.branch || 'Direct conversation'}</p>
                </div>
              </header>
              <div
                ref={messagesPaneRef}
                onScroll={event => {
                  const pane = event.currentTarget;
                  shouldStickToBottomRef.current = pane.scrollHeight - pane.scrollTop - pane.clientHeight < 120;
                }}
                className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4"
              >
                {hasMore && <div className="text-center"><button type="button" disabled={loadingOlder} onClick={() => void loadOlder()} className="text-xs font-medium text-blue-800 hover:underline">{loadingOlder ? 'Loading…' : 'Load older messages'}</button></div>}
                {messages.map(message => (
                  <div key={message.id} className={`flex flex-col ${message.sender.id === authUser?.id ? 'items-end' : 'items-start'}`}>
                    <div className="mb-1 flex items-baseline gap-2">
                      <span className="text-xs font-semibold text-slate-700">{message.sender.id === authUser?.id ? 'You' : message.sender.name}</span>
                      <time className="text-[10px] text-slate-400">{new Date(message.created_at).toLocaleString()}</time>
                    </div>
                    <div className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-sm ${message.sender.id === authUser?.id ? 'rounded-br-md bg-blue-900 text-white' : 'rounded-bl-md bg-slate-100 text-slate-800'}`}>
                      {message.content && <p className="whitespace-pre-wrap break-words">{message.content}</p>}
                      {message.attachments.map(attachment => (
                        <a key={attachment.id} href={url(`chat/messages/${message.id}/attachments/${attachment.id}`)} target="_blank" rel="noreferrer" className={`mt-2 flex items-center gap-2 rounded border px-2.5 py-2 text-xs ${message.sender.id === authUser?.id ? 'border-blue-700 bg-blue-800 text-white hover:bg-blue-700' : 'border-slate-200 bg-white text-blue-800 hover:bg-blue-50'}`}>
                          <File className="h-4 w-4 shrink-0" /><span className="truncate">{attachment.name}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                ))}
                {messages.length === 0 && <div className="py-16 text-center text-sm text-slate-500">No messages here yet. Say hello.</div>}
              </div>
              {typingUsers.size > 0 && <div aria-live="polite" className="flex shrink-0 items-center gap-1.5 px-4 py-1 text-xs text-slate-500">
                <span>{[...typingUsers.values()].join(', ')} {[...typingUsers.values()].length === 1 ? 'is' : 'are'} typing</span>
                <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                  <i className="h-1 w-1 animate-bounce rounded-full bg-slate-400" />
                  <i className="h-1 w-1 animate-bounce rounded-full bg-slate-400 [animation-delay:120ms]" />
                  <i className="h-1 w-1 animate-bounce rounded-full bg-slate-400 [animation-delay:240ms]" />
                </span>
              </div>}
              <form onSubmit={submitMessage} className="shrink-0 border-t border-slate-200 p-3">
                {files.length > 0 && (
                  <div className="mb-2 flex gap-2 overflow-x-auto whitespace-nowrap">
                    {files.map((file, index) => <span key={`${file.name}-${index}`} className="inline-flex max-w-full shrink-0 items-center gap-1 rounded bg-slate-100 px-2 py-1 text-xs text-slate-700"><Paperclip className="h-3 w-3" /><span className="max-w-48 truncate">{file.name}</span><button type="button" aria-label={`Remove ${file.name}`} onClick={() => setFiles(current => current.filter((_, position) => position !== index))}><X className="h-3 w-3" /></button></span>)}
                  </div>
                )}
                <div className="flex items-end gap-2">
                  <input ref={fileInputRef} type="file" multiple className="hidden" onChange={event => setFiles(current => [...current, ...Array.from(event.target.files ?? [])])} />
                  <button type="button" aria-label="Attach files" onClick={() => fileInputRef.current?.click()} className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"><Paperclip className="h-5 w-5" /></button>
                  <textarea
                    value={draft}
                    onChange={event => handleDraftChange(event.target.value)}
                    onKeyDown={event => {
                      if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                        event.preventDefault();
                        event.currentTarget.form?.requestSubmit();
                      }
                    }}
                    maxLength={5000}
                    rows={1}
                    placeholder="Write a message… (Enter to send, Shift+Enter for a new line)"
                    className="h-11 min-h-11 max-h-11 min-w-0 flex-1 resize-none overflow-y-auto rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
                  />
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
