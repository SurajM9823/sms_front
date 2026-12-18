import React, {FormEvent, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Copy, Move, Download, File, FilePlus2, Folder, FolderOpen, LayoutGrid, List, Pencil, Search, Trash2, Upload, X} from 'lucide-react';
import {Modal} from '../components/ui/Modal';
import {Button} from '../components/ui/Button';
import {csrfToken} from '../api/auth';
import {get, mutate, url} from '../api/workspace';

interface DocumentFolder {
  id: number;
  name: string;
  parent_id: number | null;
  branch: {id: number; name: string};
  customer: {id: number; name: string} | null;
  project: {id: number; name: string} | null;
  created_by: string;
  created_at: string;
  can_manage: boolean;
}

interface OfficeDocument {
  id: number;
  name: string;
  category: 'Quotation' | 'Drawing' | 'Measurement' | 'Handover' | 'Other';
  size: number;
  content_type: string;
  previewable: boolean;
  created_at: string;
  uploaded_by: string;
  branch: {id: number; name: string};
  folder: {id: number; name: string} | null;
  folder_path: {id: number; name: string}[];
  customer: {id: number; name: string} | null;
  project: {id: number; name: string} | null;
  can_manage: boolean;
}

interface DocumentCatalog {
  branches: {id: number; name: string; status: string}[];
  customers: {id: number; name: string; branch_id: number}[];
  projects: {id: number; name: string; branch_id: number; customer_id: number; customer__name: string}[];
}

