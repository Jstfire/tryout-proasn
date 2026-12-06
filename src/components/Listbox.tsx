import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckIcon, ChevronDownIcon } from './Icons';

export interface ListboxOption {
  value: string;
  label: string;
  meta?: string;
}

interface ListboxProps {
  id: string;
  label?: string;
  ariaLabel?: string;
  prefix?: string;
  value: string;
  options: ListboxOption[];
  onChange: (nextVal: string) => void;
  placeholder?: string;
  size?: 'md' | 'sm';
  disabled?: boolean;
  className?: string;
}

interface MenuPosition {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
  openUp: boolean;
}

export const Listbox: React.FC<ListboxProps> = ({
  id,
  label,
  ariaLabel,
  prefix,
  value,
  options,
  onChange,
  placeholder = 'Pilih opsi',
  size = 'md',
  disabled = false,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [focusedIdx, setFocusedIdx] = useState(() => Math.max(0, options.findIndex((o) => o.value === value)));
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLUListElement | null>(null);

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    const idx = options.findIndex((o) => o.value === value);
    if (idx >= 0) setFocusedIdx(idx);
  }, [value, options]);

  useEffect(() => {
    if (disabled && open) setOpen(false);
  }, [disabled, open]);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (rect.width === 0 || rect.bottom < 0 || rect.top > vh) {
      setOpen(false);
      return;
    }
    const gap = 6;
    const edgePad = 8;
    const rowH = size === 'sm' ? 38 : 42;
    const estHeight = Math.min(272, Math.max(rowH, options.length * rowH) + 10);
    const spaceBelow = vh - rect.bottom - gap - edgePad;
    const spaceAbove = rect.top - gap - edgePad;
    const openUp = spaceBelow < Math.min(estHeight, 190) && spaceAbove > spaceBelow;
    const maxHeight = Math.max(120, Math.min(272, openUp ? spaceAbove : spaceBelow));
    const width = Math.min(vw - edgePad * 2, Math.max(rect.width, 196));
    const left = Math.max(edgePad, Math.min(rect.left, vw - edgePad - width));
    setMenuPos({
      top: openUp ? undefined : Math.round(rect.bottom + gap),
      bottom: openUp ? Math.round(vh - rect.top + gap) : undefined,
      left: Math.round(left),
      width: Math.round(width),
      maxHeight: Math.round(maxHeight),
      openUp,
    });
  }, [options.length, size]);

  useLayoutEffect(() => {
    if (!open) {
      setMenuPos(null);
      return;
    }
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (target && !rootRef.current?.contains(target) && !menuRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    const onScroll = (e: Event) => {
      const target = e.target;
      if (menuRef.current && target instanceof Node && menuRef.current.contains(target)) {
        return;
      }
      updatePosition();
    };
    const onResize = () => updatePosition();
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open || !menuRef.current) return;
    const item = menuRef.current.children[focusedIdx] as HTMLElement | undefined;
    if (item && typeof item.scrollIntoView === 'function') {
      item.scrollIntoView({ block: 'nearest' });
    }
  }, [open, focusedIdx]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setFocusedIdx((i) => Math.min(Math.max(0, options.length - 1), i + 1));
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

  const triggerSizing =
    size === 'sm'
      ? 'min-h-[40px] px-3 py-1.5 text-[13px] gap-2'
      : 'min-h-[44px] px-3.5 py-2 text-sm gap-3';

  const triggerState = disabled
    ? 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-muted)] opacity-65 cursor-not-allowed'
    : open
    ? 'border-[var(--accent-primary)] ring-2 ring-[var(--accent-soft)] bg-[var(--surface-card)] text-[var(--text-primary)]'
    : 'border-[var(--border-strong)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:border-[var(--text-muted)]';

  const optionSizing =
    size === 'sm'
      ? 'min-h-[38px] px-2.5 py-1.5 text-[13px]'
      : 'min-h-[42px] px-3 py-2 text-sm';

  const menuElement =
    open && menuPos ? (
      <ul
        ref={menuRef}
        id={`${id}-menu`}
        role="listbox"
        aria-labelledby={label ? `${id}-label` : id}
        onKeyDown={handleKeyDown}
        style={{
          position: 'fixed',
          top: menuPos.top !== undefined ? `${menuPos.top}px` : undefined,
          bottom: menuPos.bottom !== undefined ? `${menuPos.bottom}px` : undefined,
          left: `${menuPos.left}px`,
          width: `${menuPos.width}px`,
          maxHeight: `${menuPos.maxHeight}px`,
          transformOrigin: menuPos.openUp ? 'bottom center' : 'top center',
        }}
        className="z-[95] overflow-y-auto bg-[var(--surface-card)] border border-[var(--border-strong)] rounded-[var(--radius-md)] shadow-[var(--shadow-modal)] p-1 enter-panel"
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
              className={`${optionSizing} rounded-[var(--radius-sm)] cursor-pointer flex items-center justify-between gap-2 transition-colors duration-100 ${
                isSelected
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] font-semibold'
                  : isHighlighted
                  ? 'bg-[var(--surface-subtle)] text-[var(--text-primary)]'
                  : 'text-[var(--text-primary)]'
              }`}
            >
              <div className="min-w-0">
                <div className="truncate">{opt.label}</div>
                {opt.meta && (
                  <div className="text-[11px] text-[var(--text-muted)] font-mono-num truncate">{opt.meta}</div>
                )}
              </div>
              {isSelected && <CheckIcon className="w-4 h-4 text-[var(--accent-text)] shrink-0" />}
            </li>
          );
        })}
      </ul>
    ) : null;

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      {label && (
        <label id={`${id}-label`} htmlFor={id} className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
          {label}
        </label>
      )}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={!label ? ariaLabel : undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-menu`}
        onClick={() => !disabled && setOpen((v) => !v)}
        onKeyDown={handleKeyDown}
        className={`w-full rounded-[var(--radius-sm)] border text-left flex items-center justify-between font-medium transition-[border-color,box-shadow,background-color] duration-150 ease-[var(--ease-out)] focus-visible:outline-none ${triggerSizing} ${triggerState}`}
      >
        <span className="truncate flex items-center gap-1.5 min-w-0">
          {prefix && <span className="text-[var(--text-muted)] font-normal shrink-0">{prefix}</span>}
          <span className="truncate">{selected ? selected.label : placeholder}</span>
        </span>
        <ChevronDownIcon
          className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform duration-150 ease-[var(--ease-out)] ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {menuElement && typeof document !== 'undefined' && createPortal(menuElement, document.body)}
    </div>
  );
};
