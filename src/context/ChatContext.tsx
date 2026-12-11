import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {get} from '../api/workspace';
import {useAuth} from './AuthContext';
import {useApp} from './AppContext';
import {visitUrl} from '../navigation';

export interface ChatEvent {
  type: 'chat.message' | 'chat.notification' | 'chat.joined' | 'chat.error' | 'chat.read';
  conversation_id?: number;
  message?: {
    id: number;
    conversation_id: number;
    sender: {id: number; name: string};
    content: string;
    created_at: string;
    attachments: {id: number; name: string; size: number}[];
  };
  error?: string;
}

interface ChatContextValue {
  unreadCount: number;
  socketState: 'connecting' | 'open' | 'closed';
  lastEvent: ChatEvent | null;
  error: string;
  send: (event: Record<string, unknown>) => boolean;
  refreshUnread: () => Promise<void>;
  clearError: () => void;
  requestNotificationPermission: () => Promise<NotificationPermission | 'unsupported'>;
}

const ChatContext = createContext<ChatContextValue>({
  unreadCount: 0,
  socketState: 'closed',
  lastEvent: null,
  error: '',
  send: () => false,
  refreshUnread: async () => {},
  clearError: () => {},
  requestNotificationPermission: async () => 'unsupported',
});

export function ChatProvider({children}: {children: React.ReactNode}) {
  const {user} = useAuth();
  const {pushToast} = useApp();
  const [unreadCount, setUnreadCount] = useState(0);
  const [socketState, setSocketState] = useState<ChatContextValue['socketState']>('closed');
  const [lastEvent, setLastEvent] = useState<ChatEvent | null>(null);
  const [error, setError] = useState('');
  const socketRef = useRef<WebSocket | null>(null);

  const refreshUnread = useCallback(async () => {
    try {
      const result = await get<{unread_count: number}>('chat/unread');
      setUnreadCount(result.unread_count);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  const send = useCallback((event: Record<string, unknown>) => {
    if (!socketRef.current || socketRef.current.readyState !== WebSocket.OPEN) return false;
    socketRef.current.send(JSON.stringify(event));
    return true;
  }, []);

  const requestNotificationPermission = useCallback(async () => {
    if (typeof Notification === 'undefined') return 'unsupported' as const;
    if (Notification.permission === 'default') return Notification.requestPermission();
    return Notification.permission;
  }, []);

  useEffect(() => {
    if (!user || import.meta.env.MODE === 'test') return;
    let disposed = false;
    let reconnectTimer: number | undefined;
    let pollTimer: number | undefined;

    const connect = () => {
      if (disposed) return;
      setSocketState('connecting');
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${protocol}//${window.location.host}/ws/chat/`);
      socketRef.current = socket;
      socket.onopen = () => {
        setSocketState('open');
        void refreshUnread();
      };
      socket.onmessage = event => {
        let incoming: ChatEvent;
        try {
          incoming = JSON.parse(event.data) as ChatEvent;
        } catch {
          setError('Received an unreadable chat event.');
          return;
        }
        setLastEvent(incoming);
        if (incoming.type === 'chat.error') {
          setError(incoming.error || 'The chat message could not be sent.');
          pushToast('Chat action failed', 'error', incoming.error);
        }
        if (incoming.type === 'chat.notification' && incoming.message && incoming.message.sender.id !== user.id) {
          const message = incoming.message;
          const preview = message.content || message.attachments.map(file => file.name).join(', ') || 'Sent an attachment';
          pushToast(`${message.sender.name} sent a message`, 'info', preview);
          if (document.visibilityState === 'hidden' && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            const notice = new Notification(message.sender.name, {
              body: preview,
              tag: `chat-${message.conversation_id}`,
            });
            notice.onclick = () => {
              window.focus();
              visitUrl(`/chat?conversation=${message.conversation_id}`);
              notice.close();
            };
          }
          void refreshUnread();
        }
      };
      socket.onerror = () => setSocketState('closed');
      socket.onclose = () => {
        socketRef.current = null;
        setSocketState('closed');
        if (!disposed) reconnectTimer = window.setTimeout(connect, 5000);
      };
    };

    void refreshUnread();
    connect();
    pollTimer = window.setInterval(() => void refreshUnread(), 30000);
    return () => {
      disposed = true;
      if (reconnectTimer !== undefined) window.clearTimeout(reconnectTimer);
      if (pollTimer !== undefined) window.clearInterval(pollTimer);
      socketRef.current?.close();
      socketRef.current = null;
      setSocketState('closed');
    };
  }, [pushToast, refreshUnread, user]);

  const value = useMemo(() => ({
    unreadCount,
    socketState,
    lastEvent,
    error,
    send,
    refreshUnread,
    clearError: () => setError(''),
    requestNotificationPermission,
  }), [unreadCount, socketState, lastEvent, error, send, refreshUnread, requestNotificationPermission]);

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat() {
  return useContext(ChatContext);
}
