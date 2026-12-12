import React, {useState} from 'react';
import {Download, Eye, FileText, Image as ImageIcon} from 'lucide-react';
import {url} from '../api/workspace';
import {Modal} from './ui/Modal';

export interface DetailAttachment {
  id: number;
  name: string;
  caption?: string;
  uploaded_by?: string;
  created_at?: string;
}

export function AttachmentGallery({items, basePath, emptyText}: {
  items: DetailAttachment[];
  basePath: string;
  emptyText: string;
}) {
  const [preview, setPreview] = useState<DetailAttachment | null>(null);
  const image = (name: string) => /\.(png|jpe?g|webp)$/i.test(name);
  const source = (item: DetailAttachment) => url(`${basePath}/${item.id}`, {preview: 1});
  const download = (item: DetailAttachment) => url(`${basePath}/${item.id}`);

  return <>
    {items.length ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {items.map(item => <article key={item.id} className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        {image(item.name)
          ? <button type="button" aria-label={`Preview ${item.name}`} onClick={() => setPreview(item)} className="group relative block h-40 w-full overflow-hidden bg-slate-100">
            <img src={source(item)} alt={item.caption || item.name} loading="lazy" className="h-full w-full object-cover transition group-hover:scale-[1.02]" />
            <span className="absolute inset-0 flex items-center justify-center bg-slate-900/0 text-white transition group-hover:bg-slate-900/25"><Eye className="h-5 w-5 opacity-0 group-hover:opacity-100" /></span>
          </button>
          : <a href={source(item)} target="_blank" rel="noopener noreferrer" aria-label={`View ${item.name}`}
            className="flex h-40 flex-col items-center justify-center gap-2 bg-slate-50 text-slate-500 hover:bg-blue-50 hover:text-blue-800">
            <FileText className="h-9 w-9" /><span className="text-xs font-medium">Open PDF preview</span>
          </a>}
        <div className="space-y-2 p-3">
          <div className="flex items-start gap-2">
            {image(item.name) ? <ImageIcon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /> : <FileText className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />}
            <p className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800" title={item.name}>{item.name}</p>
          </div>
          {(item.caption || item.uploaded_by || item.created_at) && <p className="line-clamp-2 min-h-8 whitespace-pre-wrap text-xs text-slate-500">
            {[item.caption, item.uploaded_by, item.created_at ? new Date(item.created_at).toLocaleString() : ''].filter(Boolean).join(' · ')}
          </p>}
          <a href={download(item)} className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-800 hover:underline">
            <Download className="h-3.5 w-3.5" />Download
          </a>
        </div>
      </article>)}
    </div> : <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">{emptyText}</p>}
    {preview && <Modal open onClose={() => setPreview(null)} title={preview.name} subtitle={preview.caption || undefined} maxWidthClass="max-w-5xl">
      <img src={source(preview)} alt={preview.caption || preview.name} className="mx-auto max-h-[70vh] max-w-full rounded object-contain" />
      {preview.uploaded_by && <p className="mt-3 text-xs text-slate-500">Uploaded by {preview.uploaded_by}{preview.created_at ? ` · ${new Date(preview.created_at).toLocaleString()}` : ''}</p>}
    </Modal>}
  </>;
}
