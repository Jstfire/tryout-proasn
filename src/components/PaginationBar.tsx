import React from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from './Icons';
import { Listbox } from './Listbox';

export interface PaginatedSlice<T> {
  pageItems: T[];
  safePage: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
}

export function paginateSlice<T>(items: T[], page: number, pageSize: number): PaginatedSlice<T> {
  const safeSize = Math.max(1, Math.floor(pageSize));
  const totalPages = Math.max(1, Math.ceil(items.length / safeSize));
  const safePage = Math.min(totalPages, Math.max(1, Math.floor(page)));
  const startIndex = (safePage - 1) * safeSize;
  const endIndex = Math.min(items.length, startIndex + safeSize);
  return {
    pageItems: items.slice(startIndex, endIndex),
    safePage,
    totalPages,
    startIndex,
    endIndex,
  };
}

function buildPageTokens(safePage: number, totalPages: number): Array<number | 'dots-l' | 'dots-r'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const tokens: Array<number | 'dots-l' | 'dots-r'> = [1];
  const winStart = Math.max(2, safePage - 1);
  const winEnd = Math.min(totalPages - 1, safePage + 1);
  if (winStart > 2) tokens.push('dots-l');
  for (let p = winStart; p <= winEnd; p += 1) tokens.push(p);
  if (winEnd < totalPages - 1) tokens.push('dots-r');
  tokens.push(totalPages);
  return tokens;
}

interface PaginationBarProps {
  id: string;
  totalItems: number;
  page: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
  pageSizeOptions?: number[];
  itemLabel?: string;
  compact?: boolean;
}

export const PaginationBar: React.FC<PaginationBarProps> = ({
  id,
  totalItems,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50, 100],
  itemLabel = 'item',
  compact = false,
}) => {
  if (totalItems <= 0) return null;

  const safeSize = Math.max(1, Math.floor(pageSize));
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const safePage = Math.min(totalPages, Math.max(1, Math.floor(page)));
  const startNum = (safePage - 1) * safeSize + 1;
  const endNum = Math.min(totalItems, safePage * safeSize);
  const tokens = buildPageTokens(safePage, totalPages);

  return (
    <nav
      aria-label={`Navigasi halaman ${itemLabel}`}
      className={`${
        compact ? 'surface-subtle p-2.5 sm:px-3' : 'surface-panel p-3 sm:px-4'
      } flex flex-col md:flex-row md:items-center justify-between gap-2.5 text-xs`}
    >
      <div className="text-[var(--text-secondary)] leading-snug">
        Menampilkan{' '}
        <strong className="font-mono-num text-[var(--text-primary)]">
          {startNum}-{endNum}
        </strong>{' '}
        dari <strong className="font-mono-num text-[var(--text-primary)]">{totalItems}</strong> {itemLabel}{' '}
        <span className="font-mono-num text-[var(--text-muted)]">
          (Hal. {safePage}/{totalPages})
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between md:justify-end gap-2">
        <div className="w-[108px] shrink-0">
          <Listbox
            id={`${id}-size`}
            size="sm"
            ariaLabel={`Jumlah ${itemLabel} per halaman`}
            value={String(safeSize)}
            onChange={(val) => {
              const nextSize = Number(val);
              if (Number.isFinite(nextSize) && nextSize > 0) {
                onPageSizeChange(nextSize);
              }
            }}
            options={pageSizeOptions.map((n) => ({
              value: String(n),
              label: `${n} / hal`,
            }))}
          />
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(Math.max(1, safePage - 1))}
            aria-label="Halaman sebelumnya"
            className="btn btn-secondary btn-sm px-2.5 whitespace-nowrap"
          >
            <ChevronLeftIcon className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Sebelumnya</span>
          </button>

          <span className="sm:hidden px-2 font-mono-num font-bold text-[var(--text-primary)] whitespace-nowrap">
            {safePage}/{totalPages}
          </span>

          <div className="hidden sm:flex items-center gap-1">
            {tokens.map((tok) =>
              typeof tok === 'string' ? (
                <span
                  key={tok}
                  aria-hidden="true"
                  className="px-1.5 text-[var(--text-muted)] font-mono-num select-none"
                >
                  ...
                </span>
              ) : (
                <button
                  key={tok}
                  type="button"
                  onClick={() => onPageChange(tok)}
                  aria-label={`Halaman ${tok}`}
                  aria-current={tok === safePage ? 'page' : undefined}
                  className={`min-w-[36px] h-9 px-2 rounded-[var(--radius-sm)] border text-xs font-mono-num transition-colors duration-100 cursor-pointer ${
                    tok === safePage
                      ? 'bg-[var(--accent-primary)] text-[var(--text-on-accent)] border-[var(--accent-primary)] font-bold'
                      : 'bg-[var(--surface-card)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tok}
                </button>
              )
            )}
          </div>

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
            aria-label="Halaman berikutnya"
            className="btn btn-secondary btn-sm px-2.5 whitespace-nowrap"
          >
            <span className="hidden sm:inline">Berikutnya</span>
            <ChevronRightIcon className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </div>
    </nav>
  );
};
