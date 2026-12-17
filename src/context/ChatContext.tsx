import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {get} from '../api/workspace';
import {useAuth} from './AuthContext';
import {useApp} from './AppContext';

export interface ChatEvent {
  type: 'chat.message' | 'chat.notification' | 'chat.joined' | 'chat.error' | 'chat.read' | 'chat.pong' | 'chat.typing' | 'notification.created';
  notification?: {id:number;title:string;body:string;url:string;created_at:string;read_at:string|null;kind:string};
  conversation_id?: number;
  user_id?: number;
  user_name?: string;
  active?: boolean;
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
  connectionVersion: number;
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
  connectionVersion: 0,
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
  const userId = user?.id;
  const [unreadCount, setUnreadCount] = useState(0);
  const [socketState, setSocketState] = useState<ChatContextValue['socketState']>('closed');
  const [connectionVersion, setConnectionVersion] = useState(0);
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
    try {
      socketRef.current.send(JSON.stringify(event));
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to send a live chat event.');
      return false;
    }
  }, []);

  const requestNotificationPermission = useCallback(async () => {
    if (typeof Notification === 'undefined') return 'unsupported' as const;
    if (Notification.permission === 'default') return Notification.requestPermission();
    return Notification.permission;
  }, []);

  useEffect(() => {
    if (!userId || import.meta.env.MODE === 'test') return;
    let disposed = false;
    let reconnectAttempt = 0;
    let reconnectTimer: number | undefined;
    let pollTimer: number | undefined;

    const connect = () => {
      if (disposed) return;
      setSocketState('connecting');
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${protocol}//${window.location.host}/ws/chat/?organization=${user?.organization?.id || ''}`);
      socketRef.current = socket;
      let heartbeatTimer: number | undefined;
      let pongTimer: number | undefined;
      let waitingForPong = false;
      const clearHeartbeat = () => {
        if (heartbeatTimer !== undefined) window.clearInterval(heartbeatTimer);
        if (pongTimer !== undefined) window.clearTimeout(pongTimer);
      };
      const sendHeartbeat = () => {
        if (socket.readyState !== WebSocket.OPEN) return;
        if (waitingForPong) {
          socket.close();
          return;
        }
        waitingForPong = true;
        try {
          socket.send(JSON.stringify({type: 'ping'}));
        } catch {
          socket.close();
          return;
        }
        pongTimer = window.setTimeout(() => {
          if (waitingForPong) socket.close();
        }, 10000);
      };
      socket.onopen = () => {
        if (disposed || socketRef.current !== socket) return;
        reconnectAttempt = 0;
        setSocketState('open');
        setError('');
        setConnectionVersion(version => version + 1);
        void refreshUnread();
        sendHeartbeat();
        heartbeatTimer = window.setInterval(sendHeartbeat, 25000);
      };
      socket.onmessage = event => {
        if (disposed || socketRef.current !== socket) return;
        let incoming: ChatEvent;
        try {
          incoming = JSON.parse(event.data) as ChatEvent;
        } catch {
          setError('Received an unreadable chat event.');
          return;
        }
        if (incoming.type === 'chat.pong') {
          waitingForPong = false;
          if (pongTimer !== undefined) window.clearTimeout(pongTimer);
          return;
        }
        setLastEvent(incoming);
        if (incoming.type === 'notification.created') {
          window.dispatchEvent(new CustomEvent('workspace-notification', {detail: incoming.notification}));
        }
        if (incoming.type === 'chat.error') {
          setError(incoming.error || 'The chat message could not be sent.');
          pushToast('Chat action failed', 'error', incoming.error);
        }
        if (incoming.type === 'chat.notification' && incoming.message && incoming.message.sender.id !== userId) {
          void refreshUnread();
        }
      };
      socket.onerror = () => {
        if (disposed || socketRef.current !== socket) return;
        setError('The live chat connection was interrupted. Reconnecting…');
        socket.close();
      };
      socket.onclose = () => {
        clearHeartbeat();
        if (socketRef.current !== socket) return;
        socketRef.current = null;
        if (disposed) return;
        setSocketState('closed');
        const delay = Math.min(1000 * (2 ** reconnectAttempt), 30000);
        reconnectAttempt += 1;
        reconnectTimer = window.setTimeout(connect, delay);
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
  }, [pushToast, refreshUnread, userId]);

  const value = useMemo(() => ({
    unreadCount,
    socketState,
    connectionVersion,
    lastEvent,
    error,
    send,
    refreshUnread,
    clearError: () => setError(''),
    requestNotificationPermission,
  }), [unreadCount, socketState, connectionVersion, lastEvent, error, send, refreshUnread, requestNotificationPermission]);

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat() {
  return useContext(ChatContext);
}
