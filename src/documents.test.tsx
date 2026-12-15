// @vitest-environment jsdom
import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {DocumentsPage} from './pages/DocumentsPage';
import {get,mutate} from './api/workspace';

vi.mock('./api/workspace', () => ({
  get: vi.fn(),
  mutate: vi.fn(),
  url: (path: string, query: Record<string, string | number> = {}) =>
    `/api/workspace/${path}/?${new URLSearchParams(Object.entries(query).map(([key, value]) => [key, String(value)]))}`,
}));
vi.mock('./api/auth', () => ({csrfToken: vi.fn().mockResolvedValue('csrf-token')}));

const catalog = {
  branches: [{id: 1, name: 'Main', status: 'Active'}],
  customers: [{id: 10, name: 'Customer One', branch_id: 1}],
  projects: [{id: 20, name: 'Kitchen', branch_id: 1, customer_id: 10, customer__name: 'Customer One'}],
};
const folder = {
  id: 5, name: 'Kitchen', parent_id: null, branch: {id: 1, name: 'Main'},
  customer: {id: 10, name: 'Customer One'}, project: {id: 20, name: 'Kitchen'},
  created_by: 'Owner', created_at: '2026-12-11T00:00:00Z', can_manage: true,
};
const listing = {
  current_folder: null, breadcrumbs: [], folders: [folder], documents: [],
  count: 0, page: 1, page_size: 30, total_pages: 1,
  branches: [{id: 1, name: 'Main', status: 'Active'}],
};

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, '', '/documents');
  vi.mocked(get).mockImplementation(async (path: string, query?: Record<string, string | number>) => {
    if (path === 'documents/catalog') return catalog as any;
    if (path === 'documents' && query?.folder === 5) {
      return {...listing, current_folder: folder, breadcrumbs: [{id: 5, name: 'Kitchen'}], folders: []} as any;
    }
    return listing as any;
  });
  vi.mocked(mutate).mockResolvedValue({...folder, id: 8, name: 'New folder'} as any);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('opens folders and shows the folder path', async () => {
  render(<DocumentsPage />);
  await screen.findByText('Kitchen');
  fireEvent.click(screen.getByText('Kitchen', {selector: 'span.block'}));
  await screen.findByRole('button', {name: 'Kitchen'});
  await waitFor(() => expect(get).toHaveBeenCalledWith('documents', expect.objectContaining({folder: 5})));
  expect(screen.getByRole('navigation', {name: 'Folder path'})).toBeTruthy();
});

it('switches between list and grid layouts', async () => {
  render(<DocumentsPage />);
  await screen.findByText('Kitchen');
  const folderButton = screen.getByText('Kitchen', {selector: 'span.block'}).closest('button');
  expect(folderButton?.parentElement?.className).toContain('px-4');
  fireEvent.click(screen.getByRole('button', {name: 'Show grid view'}));
  expect(folderButton?.parentElement?.className).toContain('rounded-lg');
  expect(screen.getByRole('button', {name: 'Show grid view'}).getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(screen.getByRole('button', {name: 'Show list view'}));
  expect(folderButton?.parentElement?.className).toContain('px-4');
});

it('creates a project-linked folder in the selected branch', async () => {
  render(<DocumentsPage />);
  await screen.findByText('Kitchen');
  fireEvent.click(screen.getAllByRole('button', {name: 'New folder'})[0]);
  fireEvent.change(screen.getByLabelText('Folder name'), {target: {value: 'Quotations'}});
  fireEvent.change(screen.getByLabelText('Project folder'), {target: {value: '20'}});
  fireEvent.click(screen.getByRole('button', {name: 'Create'}));
  await waitFor(() => expect(mutate).toHaveBeenCalledWith('documents', {
    name: 'Quotations',
    branch: 1,
    project: 20,
  }));
});


it('copies a folder to the selected destination without changing the browsing folder', async () => {
  render(<DocumentsPage/>);
  fireEvent.click(await screen.findByRole('button', {name: 'Copy folder Kitchen'}));
  await screen.findByRole('navigation', {name: 'Destination folder path'});
  const confirm = screen.getByRole('button', {name: 'Copy here'});
  await waitFor(() => expect((confirm as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(confirm);
  await waitFor(() => expect(mutate).toHaveBeenCalledWith('documents/transfer', {action: 'copy', items: [{id: 5, kind: 'folder'}], branch: 1, folder: null}));
});

it('moves selected folders after browsing to the destination', async () => {
  const destination = {...folder, id: 6, name: 'Archive', customer: null, project: null};
  vi.mocked(get).mockImplementation(async (path, query) => {
    if (path === 'documents/catalog') return catalog as any;
    if (query?.folder === 6) return {...listing, current_folder: destination, breadcrumbs: [{id: 6, name: 'Archive'}], folders: []} as any;
    return {...listing, folders: [folder, destination]} as any;
  });
  render(<DocumentsPage/>);
  fireEvent.click(await screen.findByLabelText('Select folder Kitchen'));
<<<<<<< HEAD
  fireEvent.click(screen.getByRole('button', {name: 'Move'}));
  const dialog = screen.getByRole('dialog');
  const destinationButton = await within(dialog).findByRole('button', {name: 'Archive'});
=======
  fireEvent.click(screen.getByRole('button', {name: /^Move$/}));
  const dialog = screen.getByRole('dialog');
  const destinationButton = await within(dialog).findByRole('button', {name: /^Archive$/});
>>>>>>> 69054b0eedd4e4511dda825ddc5e162f13444765
  fireEvent.click(destinationButton);
  await waitFor(() => expect(get).toHaveBeenCalledWith('documents', expect.objectContaining({folder: 6}), expect.any(AbortSignal)));
  const confirm = within(dialog).getByRole('button', {name: 'Move here'});
  await waitFor(() => expect((confirm as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(confirm);
  await waitFor(() => expect(mutate).toHaveBeenCalledWith('documents/transfer', {action: 'move', items: [{id: 5, kind: 'folder'}], branch: 1, folder: 6}));
});
