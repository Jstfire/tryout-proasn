import React, { useEffect, useRef, useState } from 'react';
import { CheckIcon, ChevronDownIcon } from './Icons';

export interface ListboxOption {
  value: string;
  label: string;
  meta?: string;
}

interface ListboxProps {
  id: string;
  label?: string;
  value: string;
  options: ListboxOption[];
  onChange: (nextVal: string) => void;
  placeholder?: string;
  className?: string;
}

export const Listbox: React.FC<ListboxProps> = ({
  id,
  label,
  value,
  options,
  onChange,
  placeholder = 'Pilih opsi',
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [focusedIdx, setFocusedIdx] = useState(() => Math.max(0, options.findIndex((o) => o.value === value)));
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    const idx = options.findIndex((o) => o.value === value);
    if (idx >= 0) setFocusedIdx(idx);
  }, [value, options]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setFocusedIdx((i) => Math.min(options.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setFocusedIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setFocusedIdx(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setFocusedIdx(Math.max(0, options.length - 1));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const chosen = options[focusedIdx];
      if (chosen) {
        onChange(chosen.value);
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
  };

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      {label && (
        <label htmlFor={id} className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
          {label}
        </label>
      )}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-menu`}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={handleKeyDown}
        className="w-full min-h-[44px] px-3.5 py-2 rounded-[var(--radius-sm)] bg-[var(--surface-card)] border border-[var(--border-strong)] text-left flex items-center justify-between gap-3 text-sm font-medium text-[var(--text-primary)] transition-[border-color,box-shadow] duration-150 ease-[var(--ease-out)] focus-visible:outline-none"
      >
        <span className="truncate">{selected ? selected.label : placeholder}</span>
        <ChevronDownIcon
          className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform duration-150 ease-[var(--ease-out)] ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <ul
          id={`${id}-menu`}
          role="listbox"
          aria-labelledby={id}
          onKeyDown={handleKeyDown}
          style={{ transformOrigin: 'top center' }}
          className="absolute z-50 left-0 right-0 mt-1.5 max-h-64 overflow-y-auto bg-[var(--surface-card)] border border-[var(--border-strong)] rounded-[var(--radius-md)] shadow-[var(--shadow-md)] p-1 enter-panel"
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isHighlighted = idx === focusedIdx;
            return (
              <li
                key={opt.value}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setFocusedIdx(idx)}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                className={`min-h-[44px] px-3 py-2 rounded-[var(--radius-sm)] cursor-pointer flex items-center justify-between gap-2 text-sm transition-colors duration-100 ${
                  isSelected
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] font-semibold'
                    : isHighlighted
                    ? 'bg-[var(--surface-subtle)] text-[var(--text-primary)]'
                    : 'text-[var(--text-primary)]'
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate">{opt.label}</div>
                  {opt.meta && <div className="text-xs text-[var(--text-muted)] font-mono-num">{opt.meta}</div>}
                </div>
                {isSelected && <CheckIcon className="w-4 h-4 text-[var(--accent-text)] shrink-0" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
