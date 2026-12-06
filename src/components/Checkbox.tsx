import React from 'react';
import { CheckIcon } from './Icons';

interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
  tone?: 'accent' | 'danger';
  className?: string;
}

export const Checkbox: React.FC<CheckboxProps> = ({
  checked,
  onChange,
  disabled = false,
  ariaLabel,
  tone = 'accent',
  className = '',
}) => {
  const checkedStyle =
    tone === 'danger'
      ? 'bg-[var(--status-danger)] border-[var(--status-danger)] text-white'
      : 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--text-on-accent)]';

  return (
    <span className={`relative inline-flex items-center justify-center shrink-0 ${className}`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={`w-[18px] h-[18px] rounded-[5px] border transition-colors duration-150 flex items-center justify-center peer-focus-visible:shadow-[var(--shadow-focus)] ${
          disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
        } ${
          checked
            ? checkedStyle
            : 'bg-[var(--surface-card)] border-[var(--border-strong)] peer-hover:border-[var(--text-muted)]'
        }`}
      >
        {checked && <CheckIcon className="w-3 h-3 stroke-[2.6]" />}
      </span>
    </span>
  );
};
