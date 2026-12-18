import React from 'react';
import {StatusBadge} from './ui/StatusBadge';
import {visitUrl} from '../navigation';
import {MapText} from './MapLink';
import {PdfDownloadButton} from './PdfDownloadButton';

export interface ActivityTimelineEntry {
  id: string;
  title: string;
  date: string;
  actor?: string;
  description?: string;
  status?: string;
  href?: string;
  pdfPath?: string;
  pdfActivity?: string;
}

export function ActivityTimeline({items, emptyText}: {items: ActivityTimelineEntry[]; emptyText: string}) {
  const sorted = [...items].sort((left, right) => new Date(right.date).getTime() - new Date(left.date).getTime());
  if (!sorted.length) return <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">{emptyText}</p>;

  return <div className="relative">
    <span aria-hidden="true" className="absolute bottom-5 left-[7px] top-2 w-px bg-slate-200" />
    <div className="space-y-0">
      {sorted.map(item => <article key={item.id} className="relative flex gap-3 pb-5 last:pb-0">
        <span aria-hidden="true" className="relative z-10 mt-1 h-[15px] w-[15px] shrink-0 rounded-full border-[3px] border-blue-100 bg-blue-700 ring-2 ring-white" />
        <div className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900">{item.href
                ? <button type="button" onClick={() => item.href && visitUrl(item.href)} className="text-left hover:text-blue-800 hover:underline">{item.title}</button>
                : item.title}</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                {new Date(item.date).toLocaleString()}
                {item.actor ? ` · ${item.actor}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {item.status && <StatusBadge status={item.status} />}
              {item.pdfPath&&<PdfDownloadButton path={item.pdfPath} query={item.pdfActivity?{activity:item.pdfActivity}:{}} label={`Download PDF: ${item.title}`} filename={`activity-${item.id}.pdf`}/>}
            </div>
          </div>
          {item.description && <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700"><MapText value={item.description}/></p>}
        </div>
      </article>)}
    </div>
  </div>;
}