interface DocumentListing {
  current_folder: DocumentFolder | null;
  breadcrumbs: {id: number; name: string}[];
  folders: DocumentFolder[];
  documents: OfficeDocument[];
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  branches: {id: number; name: string}[];
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

type TransferItem = {id: number; kind: 'file' | 'folder'; name: string; can_manage: boolean};

export function DocumentsPage() {
  const [catalog, setCatalog] = useState<DocumentCatalog | null>(null);
  const [listing, setListing] = useState<DocumentListing | null>(null);
  const [folderId, setFolderId] = useState<number | null>(null);
  const [branchFilter, setBranchFilter] = useState('all');
  const [targetBranch, setTargetBranch] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [uploadCategory, setUploadCategory] = useState('Other');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [folderFormOpen, setFolderFormOpen] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [folderCustomer, setFolderCustomer] = useState('');
  const [folderProject, setFolderProject] = useState('');
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const uploadInput = useRef<HTMLInputElement>(null);

  const [selected, setSelected] = useState<TransferItem[]>([]);
  const [transfer, setTransfer] = useState<{action: 'copy' | 'move'; items: TransferItem[]} | null>(null);
  const [destinationBranch, setDestinationBranch] = useState('');
  const [destinationFolder, setDestinationFolder] = useState<number | null>(null);
  const [destination, setDestination] = useState<DocumentListing | null>(null);
  const [destinationLoading, setDestinationLoading] = useState(false);
  const [transferError, setTransferError] = useState('');
  useEffect(() => {setSelected([]);}, [folderId, branchFilter, page, search, categoryFilter]);
  useEffect(() => {
    if (!transfer || !destinationBranch) return;
    const controller = new AbortController();
    setDestinationLoading(true); setTransferError(''); setDestination(null);
    get<DocumentListing>('documents', {branch: destinationBranch, folder: destinationFolder ?? '', page_size: 1}, controller.signal)
      .then(result => {if (!controller.signal.aborted) setDestination(result);})
      .catch(reason => {if (!controller.signal.aborted) setTransferError(reason.message);})
      .finally(() => {if (!controller.signal.aborted) setDestinationLoading(false);});
    return () => controller.abort();
  }, [transfer, destinationBranch, destinationFolder]);
  function toggleSelection(item: TransferItem) {
    setSelected(rows => rows.some(row => row.id === item.id && row.kind === item.kind) ? rows.filter(row => row.id !== item.id || row.kind !== item.kind) : [...rows, item]);
  }
  function beginTransfer(action: 'copy' | 'move', items: TransferItem[]) {
    setTransfer({action, items}); setDestinationBranch(String(selectedFolder?.branch.id || (branchFilter !== 'all' ? branchFilter : targetBranch)));
    setDestinationFolder(folderId); setTransferError('');
  }
  async function confirmTransfer() {
    if (!transfer || !destinationBranch || !destination || busy) return;
    setBusy(true); setTransferError('');
    try {
      await mutate('documents/transfer', {action: transfer.action, items: transfer.items.map(({id, kind}) => ({id, kind})), branch: Number(destinationBranch), folder: destinationFolder});
      setTransfer(null); setSelected([]); await refresh();
    } catch (reason) {setTransferError(reason instanceof Error ? reason.message : 'Unable to transfer documents.');}
    finally {setBusy(false);}
  }

  const activeBranches = useMemo(
    () => (catalog?.branches || []).filter(branch => branch.status === 'Active'),
    [catalog],
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await get<DocumentListing>('documents', {
        folder: folderId ?? '',
        branch: branchFilter,
        search: search.trim(),
        category: categoryFilter,
        page,
        page_size: 30,
      });
      setListing(result);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load documents.');
    } finally {
      setLoading(false);
    }
  }, [branchFilter, categoryFilter, folderId, page, search]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    let active = true;
    void get<DocumentCatalog>('documents/catalog').then(result => {
      if (!active) return;
      setCatalog(result);
      const firstBranch = result.branches.find(branch => branch.status === 'Active');
      if (firstBranch) setTargetBranch(current => current || String(firstBranch.id));
    }).catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : 'Unable to load document options.');
    });
    return () => {active = false;};
  }, []);

  const selectedFolder = listing?.current_folder ?? null;
  const branchOptions = catalog?.branches ?? listing?.branches ?? [];
  const customerOptions = catalog?.customers.filter(customer => customer.branch_id === Number(targetBranch)) ?? [];
  const projectOptions = catalog?.projects.filter(project => project.branch_id === Number(targetBranch)) ?? [];

  const openFolder = (id: number | null) => {
    setFolderId(id);
    setPage(1);
    if (search) setSearch('');
  };

  const createFolder = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const payload: Record<string, string | number> = {name: folderName.trim()};
      if (selectedFolder) payload.parent = selectedFolder.id;
      else payload.branch = Number(targetBranch);
      if (!selectedFolder && folderProject) payload.project = Number(folderProject);
      else if (!selectedFolder && folderCustomer) payload.customer = Number(folderCustomer);
      const folder = await mutate<DocumentFolder>('documents', payload);
      setFolderName('');
      setFolderCustomer('');
      setFolderProject('');
      setFolderFormOpen(false);
      openFolder(folder.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to create the folder.');
    } finally {
      setBusy(false);
    }
  };

  const upload = async (event: FormEvent) => {
    event.preventDefault();
    if (!uploadFiles.length) {
      setError('Choose one or more files to upload.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const form = new FormData();
      uploadFiles.forEach(file => form.append('files', file));
      form.append('category', uploadCategory);
      if (selectedFolder) form.append('folder', String(selectedFolder.id));
      else form.append('branch', targetBranch);
      const response = await fetch(url('documents/files'), {
        method: 'POST',
        credentials: 'include',
        headers: {'X-CSRFToken': await csrfToken(), Accept: 'application/json'},
        body: form,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to upload files.');
      setUploadFiles([]);
      if (uploadInput.current) uploadInput.current.value = '';
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to upload files.');
    } finally {
      setBusy(false);
    }
  };

  const renameFolder = async (folder: DocumentFolder) => {
    const name = window.prompt('New folder name', folder.name);
    if (name === null || name.trim() === folder.name) return;
    setBusy(true);
    setError('');
    try {
      await mutate(`documents/folders/${folder.id}`, {name: name.trim()}, 'PATCH');
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to rename the folder.');
    } finally {
      setBusy(false);
    }
  };

  const deleteFolder = async (folder: DocumentFolder) => {
    if (!window.confirm(`Delete the empty folder “${folder.name}”?`)) return;
    setBusy(true);
    setError('');
    try {
      await mutate(`documents/folders/${folder.id}`, {}, 'DELETE');
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to delete the folder.');
    } finally {
      setBusy(false);
    }
  };

  const renameDocument = async (file: OfficeDocument) => {
    const name = window.prompt('New file name (keep the extension)', file.name);
    if (name === null || name.trim() === file.name) return;
    setBusy(true);
    setError('');
    try {
      await mutate(`documents/files/${file.id}`, {name: name.trim()}, 'PATCH');
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to rename the file.');
    } finally {
      setBusy(false);
    }
  };

  const deleteDocument = async (file: OfficeDocument) => {
    if (!window.confirm(`Delete “${file.name}” permanently?`)) return;
    setBusy(true);
    setError('');
    try {
      await mutate(`documents/files/${file.id}`, {}, 'DELETE');
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to delete the file.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Documents</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div role="group" aria-label="Document view" className="inline-flex rounded-md border border-slate-300 bg-white p-1">
            <button
              type="button"
              aria-label="Show list view"
              aria-pressed={viewMode === 'list'}
              onClick={() => setViewMode('list')}
              className={`rounded p-1.5 ${viewMode === 'list' ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:bg-slate-50'}`}
            >
              <List className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Show grid view"
              aria-pressed={viewMode === 'grid'}
              onClick={() => setViewMode('grid')}
              className={`rounded p-1.5 ${viewMode === 'grid' ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:bg-slate-50'}`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
          </div>
          {branchOptions.length > 1 && (
            <label className="text-sm text-slate-600">
              Browse branch
              <select
                aria-label="Browse branch"
                value={branchFilter}
                onChange={event => {
                  setBranchFilter(event.target.value);
                  if (event.target.value !== 'all') setTargetBranch(event.target.value);
                  setFolderId(null);
                  setPage(1);
                }}
                className="ml-2 rounded-md border border-slate-300 bg-white px-3 py-2"
              >
                <option value="all">All branches</option>
                {branchOptions.map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
              </select>
            </label>
          )}
          <label className="text-sm text-slate-600">
            Type
            <select aria-label="Filter by document type" value={categoryFilter} onChange={event => {setCategoryFilter(event.target.value); setPage(1);}} className="ml-2 rounded-md border border-slate-300 bg-white px-2.5 py-2">
              <option value="all">All</option>
              <option value="Quotation">Quotation</option>
              <option value="Drawing">Drawing</option>
              <option value="Measurement">Measurement</option>
              <option value="Handover">Handover</option>
              <option value="Other">Other</option>
            </select>
          </label>
        </div>
      </header>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span>{error}</span>
          <button type="button" aria-label="Dismiss error" onClick={() => setError('')}><X className="h-4 w-4" /></button>
        </div>
      )}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
          <nav aria-label="Folder path" className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
            <button type="button" onClick={() => openFolder(null)} className="font-medium text-blue-800 hover:underline">Documents</button>
            {!search.trim() && listing?.breadcrumbs.map(crumb => (
              <React.Fragment key={crumb.id}>
                <span className="text-slate-400">/</span>
                <button type="button" onClick={() => openFolder(crumb.id)} className="max-w-48 truncate text-blue-800 hover:underline">{crumb.name}</button>
              </React.Fragment>
            ))}
            {search.trim() && <span className="font-medium text-slate-800">Search results</span>}
          </nav>
          <label className="relative min-w-48 flex-1 sm:max-w-xs">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              aria-label="Search documents"
              value={search}
              onChange={event => {setSearch(event.target.value); setPage(1);}}
              placeholder="Search files and folders"
              className="w-full rounded-md border border-slate-300 py-2 pl-8 pr-3 text-sm"
            />
          </label>
          <div className="flex gap-2">
            <button type="button" onClick={() => setFolderFormOpen(open => !open)} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
              <Folder className="h-4 w-4" /> New folder
            </button>
          </div>
        </div>

        {folderFormOpen && (
          <form onSubmit={createFolder} className="grid gap-3 border-b border-slate-200 bg-slate-50 p-4 md:grid-cols-[minmax(180px,1fr)_180px_220px_220px_auto] md:items-end">
            <label className="text-xs font-medium text-slate-700">
              Folder name
              <input autoFocus required maxLength={120} value={folderName} onChange={event => setFolderName(event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm" />
            </label>
            {!selectedFolder && (
              <>
                <label className="text-xs font-medium text-slate-700">
                  Branch
                  <select required value={targetBranch} onChange={event => {setTargetBranch(event.target.value); setFolderCustomer(''); setFolderProject('');}} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                    <option value="" disabled>Select branch</option>
                    {activeBranches.map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                  </select>
                </label>
                <label className="text-xs font-medium text-slate-700">
                  Customer folder
                  <select value={folderCustomer} disabled={!!folderProject} onChange={event => setFolderCustomer(event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                    <option value="">No customer link</option>
                    {customerOptions.map(customer => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
                  </select>
                </label>
                <label className="text-xs font-medium text-slate-700">
                  Project folder
                  <select value={folderProject} onChange={event => {setFolderProject(event.target.value); if (event.target.value) setFolderCustomer('');}} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                    <option value="">No project link</option>
                    {projectOptions.map(project => <option key={project.id} value={project.id}>{project.name} · {project.customer__name}</option>)}
                  </select>
                </label>
              </>
            )}
            <div className="flex gap-2">
              <button type="submit" disabled={busy || (!selectedFolder && !targetBranch)} className="rounded-md bg-blue-900 px-3 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50">Create</button>
              <button type="button" onClick={() => setFolderFormOpen(false)} className="rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-700">Cancel</button>
            </div>
          </form>
        )}

        <form onSubmit={upload} className="flex flex-wrap items-end gap-3 border-b border-slate-200 p-4">
          <label className="min-w-52 flex-1 text-xs font-medium text-slate-700">
            Upload documents
            <input
              ref={uploadInput}
              aria-label="Upload documents"
              type="file"
              multiple
              accept=".pdf,.png,.jpg,.jpeg,.webp,.avif,.docx,.xlsx,.pptx,.txt,.csv,.dxf,.dwg"
              onChange={event => setUploadFiles(Array.from(event.target.files || []))}
              className="mt-1 block w-full cursor-pointer rounded-md border border-slate-300 bg-white text-sm text-slate-700 shadow-sm file:mr-3 file:cursor-pointer file:border-0 file:border-r file:border-solid file:border-slate-300 file:bg-slate-50 file:px-3 file:py-2 file:text-sm file:font-medium file:text-slate-700 hover:file:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              disabled={busy}
            />
            <span className="mt-1 block text-[11px] font-normal text-slate-500">Images are optimized and saved as AVIF.</span>
          </label>
          {!selectedFolder && (
            <label className="text-xs font-medium text-slate-700">
              Save in branch
              <select required value={targetBranch} onChange={event => setTargetBranch(event.target.value)} className="mt-1 block rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                <option value="" disabled>Select branch</option>
                {activeBranches.map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
              </select>
            </label>
          )}
          <label className="text-xs font-medium text-slate-700">
            Document type
            <select value={uploadCategory} onChange={event => setUploadCategory(event.target.value)} className="mt-1 block rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="Quotation">Quotation</option>
              <option value="Drawing">Drawing</option>
              <option value="Measurement">Measurement</option>
              <option value="Handover">Handover</option>
              <option value="Other">Other</option>
            </select>
          </label>
          <button type="submit" disabled={busy || !uploadFiles.length || (!selectedFolder && !targetBranch)} className="inline-flex items-center gap-1.5 rounded-md bg-blue-900 px-3 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50">
            <Upload className="h-4 w-4" /> {busy ? 'Working…' : `Upload${uploadFiles.length ? ` ${uploadFiles.length}` : ''}`}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-2 text-xs">
          <label className="flex items-center gap-2"><input type="checkbox" aria-label="Select all documents and folders" disabled={loading || !(listing?.folders.length || listing?.documents.length)} checked={!!selected.length && selected.length === (listing?.folders.length || 0)+(listing?.documents.length || 0)} onChange={event => setSelected(event.target.checked ? [...(listing?.folders || []).map(folder => ({id: folder.id, kind: 'folder' as const, name: folder.name, can_manage: folder.can_manage})), ...(listing?.documents || []).map(file => ({id: file.id, kind: 'file' as const, name: file.name, can_manage: file.can_manage}))] : [])}/>{selected.length ? `${selected.length} selected` : 'Select files or folders'}</label>
          <Button size="sm" disabled={!selected.length || busy} onClick={() => beginTransfer('copy', selected)}><Copy className="h-3.5 w-3.5"/> Copy</Button>
          <Button size="sm" disabled={!selected.length || busy || selected.some(row => !row.can_manage)} onClick={() => beginTransfer('move', selected)}><Move className="h-3.5 w-3.5"/> Move</Button>
        </div>
        <div aria-busy={loading}>
          {!!listing?.folders.length && (
            <div className={viewMode === 'grid' ? 'grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3' : 'divide-y divide-slate-100'}>
              {listing.folders.map(folder => (
                <div key={folder.id} className={`flex items-center gap-3 ${viewMode === 'grid' ? 'rounded-lg border border-slate-200 p-4 hover:bg-slate-50' : 'px-4 py-3 hover:bg-slate-50'}`}>
                  <input type="checkbox" aria-label={`Select folder ${folder.name}`} checked={selected.some(row => row.kind === 'folder' && row.id === folder.id)} onChange={() => toggleSelection({id: folder.id, kind: 'folder', name: folder.name, can_manage: folder.can_manage})}/>
                  <FolderOpen className="h-5 w-5 shrink-0 text-amber-500" />
                  <button type="button" onClick={() => openFolder(folder.id)} className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-sm font-medium text-slate-800">{folder.name}</span>
                    <span className="block truncate text-xs text-slate-500">
                      {folder.project ? `Project · ${folder.project.name}` : folder.customer ? `Customer · ${folder.customer.name}` : folder.branch.name}
                    </span>
                  </button>
                  <button type="button" title="Copy folder" aria-label={`Copy folder ${folder.name}`} onClick={() => beginTransfer('copy', [{...folder, kind: 'folder'}])} className="p-1.5 text-slate-500 hover:bg-slate-100"><Copy className="h-4 w-4"/></button>
                  {folder.can_manage && (
                    <div className="flex shrink-0 gap-1">
                      <button type="button" title="Move folder" aria-label={`Move folder ${folder.name}`} onClick={() => beginTransfer('move', [{...folder, kind: 'folder'}])} className="p-1.5 text-slate-500 hover:bg-slate-100"><Move className="h-4 w-4"/></button>
                      <button type="button" aria-label={`Rename ${folder.name}`} onClick={() => void renameFolder(folder)} className="rounded p-2 text-slate-500 hover:bg-slate-200"><Pencil className="h-4 w-4" /></button>
                      <button type="button" aria-label={`Delete ${folder.name}`} onClick={() => void deleteFolder(folder)} className="rounded p-2 text-slate-500 hover:bg-red-50 hover:text-red-700"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          {!!listing?.documents.length && (
            <div className={viewMode === 'grid' ? 'grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3' : 'divide-y divide-slate-100'}>
              {listing.documents.map(document => (
                <article key={document.id} className={`flex flex-wrap items-center gap-3 ${viewMode === 'grid' ? 'rounded-lg border border-slate-200 p-4 hover:bg-slate-50' : 'px-4 py-3 hover:bg-slate-50'}`}>
                  <input type="checkbox" aria-label={`Select file ${document.name}`} checked={selected.some(row => row.kind === 'file' && row.id === document.id)} onChange={() => toggleSelection({id: document.id, kind: 'file', name: document.name, can_manage: document.can_manage})}/>
                  <File className="h-5 w-5 shrink-0 text-slate-500" />
                  <div className="min-w-48 flex-1">
                    <p className="break-all text-sm font-medium text-slate-800">{document.name}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      <span className="mr-1 rounded bg-slate-100 px-1.5 py-0.5">{document.category}</span>
                      {formatSize(document.size)} · {document.branch.name} · {document.uploaded_by} · {new Date(document.created_at).toLocaleString()}
                      {search.trim() && document.folder && ` · ${document.folder_path.map(folder => folder.name).join(' / ')}`}
                      {document.project && ` · Project: ${document.project.name}`}
                      {document.customer && ` · Customer: ${document.customer.name}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {document.previewable && <a target="_blank" rel="noreferrer" href={url(`documents/files/${document.id}`, {preview: 1})} className="text-sm text-blue-800 underline">View</a>}
                    <a href={url(`documents/files/${document.id}`)} className="inline-flex items-center gap-1 text-sm text-blue-800 underline"><Download className="h-4 w-4" /> Download</a>
                    <button type="button" title="Copy file" aria-label={`Copy file ${document.name}`} onClick={() => beginTransfer('copy', [{...document, kind: 'file'}])} className="p-1.5 text-slate-500 hover:bg-slate-100"><Copy className="h-4 w-4"/></button>
                    {document.can_manage && (
                      <>
                        <button type="button" title="Move file" aria-label={`Move file ${document.name}`} onClick={() => beginTransfer('move', [{...document, kind: 'file'}])} className="p-1.5 text-slate-500 hover:bg-slate-100"><Move className="h-4 w-4"/></button>
                        <button type="button" aria-label={`Rename ${document.name}`} onClick={() => void renameDocument(document)} className="rounded p-1.5 text-slate-500 hover:bg-slate-200"><Pencil className="h-4 w-4" /></button>
                        <button type="button" aria-label={`Delete ${document.name}`} onClick={() => void deleteDocument(document)} className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"><Trash2 className="h-4 w-4" /></button>
                      </>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
          {!loading && !listing?.folders.length && !listing?.documents.length && (
            <div className="flex min-h-48 flex-col items-center justify-center gap-2 p-8 text-center">
              <FilePlus2 className="h-8 w-8 text-slate-300" />
              <p className="font-medium text-slate-700">{search.trim() ? 'No matching documents' : 'This folder is empty'}</p>
            </div>
          )}
          {loading && <p className="p-5 text-center text-sm text-slate-500">Loading documents…</p>}
        </div>

        <footer className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm text-slate-600">
          <span>{listing?.count ?? 0} file{listing?.count === 1 ? '' : 's'} · Page {listing?.page ?? page} of {listing?.total_pages ?? 1}</span>
          <div className="flex gap-2">
            <button type="button" disabled={page <= 1 || loading} onClick={() => setPage(current => current - 1)} className="rounded border border-slate-300 px-3 py-1.5 hover:bg-slate-50 disabled:opacity-50">Previous</button>
            <button type="button" disabled={page >= (listing?.total_pages ?? 1) || loading} onClick={() => setPage(current => current + 1)} className="rounded border border-slate-300 px-3 py-1.5 hover:bg-slate-50 disabled:opacity-50">Next</button>
          </div>
        </footer>
      </section>
      <Modal open={!!transfer} onClose={() => !busy && setTransfer(null)} title={transfer?.action === 'move' ? 'Move items' : 'Copy items'} maxWidthClass="max-w-xl">
        {transfer && <div className="space-y-3 text-sm">
          <p>{transfer.action === 'move' ? 'Move' : 'Copy'} {transfer.items.length} item{transfer.items.length === 1 ? '' : 's'} to:</p>
          <ul className="max-h-24 overflow-y-auto text-xs text-slate-600">{transfer.items.map(item => <li key={`${item.kind}:${item.id}`}>{item.name}{item.kind === 'folder' ? ' (folder and contents)' : ''}</li>)}</ul>
          <label className="block text-xs font-medium">Destination branch<select aria-label="Destination branch" disabled={busy} className="mt-1 block w-full border rounded p-2" value={destinationBranch} onChange={event => {setDestinationBranch(event.target.value); setDestinationFolder(null);}}>{activeBranches.map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label>
          <nav aria-label="Destination folder path" className="flex flex-wrap gap-2 border rounded p-2 text-xs"><button type="button" disabled={busy} className="text-blue-800 underline" onClick={() => setDestinationFolder(null)}>Root</button>{destination?.breadcrumbs.map(folder => <React.Fragment key={folder.id}><span>/</span><button type="button" disabled={busy} className="text-blue-800 underline" onClick={() => setDestinationFolder(folder.id)}>{folder.name}</button></React.Fragment>)}</nav>
          <div className="max-h-56 overflow-y-auto border rounded divide-y">{destinationLoading ? <p role="status" className="p-3 text-xs">Loading folders?</p> : destination?.folders.length ? destination.folders.map(folder => <button key={folder.id} type="button" disabled={busy || transfer.items.some(item => item.kind === 'folder' && item.id === folder.id)} className="flex items-center gap-2 p-2 text-left w-full hover:bg-slate-50 disabled:opacity-40" onClick={() => setDestinationFolder(folder.id)}><Folder className="h-4 w-4 text-amber-500"/>{folder.name}</button>) : <p className="p-3 text-xs text-slate-500">No subfolders. Use this folder or choose a parent above.</p>}</div>
          <p className="text-xs text-slate-500">{transfer.action === 'copy' ? 'Copies keep the originals. Duplicate names receive a copy suffix.' : 'Moves keep the files and change their folder. Existing files are never overwritten.'}</p>
          {transferError && <p role="alert" className="text-xs text-red-700">{transferError}</p>}
          <div className="flex justify-end gap-2"><Button disabled={busy} onClick={() => setTransfer(null)}>Cancel</Button><Button variant="primary" disabled={busy || destinationLoading || !destination || !destinationBranch} onClick={() => void confirmTransfer()}>{busy ? 'Working?' : transfer.action === 'move' ? 'Move here' : 'Copy here'}</Button></div>
        </div>}
      </Modal>
    </div>
  );
}
