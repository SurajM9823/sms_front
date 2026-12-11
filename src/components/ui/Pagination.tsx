import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export const DEFAULT_PAGE_SIZE = 15;

export function usePagination<T>(items: T[], pageSize: number = DEFAULT_PAGE_SIZE) {
  const [page, setPage] = useState(1);

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  useEffect(() => {
    if (page > totalPages) {
      setPage(1);
    }
  }, [page, totalPages]);

  const safePage = Math.min(page, totalPages);
  const offset = (safePage - 1) * pageSize;

  const paginatedItems = useMemo(
    () => items.slice(offset, offset + pageSize),
    [items, offset, pageSize]
  );

  return {
    page: safePage,
    setPage,
    pageSize,
    offset,
    totalItems,
    totalPages,
    paginatedItems,
  };
}

interface PaginationBarProps {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize?: number;
  offset: number;
  onPageChange: (page: number) => void;
  showGoToPage?: boolean;
}

function getPageNumbers(current: number, total: number): (number | 'ellipsis')[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: (number | 'ellipsis')[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  if (start > 2) pages.push('ellipsis');
  for (let i = start; i <= end; i += 1) {
    pages.push(i);
  }
  if (end < total - 1) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

export const PaginationBar: React.FC<PaginationBarProps> = ({
  page,
  totalPages,
  totalItems,
  pageSize = DEFAULT_PAGE_SIZE,
  offset,
  onPageChange,
  showGoToPage = false,
}) => {
  const [pageInput, setPageInput] = useState(String(page));
  useEffect(() => setPageInput(String(page)), [page]);
  if (totalItems === 0) return null;

  const from = offset + 1;
  const to = Math.min(offset + pageSize, totalItems);
  const pageNumbers = getPageNumbers(page, totalPages);
  const requestedPage = Number(pageInput);
  const validPage = Number.isInteger(requestedPage) && requestedPage >= 1 && requestedPage <= totalPages;
  const goToPage = () => {
    if (validPage) onPageChange(requestedPage);
    else setPageInput(String(page));
  };

  return (
    <div className="px-3.5 py-2.5 border-t border-slate-200 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px] no-print">
      <div className="text-slate-600 tabular-nums">
        Showing <strong className="font-medium text-[#0F172A]">{from}–{to}</strong> of{' '}
        <strong className="font-medium text-[#0F172A]">{totalItems}</strong>
        <span className="text-slate-400 mx-1.5">·</span>
        <span className="text-slate-500">
          Limit {pageSize}, Offset {offset}
        </span>
      </div>

      <div className="flex items-center gap-1 self-end sm:self-auto">
        {showGoToPage && totalPages > 1 && (
          <div className="flex items-center gap-1 mr-1">
            <label htmlFor="pagination-go-to-page" className="text-slate-600 whitespace-nowrap">Go to page</label>
            <input
              id="pagination-go-to-page"
              aria-label="Go to page number"
              type="number"
              min={1}
              max={totalPages}
              value={pageInput}
              onChange={(event) => setPageInput(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); goToPage(); } }}
              className="w-14 h-7 px-1.5 border border-slate-300 rounded-[5px] text-center tabular-nums"
            />
            <button
              type="button"
              disabled={!validPage}
              onClick={goToPage}
              className="h-7 px-2 rounded-[5px] border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:pointer-events-none font-medium"
            >
              Go
            </button>
          </div>
        )}
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 h-7 px-2 rounded-[5px] border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:pointer-events-none font-medium"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Previous</span>
        </button>

        <div className="inline-flex items-center gap-1">
          {pageNumbers.map((item, idx) =>
            item === 'ellipsis' ? (
              <span key={`el-${idx}`} className="px-1.5 text-slate-400">
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                onClick={() => onPageChange(item)}
                aria-current={item === page ? 'page' : undefined}
                className={`min-w-[28px] h-7 px-1.5 rounded-[5px] text-[12px] font-medium tabular-nums transition-colors ${
                  item === page
                    ? 'bg-[#1E3A8A] text-white border border-[#1E3A8A]'
                    : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'
                }`}
              >
                {item}
              </button>
            )
          )}
        </div>

        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 h-7 px-2 rounded-[5px] border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:pointer-events-none font-medium"
        >
          <span>Next</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
