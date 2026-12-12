// @vitest-environment jsdom
import React from 'react';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {get, mutate} from './api/workspace';
import {ChatPage} from './pages/ChatPage';

vi.mock('./api/workspace', () => ({get: vi.fn(), mutate: vi.fn(), url: (path: string) => `/api/workspace/${path}/`}));
vi.mock('./context/AuthContext', () => ({useAuth: () => ({user: {id: 701}})}));
vi.mock('./context/ChatContext', () => ({useChat: () => chatState}));

const conversation = {
  id: 8,
  kind: 'direct',
  title: '',
  display_name: 'Chat partner',
  members: [{id: 701, name: 'Current user', branch: 'Main'}, {id: 702, name: 'Chat partner', branch: 'Main'}],
  last_message: 'Earlier message',
  last_message_at: '2026-12-11T10:00:00Z',
  unread_count: 0,
};
const earlierMessage = {
  id: 81,
  conversation_id: 8,
  sender: {id: 702, name: 'Chat partner'},
  content: 'Earlier message',
  created_at: '2026-12-11T10:00:00Z',
  attachments: [],
};
let chatState: any;
let conversationRows: any[];
let messageRows: any[];

beforeEach(() => {
  window.history.replaceState(null, '', '/chat?conversation=8');
  chatState = {
    unreadCount: 0,
    socketState: 'open',
    connectionVersion: 0,
    lastEvent: null,
    error: '',
    send: vi.fn(() => true),
    refreshUnread: vi.fn(async () => {}),
    clearError: vi.fn(),
    requestNotificationPermission: vi.fn(async () => 'unsupported'),
  };
  conversationRows = [conversation];
  messageRows = [earlierMessage];
  vi.clearAllMocks();
  vi.mocked(get).mockImplementation(async (path: string) => {
    if (path === 'chat/conversations') return {results: conversationRows} as any;
    if (path === 'chat/users') return {results: []} as any;
    if (path === 'chat/conversations/8/messages') return {results: messageRows, has_more: false, next_before: null} as any;
    if (path === 'chat/unread') return {unread_count: 0} as any;
    throw new Error(`Unexpected chat GET: ${path}`);
  });
  vi.mocked(mutate).mockResolvedValue({} as any);
});

afterEach(cleanup);

it('reconciles chat history after a websocket reconnect and scrolls to the new message', async () => {
  const {container, rerender} = render(<ChatPage />);
  await screen.findAllByText('Earlier message');
  const pane = container.querySelector('.overflow-y-auto.overscroll-contain.p-4') as HTMLDivElement;
  Object.defineProperty(pane, 'scrollHeight', {configurable: true, value: 900});
  pane.scrollTop = 0;

  const newestMessage = {
    ...earlierMessage,
    id: 82,
    content: 'Message received while disconnected',
    created_at: '2026-12-12T10:00:00Z',
  };
  conversationRows = [{...conversation, last_message: newestMessage.content, last_message_at: newestMessage.created_at}];
  messageRows = [earlierMessage, newestMessage];
  chatState = {...chatState, connectionVersion: 1};
  rerender(<ChatPage />);

  expect((await screen.findAllByText('Message received while disconnected')).length).toBe(2);
  await waitFor(() => expect(pane.scrollTop).toBe(900));
});

it('shows and clears the remote participant typing indicator', async () => {
  const {rerender} = render(<ChatPage />);
  await screen.findAllByText('Earlier message');
  chatState = {
    ...chatState,
    lastEvent: {type: 'chat.typing', conversation_id: 8, user_id: 702, user_name: 'Chat partner', active: true},
  };
  rerender(<ChatPage />);
  expect(await screen.findByText(/Chat partner is typing/)).toBeTruthy();

  fireEvent.change(screen.getByPlaceholderText(/Write a message/), {target: {value: 'Hello'}});
  expect(chatState.send).toHaveBeenCalledWith({type: 'typing', conversation_id: 8, active: true});

  chatState = {
    ...chatState,
    lastEvent: {type: 'chat.typing', conversation_id: 8, user_id: 702, user_name: 'Chat partner', active: false},
  };
  rerender(<ChatPage />);
  await waitFor(() => expect(screen.queryByText(/Chat partner is typing/)).toBeNull());
});
